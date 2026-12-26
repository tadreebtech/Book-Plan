from collections.abc import Iterator
from datetime import date, datetime, time
from heapq import merge

from django.conf import settings
from django.db.models import Prefetch, Q, QuerySet
from django.utils import timezone

from apps.accounts.models import Role, User
from apps.bookings.models import (
    BlockedInterval,
    Booking,
    Category,
    ModerationStatus,
    Reference,
    ReferenceType,
    Resource,
    ResourceStatus,
)


def resource_list(
    *,
    status: str | None = None,
    moderation_status: str | None = None,
    category: str | None = None,
    provider: int | None = None,
    search: str = "",
) -> QuerySet[Resource]:
    """Функция, выбирающая объявления по фильтрам в порядке даты создания"""

    resources = Resource.objects.order_by("-created_at", "-pk")
    if status is not None:
        resources = resources.filter(status=status)
    if moderation_status is not None:
        resources = resources.filter(moderation_status=moderation_status)
    if category is not None:
        resources = resources.filter(kind=category)
    if provider is not None:
        resources = resources.filter(manager_id=provider)
    if search:
        resources = resources.filter(name__icontains=search)

    return resources


def _bookable_filter() -> Q:
    """Функция, описывающая условия, при которых объявление видно в каталоге и доступно для брони"""

    has_active_provider = Q(manager__is_active=True, manager__role=Role.MANAGER)
    if not settings.BOOKING_REQUIRE_ACTIVE_MANAGER:
        has_active_provider |= Q(manager__isnull=True)
    return has_active_provider & Q(
        moderation_status=ModerationStatus.APPROVED,
        status=ResourceStatus.ACTIVE,
        is_active=True,
    )


def bookable_resource_list() -> QuerySet[Resource]:
    """Функция, выбирающая действующие одобренные объявления с действующим поставщиком"""

    return Resource.objects.filter(_bookable_filter())


def _with_equipment(resources: QuerySet[Resource]) -> QuerySet[Resource]:
    """Функция, заранее загружающая действующее оборудование объявлений в equipment_units"""

    equipment = Reference.objects.filter(
        type=ReferenceType.EQUIPMENT_UNIT, is_active=True
    ).order_by("value", "pk")
    return resources.prefetch_related(
        Prefetch("references", queryset=equipment, to_attr="equipment_units")
    )


def catalog_resource_list(*, category: str | None = None, search: str = "") -> QuerySet[Resource]:
    """Функция, выбирающая объявления клиентского каталога, доступные для бронирования

    Поиск идёт по названию и описанию
    """

    resources = resource_list(category=category).filter(_bookable_filter())
    if search:
        resources = resources.filter(Q(name__icontains=search) | Q(description__icontains=search))
    return _with_equipment(resources)


def resource_get(*, resource_id: int, provider: int | None = None) -> Resource | None:
    """Функция, возвращающая объявление по идентификатору с учётом владельца"""

    return resource_list(provider=provider).filter(pk=resource_id).first()


def listing_get(*, resource_id: int) -> Resource | None:
    """Функция, возвращающая объявление вместе с данными для карточки поставщика"""

    return _with_equipment(resource_list()).filter(pk=resource_id).first()


def provider_resource_list(
    *, user: User, category: str | None = None, search: str = ""
) -> QuerySet[Resource]:
    """Функция, выбирающая свои ресурсы менеджера или все ресурсы администратора"""

    resources = _with_equipment(resource_list(category=category, search=search))
    if not user.is_authenticated or not user.is_active:
        return resources.none()
    if user.role == Role.ADMIN:
        return resources
    if user.role == Role.MANAGER:
        return resources.filter(manager=user)
    return resources.none()


def _day_start(*, day: date) -> datetime:
    """Функция, возвращающая начало указанного дня в часовом поясе проекта"""

    return timezone.make_aware(datetime.combine(day, time.min))


def booking_list(
    *,
    status: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    category: str | None = None,
    provider_id: int | None = None,
    client_id: int | None = None,
    ordering: str = "-created_at",
) -> QuerySet[Booking]:
    """Функция, выбирающая брони платформы по фильтрам и порядку сортировки

    Даты задают отрезок дней включительно: в выборку попадают брони, период которых
    хотя бы частично приходится на эти дни
    """

    bookings = Booking.objects.select_related("resource", "user")

    if status is not None:
        bookings = bookings.filter(status=status)

    if date_from is not None:
        bookings = bookings.filter(end_at__gt=_day_start(day=date_from))

    if date_to is not None:
        bookings = bookings.filter(start_at__date__lte=date_to)

    if category is not None:
        bookings = bookings.filter(resource__kind=category)

    if provider_id is not None:
        bookings = bookings.filter(resource__manager_id=provider_id)

    if client_id is not None:
        bookings = bookings.filter(user_id=client_id)

    secondary_ordering = "-id" if ordering.startswith("-") else "id"
    return bookings.order_by(ordering, secondary_ordering)


def booking_get(*, booking_id: int) -> Booking | None:
    """Функция, получающая бронь с клиентом, ресурсом и менеджером ресурса при её наличии"""

    return (
        Booking.objects.select_related("resource", "resource__manager", "user")
        .filter(pk=booking_id)
        .first()
    )


def provider_booking_list(
    *,
    user: User,
    status: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    category: str | None = None,
    provider_id: int | None = None,
    resource_id: int | None = None,
    client_id: int | None = None,
    ordering: str = "-created_at",
    search: str = "",
) -> QuerySet[Booking]:
    """Функция, выбирающая входящие брони с обязательным ограничением по текущему менеджеру"""

    if not user.is_authenticated or not user.is_active:
        return Booking.objects.none()
    bookings = booking_list(
        status=status,
        date_from=date_from,
        date_to=date_to,
        category=category,
        provider_id=provider_id if user.role == Role.ADMIN else None,
        client_id=client_id,
        ordering=ordering,
    )
    if user.role == Role.MANAGER:
        bookings = bookings.filter(resource__manager=user)
    elif user.role != Role.ADMIN:
        return bookings.none()
    if resource_id is not None:
        bookings = bookings.filter(resource_id=resource_id)
    if search:
        bookings = bookings.filter(
            Q(resource__name__icontains=search)
            | Q(user__username__icontains=search)
            | Q(user__first_name__icontains=search)
            | Q(user__last_name__icontains=search)
            | Q(user__email__icontains=search)
        )
    return bookings


def category_list(*, search: str = "") -> QuerySet[Category]:
    """Функция, выбирающая категории с поиском и стабильным порядком сортировки"""

    categories = Category.objects.order_by("name", "pk")
    if search:
        categories = categories.filter(
            Q(name__icontains=search) | Q(slug__icontains=search) | Q(description__icontains=search)
        )
    return categories


def category_get(*, category_id: int) -> Category | None:
    """Функция, возвращающая категорию по идентификатору"""

    return Category.objects.filter(pk=category_id).first()


def reference_list(*, reference_type: str | None = None) -> QuerySet[Reference]:
    """Функция, выбирающая значения справочника по типу в стабильном порядке"""

    references = Reference.objects.order_by("type", "value", "pk")
    if reference_type is not None:
        references = references.filter(type=reference_type)
    return references


def manager_calendar_events(
    *, user: User, start: datetime, end: datetime, resource_id: int | None = None
) -> Iterator[Booking | BlockedInterval]:
    """Объединяет две упорядоченные выборки владельца по пересечению полуинтервалов."""

    if not user.is_authenticated or not user.is_active or user.role != Role.MANAGER:
        return iter(())

    period = Q(start_at__lt=end, end_at__gt=start)
    if resource_id is not None:
        period &= Q(resource_id=resource_id)

    bookings = (
        provider_booking_list(user=user, ordering="start_at")
        .filter(period)
        .only(
            "start_at",
            "end_at",
            "status",
            "resource__name",
            "user__first_name",
            "user__last_name",
            "user__username",
        )
    )
    blocks = (
        BlockedInterval.objects.filter(period, resource__manager=user)
        .select_related("resource")
        .only("start_at", "end_at", "reason", "resource__name")
        .order_by("start_at", "pk")
    )
    return merge(bookings.iterator(), blocks.iterator(), key=lambda event: event.start_at)
