from collections.abc import Callable
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import (
    ModerationStatus,
    Reference,
    ReferenceType,
    Resource,
    ResourceKind,
    ResourceStatus,
)

pytestmark = pytest.mark.django_db
CATALOG_URL = "/api/v1/listings/"
PROVIDER_LISTINGS_URL = "/api/v1/provider/listings/"
REJECTION_REASON = "Проверьте адрес помещения"


@pytest.fixture
def provider() -> User:
    """Функция, создающая поставщика объявлений"""

    return User.objects.create_user(username="provider", role=Role.MANAGER)


@pytest.fixture
def provider_listings(
    provider: User, listing_factory: Callable[..., Resource]
) -> dict[ModerationStatus, Resource]:
    """Функция, создающая по одному объявлению поставщика в каждом статусе"""

    admin = User.objects.create_user(username="moderator", role=Role.ADMIN)
    return {
        ModerationStatus.PENDING: listing_factory(manager=provider),
        ModerationStatus.APPROVED: listing_factory(
            manager=provider, moderation_status=ModerationStatus.APPROVED
        ),
        ModerationStatus.REJECTED: listing_factory(
            manager=provider,
            moderation_status=ModerationStatus.REJECTED,
            rejection_reason=REJECTION_REASON,
            moderated_at=timezone.now(),
            moderated_by=admin,
        ),
        ModerationStatus.HIDDEN: listing_factory(
            manager=provider, moderation_status=ModerationStatus.HIDDEN, is_active=False
        ),
    }


@pytest.mark.parametrize("role", [Role.CLIENT, Role.MANAGER])
def test_catalog_lists_only_active_approved_listings(
    role: Role,
    provider: User,
    provider_listings: dict[ModerationStatus, Resource],
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая видимость в каталоге для клиента и владельца объявлений"""

    client = APIClient()
    user = provider if role == Role.MANAGER else User.objects.create_user(username="client")
    client.force_authenticate(user=user)
    approved = provider_listings[ModerationStatus.APPROVED]
    listing_factory(moderation_status=ModerationStatus.APPROVED, is_active=False)
    listing_factory(moderation_status=ModerationStatus.HIDDEN)

    response = client.get(CATALOG_URL)

    assert response.status_code == 200
    assert response.json() == {
        "count": 1,
        "page": 1,
        "page_size": 20,
        "results": [
            {
                "id": approved.pk,
                "title": approved.name,
                "category": approved.kind,
                "capacity": approved.capacity,
                "price": None,
                "address": "",
                "description": "",
                "equipment": [],
            }
        ],
    }


@pytest.mark.parametrize(
    ("price", "expected"),
    [(Decimal("1200.50"), "1200.50"), (Decimal("0"), "0.00"), (None, None)],
)
@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_endpoints_return_price(
    url: str,
    price: Decimal | None,
    expected: str | None,
    provider: User,
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая вывод заданной, нулевой и отсутствующей цены объявления"""

    client = APIClient()
    client.force_authenticate(user=provider)
    listing_factory(manager=provider, moderation_status=ModerationStatus.APPROVED, price=price)

    response = client.get(url)

    assert response.status_code == 200
    assert [row["price"] for row in response.json()["results"]] == [expected]


@pytest.mark.parametrize("address", ["Корпус М · улица Мира, 19 · 3 этаж", ""])
@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_endpoints_return_address(
    url: str, address: str, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая вывод заданного и пустого адреса объявления"""

    client = APIClient()
    client.force_authenticate(user=provider)
    listing_factory(manager=provider, moderation_status=ModerationStatus.APPROVED, address=address)

    response = client.get(url)

    assert response.status_code == 200
    assert [row["address"] for row in response.json()["results"]] == [address]


def _listing_rows(*, client: APIClient, url: str, listing: Resource) -> list[dict]:
    """Функция, возвращающая объявление из списка и, у поставщика, из его карточки"""

    listed = client.get(url)
    assert listed.status_code == 200
    rows = listed.json()["results"]
    if url == PROVIDER_LISTINGS_URL:
        detail = client.get(f"{url}{listing.pk}/")
        assert detail.status_code == 200
        rows = [*rows, detail.json()]
    return rows


@pytest.mark.parametrize("description", ["Проектор и доска.\nВход со двора.", ""])
@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_endpoints_return_description(
    url: str, description: str, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая вывод заданного и пустого описания объявления"""

    client = APIClient()
    client.force_authenticate(user=provider)
    listing = listing_factory(
        manager=provider, moderation_status=ModerationStatus.APPROVED, description=description
    )

    rows = _listing_rows(client=client, url=url, listing=listing)

    assert [row["description"] for row in rows] == [description] * len(rows)


@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_endpoints_return_only_active_equipment(
    url: str, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая отбор и порядок оборудования объявления"""

    client = APIClient()
    client.force_authenticate(user=provider)
    listing = listing_factory(manager=provider, moderation_status=ModerationStatus.APPROVED)
    equipment = ReferenceType.EQUIPMENT_UNIT
    listing.references.add(
        Reference.objects.create(type=equipment, value="Проектор"),
        Reference.objects.create(type=equipment, value="Доска"),
        Reference.objects.create(type=equipment, value="Микрофон", is_active=False),
        Reference.objects.create(type=ReferenceType.LOCATION_TYPE, value="Аудитория"),
    )
    Reference.objects.create(type=equipment, value="Не привязано")

    rows = _listing_rows(client=client, url=url, listing=listing)

    assert [row["equipment"] for row in rows] == [["Доска", "Проектор"]] * len(rows)


@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_list_queries_do_not_grow_with_listings(
    url: str, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая отсутствие отдельных запросов оборудования на каждое объявление"""

    client = APIClient()
    client.force_authenticate(user=provider)
    reference = Reference.objects.create(type=ReferenceType.EQUIPMENT_UNIT, value="Проектор")

    def count_queries(*, listings: int) -> int:
        """Функция, добавляющая объявления с оборудованием и считающая запросы списка"""

        while Resource.objects.count() < listings:
            listing = listing_factory(manager=provider, moderation_status=ModerationStatus.APPROVED)
            listing.references.add(reference)
        with CaptureQueriesContext(connection) as queries:
            response = client.get(url)
        assert [row["equipment"] for row in response.json()["results"]] == [["Проектор"]] * listings
        return len(queries)

    assert count_queries(listings=1) == count_queries(listings=5)


@pytest.mark.parametrize("search", ["проектор", "ПРОЕКТОР", "переговорная"])
def test_catalog_searches_name_or_description(
    search: str, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая поиск по названию и описанию без повторов в выдаче"""

    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username="client"))
    approved = {"moderation_status": ModerationStatus.APPROVED}
    both = listing_factory(
        name="Переговорная с проектором", description="Переговорная, проектор", **approved
    )
    equipment = ReferenceType.EQUIPMENT_UNIT
    both.references.add(
        Reference.objects.create(type=equipment, value="Проектор"),
        Reference.objects.create(type=equipment, value="Доска"),
    )
    by_name = listing_factory(name="Переговорная, есть проектор", **approved)
    by_description = listing_factory(
        name="Room 2", description="Переговорная.\nПроектор в комплекте", **approved
    )
    listing_factory(name="Room 3", description="Только доска", **approved)
    listing_factory(description="Переговорная, проектор")

    response = client.get(CATALOG_URL, {"search": search})

    assert response.status_code == 200
    assert response.json()["count"] == 3
    assert [row["id"] for row in response.json()["results"]] == [
        by_description.pk,
        by_name.pk,
        both.pk,
    ]


@pytest.mark.parametrize("role", [Role.MANAGER, Role.ADMIN])
def test_provider_search_ignores_description(
    role: Role, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая, что поиск поставщика по-прежнему идёт только по названию"""

    client = APIClient()
    user = (
        provider
        if role == Role.MANAGER
        else User.objects.create_user(username="admin", role=Role.ADMIN)
    )
    client.force_authenticate(user=user)
    listing_factory(manager=provider, description="Проектор")

    response = client.get(PROVIDER_LISTINGS_URL, {"search": "Проектор"})

    assert response.status_code == 200
    assert response.json()["count"] == 0


def test_catalog_hides_archived_listings(listing_factory: Callable[..., Resource]) -> None:
    """Функция, проверяющая отсутствие архивных объявлений в клиентском каталоге"""

    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username="client"))
    visible = listing_factory(moderation_status=ModerationStatus.APPROVED)
    listing_factory(moderation_status=ModerationStatus.APPROVED, status=ResourceStatus.ARCHIVED)

    response = client.get(CATALOG_URL)

    assert response.status_code == 200
    assert [row["id"] for row in response.json()["results"]] == [visible.pk]


def test_catalog_applies_moderation_before_search_pagination(
    provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая фильтрацию и количество результатов до разбиения на страницы"""

    client = APIClient()
    client.force_authenticate(user=provider)
    approved_fields = {"moderation_status": ModerationStatus.APPROVED}
    first = listing_factory(**approved_fields)
    second = listing_factory(**approved_fields)
    listing_factory(name="Hotel meeting room", kind=ResourceKind.HOTEL_ROOM, **approved_fields)
    listing_factory(name="Lecture hall", **approved_fields)
    listing_factory()
    filters = {
        "category": ResourceKind.UNIVERSITY_ROOM,
        "search": "MEETING",
        "page_size": 1,
        "moderation_status": ModerationStatus.PENDING,
    }

    first_page = client.get(CATALOG_URL, filters)
    second_page = client.get(CATALOG_URL, filters | {"page": 2})

    assert first_page.status_code == second_page.status_code == 200
    assert first_page.json()["count"] == second_page.json()["count"] == 2
    assert [row["id"] for row in first_page.json()["results"]] == [second.pk]
    assert [row["id"] for row in second_page.json()["results"]] == [first.pk]


def test_provider_lists_own_listings_in_all_statuses(
    provider: User,
    provider_listings: dict[ModerationStatus, Resource],
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая статусы, причину отклонения и изоляцию объявлений поставщика"""

    client = APIClient()
    client.force_authenticate(user=provider)
    other_provider = User.objects.create_user(username="other_provider", role=Role.MANAGER)
    listing_factory(manager=other_provider, moderation_status=ModerationStatus.APPROVED)
    listing_factory(manager=other_provider)
    listing_factory()

    response = client.get(
        PROVIDER_LISTINGS_URL,
        {"provider": other_provider.pk, "moderation_status": ModerationStatus.APPROVED},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["count"] == len(provider_listings)
    assert {listing["id"] for listing in data["results"]} == {
        listing.pk for listing in provider_listings.values()
    }
    rows = {listing["moderation_status"]: listing for listing in data["results"]}
    assert rows.keys() == provider_listings.keys()
    assert rows[ModerationStatus.REJECTED]["rejection_reason"] == REJECTION_REASON
    assert rows[ModerationStatus.HIDDEN]["is_active"] is False


@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_endpoints_require_authentication(url: str) -> None:
    """Функция, проверяющая требование аутентификации для обоих списков"""

    response = APIClient().get(url)

    assert response.status_code == 403
    assert response.json()["code"] == "UNAUTHORIZED"


@pytest.mark.parametrize(
    ("role", "is_active"),
    [(Role.CLIENT, True), (Role.ADMIN, False), (Role.MANAGER, False)],
)
def test_provider_listing_requires_active_manager(role: Role, is_active: bool) -> None:
    """Функция, проверяющая запрет списка для клиента и заблокированных пользователей"""

    client = APIClient()
    user = User.objects.create_user(username="user", role=role, is_active=is_active)
    client.force_authenticate(user=user)

    response = client.get(PROVIDER_LISTINGS_URL)

    assert response.status_code == 403
    assert response.json()["code"] == "ACCESS_DENIED"


@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
@pytest.mark.parametrize(
    "params",
    [
        {"category": "SPACESHIP"},
        {"page": 0},
        {"page": "abc"},
        {"page_size": 0},
        {"page_size": 101},
    ],
)
def test_listing_endpoints_reject_invalid_query(url: str, params: dict[str, object]) -> None:
    """Функция, проверяющая ошибку валидации для неверных параметров поиска и пагинации"""

    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username="manager", role=Role.MANAGER))

    response = client.get(url, params)

    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"
    assert set(response.json()["details"]) == set(params)


@pytest.mark.parametrize("url", [CATALOG_URL, PROVIDER_LISTINGS_URL])
def test_listing_endpoints_return_empty_page_beyond_last(
    url: str, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая пустую страницу с общим количеством после последней страницы"""

    client = APIClient()
    client.force_authenticate(user=provider)
    listing_factory(manager=provider, moderation_status=ModerationStatus.APPROVED)

    response = client.get(url, {"page": 2})

    assert response.status_code == 200
    assert response.json() == {"count": 1, "page": 2, "page_size": 20, "results": []}


@pytest.mark.parametrize("role", [Role.CLIENT, Role.MANAGER])
def test_catalog_ignores_provider_filter(
    role: Role, provider: User, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая, что клиент и менеджер не сужают каталог фильтром по поставщику"""

    client = APIClient()
    other_provider = User.objects.create_user(username="other_provider", role=Role.MANAGER)
    user = provider if role == Role.MANAGER else User.objects.create_user(username="client")
    client.force_authenticate(user=user)
    own = listing_factory(manager=provider, moderation_status=ModerationStatus.APPROVED)
    foreign = listing_factory(manager=other_provider, moderation_status=ModerationStatus.APPROVED)

    response = client.get(CATALOG_URL, {"provider": other_provider.pk})

    assert response.status_code == 200
    assert {row["id"] for row in response.json()["results"]} == {own.pk, foreign.pk}


@pytest.mark.parametrize(
    "changes",
    [{"is_active": False}, {"role": Role.CLIENT}, {"role": Role.ADMIN}],
)
@pytest.mark.parametrize("require_manager", [False, True])
def test_catalog_hides_listings_of_removed_provider(
    changes: dict[str, object],
    listing_factory: Callable[..., Resource],
    settings,
    require_manager: bool,
) -> None:
    """Функция, проверяющая скрытие объявлений заблокированного или лишённого роли поставщика"""

    client = APIClient()
    client.force_authenticate(user=User.objects.create_user(username="client"))
    settings.BOOKING_REQUIRE_ACTIVE_MANAGER = require_manager
    removed = User.objects.create_user(username="removed", role=Role.MANAGER)
    active = User.objects.create_user(username="active", role=Role.MANAGER)
    listing_factory(manager=removed, moderation_status=ModerationStatus.APPROVED)
    visible_with_manager = listing_factory(
        manager=active, moderation_status=ModerationStatus.APPROVED
    )
    unassigned = listing_factory(manager=None, moderation_status=ModerationStatus.APPROVED)
    User.objects.filter(pk=removed.pk).update(**changes)

    response = client.get(CATALOG_URL)

    assert response.status_code == 200
    expected = {visible_with_manager.pk}
    if not require_manager:
        expected.add(unassigned.pk)
    assert {row["id"] for row in response.json()["results"]} == expected
