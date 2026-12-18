from collections.abc import Callable
from datetime import datetime

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import Booking, Resource, ResourceKind

pytestmark = pytest.mark.django_db
LISTINGS_URL = "/api/v1/provider/listings/"
BOOKINGS_URL = "/api/v1/provider/bookings/"


@pytest.fixture
def manager_client(resource_manager: User) -> APIClient:
    """Функция, создающая клиент API с правами менеджера ресурсов"""

    client = APIClient()
    client.force_authenticate(user=resource_manager)
    return client


@pytest.fixture
def incoming_booking(
    resource: Resource, client_user: User, times: tuple[datetime, datetime]
) -> Booking:
    """Функция, создающая входящую бронь ресурса тестового менеджера"""

    return Booking.objects.create(
        resource=resource, user=client_user, start_at=times[0], end_at=times[1], guests=2
    )


@pytest.mark.parametrize("kind", ResourceKind.values)
@pytest.mark.parametrize("as_admin", [False, True])
def test_owner_and_admin_can_read_resource(
    kind: str,
    as_admin: bool,
    admin_client: APIClient,
    manager_client: APIClient,
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая чтение владельцем и администратором ресурсов каждого домена"""

    resource = listing_factory(kind=kind)
    client = admin_client if as_admin else manager_client

    response = client.get(f"{LISTINGS_URL}{resource.pk}/")

    assert response.status_code == 200
    assert response.json()["id"] == resource.pk


@pytest.mark.parametrize("kind", ResourceKind.values)
def test_manager_cannot_read_foreign_resource(
    kind: str,
    resource_manager: User,
    manager_client: APIClient,
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая ошибку доступа и сохранность чужого ресурса при чтении"""

    other_manager = User.objects.create_user(username="other_manager", role=Role.MANAGER)
    resource = listing_factory(kind=kind, manager=other_manager)
    original = Resource.objects.filter(pk=resource.pk).values().get()

    response = manager_client.get(f"{LISTINGS_URL}{resource.pk}/?provider={resource_manager.pk}")

    assert response.status_code == 403
    assert response.json() == {
        "code": "ACCESS_DENIED",
        "message": "You do not have permission to perform this action.",
        "details": {},
    }
    assert Resource.objects.filter(pk=resource.pk).values().get() == original


@pytest.mark.parametrize(
    "path", [LISTINGS_URL, f"{LISTINGS_URL}1/", BOOKINGS_URL, f"{BOOKINGS_URL}1/"]
)
@pytest.mark.parametrize("identity", ["anonymous", "client", "inactive_manager", "inactive_admin"])
def test_manager_endpoints_deny_other_users(path: str, identity: str) -> None:
    """Функция, проверяющая запрет менеджерских методов для гостя, клиента и заблокированных"""

    client = APIClient()
    if identity != "anonymous":
        role = (
            Role.CLIENT
            if identity == "client"
            else (Role.ADMIN if identity == "inactive_admin" else Role.MANAGER)
        )
        user = User.objects.create_user(
            username=identity, role=role, is_active=not identity.startswith("inactive")
        )
        client.force_authenticate(user=user)

    response = client.get(path)

    assert response.status_code == 403
    assert response.json()["code"] == (
        "UNAUTHORIZED" if identity == "anonymous" else "ACCESS_DENIED"
    )


def test_missing_resource_returns_not_found(manager_client: APIClient) -> None:
    """Функция, проверяющая отличие отсутствующего ресурса от чужого"""

    response = manager_client.get(f"{LISTINGS_URL}999999/")

    assert response.status_code == 404
    assert response.json()["code"] == "NOT_FOUND"


@pytest.mark.parametrize("path", [LISTINGS_URL, BOOKINGS_URL])
@pytest.mark.parametrize("value", ["abc", "0", "9223372036854775808"])
def test_manager_detail_validates_id(path: str, value: str, manager_client: APIClient) -> None:
    """Функция, проверяющая контролируемую ошибку для неверного идентификатора объекта"""

    response = manager_client.get(f"{path}{value}/")

    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_provider_listing_is_read_only(
    method: str, manager_client: APIClient, resource: Resource
) -> None:
    """Функция, проверяющая отсутствие изменяющих методов у адреса /provider/listings/"""

    path = LISTINGS_URL if method == "post" else f"{LISTINGS_URL}{resource.pk}/"

    response = getattr(manager_client, method)(path, {}, format="json")

    assert response.status_code == 405
    assert Resource.objects.filter(pk=resource.pk).exists()


def test_manager_reads_incoming_booking(
    manager_client: APIClient, incoming_booking: Booking
) -> None:
    """Функция, проверяющая чтение брони ресурса текущего менеджера"""

    response = manager_client.get(f"{BOOKINGS_URL}{incoming_booking.pk}/")

    assert response.status_code == 200
    assert response.json()["resource"]["id"] == incoming_booking.resource_id
    assert response.json()["client"]["id"] == incoming_booking.user_id


def test_manager_cannot_read_foreign_booking(incoming_booking: Booking) -> None:
    """Функция, проверяющая ошибку доступа к брони чужого ресурса по её идентификатору"""

    manager = User.objects.create_user(username="outsider", role=Role.MANAGER)
    client = APIClient()
    client.force_authenticate(user=manager)

    response = client.get(f"{BOOKINGS_URL}{incoming_booking.pk}/")

    assert response.status_code == 403
    assert response.json()["code"] == "ACCESS_DENIED"


def test_admin_reads_foreign_booking(admin_client: APIClient, incoming_booking: Booking) -> None:
    """Функция, проверяющая обход ограничения владельца для администратора"""

    response = admin_client.get(f"{BOOKINGS_URL}{incoming_booking.pk}/")

    assert response.status_code == 200
    assert response.json()["id"] == incoming_booking.pk


def test_manager_booking_list_cannot_override_owner(
    manager_client: APIClient,
    incoming_booking: Booking,
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая изоляцию броней до пагинации при подмене фильтра владельца"""

    other_manager = User.objects.create_user(username="outsider", role=Role.MANAGER)
    foreign_resource = listing_factory(manager=other_manager)
    Booking.objects.create(
        resource=foreign_resource,
        user=incoming_booking.user,
        start_at=incoming_booking.start_at,
        end_at=incoming_booking.end_at,
        guests=1,
    )

    response = manager_client.get(BOOKINGS_URL, {"provider": other_manager.pk, "page_size": 1})

    assert response.status_code == 200
    assert response.json()["count"] == 1
    assert [row["id"] for row in response.json()["results"]] == [incoming_booking.pk]


def test_admin_lists_all_resources_and_bookings(
    admin_client: APIClient,
    incoming_booking: Booking,
    listing_factory: Callable[..., Resource],
) -> None:
    """Функция, проверяющая доступ администратора ко всем ресурсам и входящим броням"""

    unassigned = listing_factory(manager=None)

    resources = admin_client.get(LISTINGS_URL)
    bookings = admin_client.get(BOOKINGS_URL)
    unassigned_detail = admin_client.get(f"{LISTINGS_URL}{unassigned.pk}/")

    assert resources.status_code == bookings.status_code == unassigned_detail.status_code == 200
    assert {row["id"] for row in resources.json()["results"]} == {
        incoming_booking.resource_id,
        unassigned.pk,
    }
    assert [row["id"] for row in bookings.json()["results"]] == [incoming_booking.pk]


def test_missing_incoming_booking_returns_not_found(manager_client: APIClient) -> None:
    """Функция, проверяющая ответ для отсутствующей входящей брони"""

    response = manager_client.get(f"{BOOKINGS_URL}999999/")

    assert response.status_code == 404
    assert response.json()["code"] == "NOT_FOUND"
