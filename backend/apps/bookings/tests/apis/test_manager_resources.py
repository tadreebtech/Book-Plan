from collections.abc import Callable
from datetime import datetime, timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import (
    Booking,
    BookingStatus,
    Category,
    ModerationStatus,
    Resource,
    ResourceActivationAction,
    ResourceActivationLog,
    ResourceKind,
)

pytestmark = pytest.mark.django_db

RESOURCES_URL = "/api/v1/manager/resources/"
ADDRESS = "Корпус М · улица Мира, 19 · 3 этаж"
DESCRIPTION = "Переговорная с проектором.\n\nВход со двора."


@pytest.fixture
def manager(resource_manager: User) -> User:
    """Функция, возвращающая общего менеджера ресурсов, владельца объявлений из listing_factory"""

    return resource_manager


@pytest.fixture
def manager_client(manager: User) -> APIClient:
    """Функция, создающая API-клиент менеджера ресурсов"""

    client = APIClient()
    client.force_authenticate(user=manager)
    return client


@pytest.fixture
def payload() -> dict:
    """Функция, подготавливающая корректные данные ресурса"""

    category = Category.objects.create(name="Rooms", slug="rooms")
    return {
        "kind": ResourceKind.UNIVERSITY_ROOM,
        "name": "  Meeting room  ",
        "address": f"  {ADDRESS}  ",
        "description": f"\n  {DESCRIPTION}  \n",
        "category": category.pk,
        "price": "1200.50",
        "capacity": 10,
    }


@pytest.fixture
def owned_resource(listing_factory: Callable[..., Resource], manager: User) -> Resource:
    """Функция, создающая собственный ресурс менеджера без цены и категории"""

    return listing_factory(manager=manager)


def test_manager_creates_reads_and_updates_resource(
    manager_client: APIClient, manager: User, payload: dict, admin_user: User
) -> None:
    """Функция, проверяющая создание, чтение и частичное обновление своего ресурса"""

    protected_fields = {
        "manager": admin_user.pk,
        "is_active": False,
        "moderation_status": ModerationStatus.APPROVED,
    }
    created = manager_client.post(RESOURCES_URL, payload | protected_fields, format="json")
    assert created.status_code == 201
    data = created.json()
    assert data["manager"] == manager.pk
    assert data["name"] == "Meeting room"
    assert data["address"] == ADDRESS
    assert data["description"] == DESCRIPTION
    assert data["category"] == payload["category"]
    assert data["category_name"] == "Rooms"
    assert data["price"] == payload["price"]
    assert data["capacity"] == payload["capacity"]
    assert data["is_active"] is True
    assert data["moderation_status"] == ModerationStatus.PENDING

    url = f"{RESOURCES_URL}{data['id']}/"
    read = manager_client.get(url)
    assert read.status_code == 200
    assert read.json() == data

    updated = manager_client.patch(
        url, {"name": "Conference room", "price": 0} | protected_fields, format="json"
    )
    assert updated.status_code == 200
    expected = data | {
        "name": "Conference room",
        "price": "0.00",
        "updated_at": updated.json()["updated_at"],
    }
    assert updated.json() == expected
    assert manager_client.get(url).json() == expected


@pytest.mark.parametrize("request_format", ["json", "multipart"])
@pytest.mark.parametrize("address", [None, "", "   "])
def test_manager_creates_resource_without_address(
    manager_client: APIClient, payload: dict, address: str | None, request_format: str
) -> None:
    """Функция, проверяющая пустой адрес при создании без него или с пустой строкой"""

    del payload["address"]
    if address is not None:
        payload["address"] = address

    response = manager_client.post(RESOURCES_URL, payload, format=request_format)

    assert response.status_code == 201
    assert response.json()["address"] == ""
    assert Resource.objects.get(pk=response.json()["id"]).address == ""


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("  Новый адрес  ", "Новый адрес"),
        ("x" * 255, "x" * 255),
        (f" {'x' * 255} ", "x" * 255),
        ("", ""),
        ("   ", ""),
    ],
)
def test_manager_updates_and_clears_address(
    manager_client: APIClient,
    manager: User,
    listing_factory: Callable[..., Resource],
    value: str,
    expected: str,
) -> None:
    """Функция, проверяющая изменение, обрезку пробелов и очистку адреса"""

    resource = listing_factory(manager=manager, address=ADDRESS)
    url = f"{RESOURCES_URL}{resource.pk}/"

    unchanged = manager_client.patch(url, {"capacity": 5}, format="json")
    assert unchanged.status_code == 200
    assert unchanged.json()["address"] == ADDRESS

    response = manager_client.patch(url, {"address": value}, format="json")

    assert response.status_code == 200
    assert response.json()["address"] == expected
    assert manager_client.get(url).json()["address"] == expected
    assert manager_client.get(RESOURCES_URL).json()["results"][0]["address"] == expected
    resource.refresh_from_db()
    assert resource.address == expected


@pytest.mark.parametrize("request_format", ["json", "multipart"])
@pytest.mark.parametrize("description", [None, "", " \n "])
def test_manager_creates_resource_without_description(
    manager_client: APIClient, payload: dict, description: str | None, request_format: str
) -> None:
    """Функция, проверяющая пустое описание при создании без него или с пустой строкой"""

    del payload["description"]
    if description is not None:
        payload["description"] = description

    response = manager_client.post(RESOURCES_URL, payload, format=request_format)

    assert response.status_code == 201
    assert response.json()["description"] == ""
    assert Resource.objects.get(pk=response.json()["id"]).description == ""


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("  Первая строка\nВторая строка  ", "Первая строка\nВторая строка"),
        ("x" * 2000, "x" * 2000),
        (f"\n{'x' * 2000}\n", "x" * 2000),
        ("", ""),
        (" \n ", ""),
    ],
)
def test_manager_updates_and_clears_description(
    manager_client: APIClient,
    manager: User,
    listing_factory: Callable[..., Resource],
    value: str,
    expected: str,
) -> None:
    """Функция, проверяющая изменение, обрезку пробелов и очистку описания"""

    resource = listing_factory(manager=manager, description=DESCRIPTION)
    url = f"{RESOURCES_URL}{resource.pk}/"

    unchanged = manager_client.patch(url, {"capacity": 5}, format="json")
    assert unchanged.status_code == 200
    assert unchanged.json()["description"] == DESCRIPTION

    response = manager_client.patch(url, {"description": value}, format="json")

    assert response.status_code == 200
    assert response.json()["description"] == expected
    assert manager_client.get(url).json()["description"] == expected
    assert manager_client.get(RESOURCES_URL).json()["results"][0]["description"] == expected
    resource.refresh_from_db()
    assert resource.description == expected


def test_list_shows_only_owned_resources(
    manager_client: APIClient, owned_resource: Resource, listing_factory: Callable[..., Resource]
) -> None:
    """Функция, проверяющая выборку и пагинацию собственных ресурсов"""

    other_manager = User.objects.create_user(username="other_manager", role=Role.MANAGER)
    listing_factory(manager=other_manager)
    listing_factory(manager=None)
    inactive = listing_factory(manager=owned_resource.manager, is_active=False)

    response = manager_client.get(RESOURCES_URL, {"page_size": 1})
    assert response.status_code == 200
    data = response.json()
    assert data["count"] == 2
    assert data["page"] == 1
    assert data["page_size"] == 1
    assert [item["id"] for item in data["results"]] == [inactive.pk]


@pytest.mark.parametrize("method", ["get", "patch", "delete"])
def test_other_managers_resource_is_not_found(
    manager_client: APIClient, listing_factory: Callable[..., Resource], method: str
) -> None:
    """Функция, проверяющая изоляцию чужого ресурса во всех операциях с карточкой"""

    other_manager = User.objects.create_user(username="other_manager", role=Role.MANAGER)
    resource = listing_factory(manager=other_manager)
    response = getattr(manager_client, method)(f"{RESOURCES_URL}{resource.pk}/")
    assert response.status_code == 404
    assert response.json() == {
        "code": "NOT_FOUND",
        "message": "Requested object not found.",
        "details": {},
    }
    resource.refresh_from_db()
    assert resource.is_active is True


@pytest.mark.parametrize(
    ("role", "is_active", "code"),
    [
        (None, True, "UNAUTHORIZED"),
        (Role.CLIENT, True, "ACCESS_DENIED"),
        (Role.ADMIN, True, "ACCESS_DENIED"),
        (Role.MANAGER, False, "ACCESS_DENIED"),
    ],
)
def test_only_active_managers_have_access(
    owned_resource: Resource, role: str | None, is_active: bool, code: str
) -> None:
    """Функция, проверяющая права доступа для каждого маршрута и метода"""

    client = APIClient()
    if role is not None:
        user = User.objects.create_user(username="requester", role=role, is_active=is_active)
        client.force_authenticate(user=user)
    url = f"{RESOURCES_URL}{owned_resource.pk}/"
    for method, path in (
        (client.get, RESOURCES_URL),
        (client.post, RESOURCES_URL),
        (client.get, url),
        (client.patch, url),
        (client.delete, url),
    ):
        response = method(path)
        assert response.status_code == 403
        assert response.json()["code"] == code


def test_create_requires_all_fields(manager_client: APIClient) -> None:
    """Функция, проверяющая обязательность полей при создании"""

    response = manager_client.post(RESOURCES_URL, {}, format="json")
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"
    assert response.json()["details"].keys() == {"kind", "name", "category", "price", "capacity"}


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("kind", "ROOM"),
        ("name", ""),
        ("name", "  "),
        ("name", "x" * 256),
        ("name", 123),
        ("name", None),
        ("address", "x" * 256),
        ("address", 123),
        ("address", 1.5),
        ("address", True),
        ("address", ["Room"]),
        ("address", {"street": "Mira"}),
        ("address", None),
        ("description", "x" * 2001),
        ("description", 123),
        ("description", 1.5),
        ("description", True),
        ("description", ["Room"]),
        ("description", {"text": "Room"}),
        ("description", None),
        ("category", None),
        ("category", 0),
        ("category", True),
        ("category", "unknown"),
        ("category", 999999),
        ("price", None),
        ("price", "-0.01"),
        ("price", "1.001"),
        ("price", "10000000000.00"),
        ("price", "NaN"),
        ("capacity", None),
        ("capacity", 0),
        ("capacity", -1),
        ("capacity", 1.5),
        ("capacity", 2**31),
    ],
)
def test_create_and_update_report_invalid_field(
    manager_client: APIClient, payload: dict, owned_resource: Resource, field: str, value: object
) -> None:
    """Функция, проверяющая ошибки полей и отсутствие записи при неверных данных"""

    url = f"{RESOURCES_URL}{owned_resource.pk}/"
    original_value = getattr(owned_resource, field)
    count = Resource.objects.count()

    for response in (
        manager_client.post(RESOURCES_URL, payload | {field: value}, format="json"),
        manager_client.patch(url, {field: value}, format="json"),
    ):
        assert response.status_code == 400
        assert response.json()["code"] == "VALIDATION_ERROR"
        assert response.json()["details"].keys() == {field}
        assert response.json()["details"][field]
    assert Resource.objects.count() == count
    owned_resource.refresh_from_db()
    assert getattr(owned_resource, field) == original_value


def test_manager_can_patch_legacy_resource(
    manager_client: APIClient, owned_resource: Resource
) -> None:
    """Функция, проверяющая частичное обновление старого ресурса без цены и категории"""

    response = manager_client.patch(
        f"{RESOURCES_URL}{owned_resource.pk}/", {"capacity": 5}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["capacity"] == 5
    assert response.json()["category"] is None
    assert response.json()["price"] is None


def test_delete_conflicts_with_active_bookings(
    manager_client: APIClient,
    owned_resource: Resource,
    user: User,
    times: tuple[datetime, datetime],
) -> None:
    """Функция, проверяющая запрет удаления при действующей подтверждённой брони"""

    booking = Booking.objects.create(
        resource=owned_resource,
        user=user,
        start_at=times[0],
        end_at=times[1],
        guests=1,
        status=BookingStatus.CONFIRMED,
    )
    response = manager_client.delete(f"{RESOURCES_URL}{owned_resource.pk}/")
    assert response.status_code == 409
    assert response.json() == {
        "code": "RESOURCE_HAS_ACTIVE_BOOKINGS",
        "message": "The resource has confirmed bookings.",
        "details": {},
    }
    owned_resource.refresh_from_db()
    booking.refresh_from_db()
    assert owned_resource.is_active is True
    assert booking.status == BookingStatus.CONFIRMED
    assert not ResourceActivationLog.objects.filter(resource_id=owned_resource.pk).exists()


@pytest.mark.parametrize("booking_status", [BookingStatus.CANCELLED, BookingStatus.COMPLETED])
def test_delete_deactivates_resource_and_preserves_history(
    manager_client: APIClient,
    manager: User,
    owned_resource: Resource,
    user: User,
    times: tuple[datetime, datetime],
    booking_status: str,
) -> None:
    """Функция, проверяющая мягкое удаление при наличии только истории броней"""

    booking = Booking.objects.create(
        resource=owned_resource,
        user=user,
        start_at=times[0],
        end_at=times[1],
        guests=1,
        status=booking_status,
    )
    url = f"{RESOURCES_URL}{owned_resource.pk}/"
    for _ in range(2):
        response = manager_client.delete(url)
        assert response.status_code == 204
        assert response.content == b""

    owned_resource.refresh_from_db()
    booking.refresh_from_db()
    assert owned_resource.is_active is False
    assert booking.status == booking_status
    assert manager_client.get(url).json()["is_active"] is False
    log = ResourceActivationLog.objects.get(resource_id=owned_resource.pk)
    assert log.actor == manager
    assert log.action == ResourceActivationAction.DEACTIVATED


def test_delete_removes_resource_from_catalog_and_blocks_new_bookings(
    manager_client: APIClient,
    manager: User,
    listing_factory: Callable[..., Resource],
    user: User,
    times: tuple[datetime, datetime],
) -> None:
    """Функция, проверяющая недоступность мягко удалённого ресурса для клиентов"""

    resource = listing_factory(manager=manager, moderation_status=ModerationStatus.APPROVED)
    client = APIClient()
    client.force_authenticate(user=user)
    catalog_url = "/api/v1/listings/"
    assert client.get(catalog_url).json()["count"] == 1
    assert manager_client.delete(f"{RESOURCES_URL}{resource.pk}/").status_code == 204
    assert client.get(catalog_url).json()["count"] == 0

    response = client.post(
        "/api/v1/bookings/",
        {
            "resource": resource.pk,
            "start_at": times[0].isoformat(),
            "end_at": times[1].isoformat(),
            "guests": 1,
        },
        format="json",
    )
    assert response.status_code == 400
    assert response.json()["code"] == "RESOURCE_UNAVAILABLE"


def test_delete_allows_resource_with_ended_confirmed_booking(
    manager_client: APIClient, owned_resource: Resource, user: User
) -> None:
    """Функция, проверяющая удаление ресурса с завершившейся подтверждённой бронью"""

    end_at = timezone.now() - timedelta(hours=1)
    booking = Booking.objects.create(
        resource=owned_resource,
        user=user,
        start_at=end_at - timedelta(hours=1),
        end_at=end_at,
        guests=1,
        status=BookingStatus.CONFIRMED,
    )
    response = manager_client.delete(f"{RESOURCES_URL}{owned_resource.pk}/")
    assert response.status_code == 204
    owned_resource.refresh_from_db()
    booking.refresh_from_db()
    assert owned_resource.is_active is False
    assert booking.status == BookingStatus.CONFIRMED


def test_manager_category_options(manager_client, payload, client_user):
    url = "/api/v1/manager/categories/"
    inactive = Category.objects.create(name="Hidden", slug="hidden", is_active=False)
    page = manager_client.get(url, {"page_size": 1})
    assert page.status_code == 200
    assert page.data["count"] == 1
    assert page.data["results"] == [{"id": payload["category"], "name": "Rooms"}]
    assert manager_client.post(url, {}, format="json").status_code == 405
    invalid = manager_client.post(RESOURCES_URL, payload | {"category": inactive.pk}, format="json")
    assert invalid.status_code == 400
    assert "category" in invalid.data["details"]
    guest = APIClient()
    assert guest.get(url).status_code == 403
    guest.force_authenticate(client_user)
    assert guest.get(url).status_code == 403
