from collections.abc import Callable
from datetime import datetime

import pytest
from django.core.exceptions import ValidationError
from django.db import connection
from django.db.models.deletion import ProtectedError

from apps.accounts.models import Role, User
from apps.bookings.models import Booking, BookingStatus, Resource, ResourceKind

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize("kind", ResourceKind.values)
def test_manager_can_manage_multiple_resources(kind: str, resource_manager: User) -> None:
    """Функция, проверяющая привязку ресурсов всех доменов к одному менеджеру"""

    resource = Resource(name="Managed resource", kind=kind, capacity=2, manager=resource_manager)
    resource.full_clean()
    resource.save()
    second = Resource(name="Another resource", kind=kind, capacity=4, manager=resource_manager)
    second.full_clean()
    second.save()

    assert set(resource_manager.managed_resources.all()) == {resource, second}


def test_database_fills_text_fields_for_insert_without_them() -> None:
    """Функция, проверяющая вставку ресурса кодом, который не знает об адресе и описании"""

    assert Resource().address == ""
    assert Resource().description == ""

    with connection.cursor() as cursor:
        cursor.execute(
            "INSERT INTO bookings_resource (created_at, updated_at, kind, name, capacity,"
            " is_active, status, moderation_status, rejection_reason)"
            " VALUES (now(), now(), 'HOTEL_ROOM', 'Room', 2, true, 'ACTIVE', 'PENDING', '')"
        )

    resource = Resource.objects.get()
    assert resource.address == ""
    assert resource.description == ""


def test_resource_validation_limits_description_length(resource_manager: User) -> None:
    """Функция, проверяющая предел длины описания на уровне модели"""

    resource = Resource(
        kind=ResourceKind.HOTEL_ROOM,
        name="Room",
        capacity=2,
        manager=resource_manager,
        description="x" * 2000,
    )
    resource.full_clean()

    resource.description += "x"
    with pytest.raises(ValidationError) as error:
        resource.full_clean()

    assert error.value.message_dict.keys() == {"description"}


@pytest.mark.parametrize("role", [Role.CLIENT, Role.ADMIN])
def test_resource_validation_rejects_owner_without_manager_role(role: str) -> None:
    """Функция, проверяющая запрет назначения клиента или администратора менеджером ресурса"""

    owner = User.objects.create_user(username="invalid-owner", role=role)
    resource = Resource(name="Room", kind=ResourceKind.UNIVERSITY_ROOM, capacity=2, manager=owner)

    with pytest.raises(ValidationError) as exc:
        resource.full_clean()

    assert "manager" in exc.value.message_dict
    assert not Resource.objects.exists()


def test_resource_validation_requires_manager() -> None:
    """Функция, проверяющая обязательное назначение менеджера при валидации нового ресурса"""

    resource = Resource(name="Room", kind=ResourceKind.UNIVERSITY_ROOM, capacity=2)

    with pytest.raises(ValidationError) as exc:
        resource.full_clean()

    assert "manager" in exc.value.message_dict


@pytest.mark.parametrize("kind", ResourceKind.values)
@pytest.mark.parametrize("bulk", [False, True], ids=["instance", "queryset"])
def test_manager_deletion_removes_only_owned_resources(
    kind: str,
    bulk: bool,
    resource_manager: User,
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая каскадное удаление ресурсов только удаляемого менеджера"""

    owned = [listing_factory(kind=kind), listing_factory(kind=kind)]
    other_manager = User.objects.create_user(username="other-manager", role=Role.MANAGER)
    foreign = listing_factory(kind=kind, manager=other_manager)
    legacy = listing_factory(kind=kind, manager=None)
    manager_id = resource_manager.pk

    if bulk:
        User.objects.filter(pk=manager_id).delete()
    else:
        resource_manager.delete()

    assert not User.objects.filter(pk=manager_id).exists()
    assert not Resource.objects.filter(pk__in=[resource.pk for resource in owned]).exists()
    assert set(Resource.objects.all()) == {foreign, legacy}


@pytest.mark.parametrize("status", BookingStatus.values)
def test_manager_deletion_preserves_booking_history(
    status: str,
    resource_manager: User,
    resource: Resource,
    user: User,
    times: tuple[datetime, datetime],
) -> None:
    """Функция, проверяющая защиту менеджера и его ресурсов от удаления вместе с бронями"""

    start, end = times
    booking = Booking.objects.create(
        resource=resource, user=user, start_at=start, end_at=end, guests=1, status=status
    )
    manager_id = resource_manager.pk

    with pytest.raises(ProtectedError):
        resource_manager.delete()

    resource.refresh_from_db()
    assert resource.manager_id == manager_id
    assert User.objects.filter(pk=manager_id).exists()
    assert Booking.objects.get(pk=booking.pk).status == status


@pytest.mark.parametrize("bulk", [False, True], ids=["instance", "queryset"])
@pytest.mark.parametrize("status", BookingStatus.values)
def test_manager_deletion_preserves_all_resources_if_any_has_bookings(
    bulk: bool,
    status: str,
    resource_manager: User,
    listing_factory: Callable[..., Resource],
    user: User,
    times: tuple[datetime, datetime],
) -> None:
    """Функция, проверяющая сохранение даже ресурсов без броней при отказе в удалении менеджера"""

    empty_resource = listing_factory()
    booked_resource = listing_factory()
    booking = Booking.objects.create(
        resource=booked_resource,
        user=user,
        start_at=times[0],
        end_at=times[1],
        guests=1,
        status=status,
    )
    manager_id = resource_manager.pk

    with pytest.raises(ProtectedError):
        if bulk:
            User.objects.filter(pk=manager_id).delete()
        else:
            resource_manager.delete()

    assert User.objects.filter(pk=manager_id).exists()
    assert set(Resource.objects.filter(manager_id=manager_id).values_list("pk", flat=True)) == {
        empty_resource.pk,
        booked_resource.pk,
    }
    booking.refresh_from_db()
    assert booking.resource_id == booked_resource.pk
    assert booking.status == status
