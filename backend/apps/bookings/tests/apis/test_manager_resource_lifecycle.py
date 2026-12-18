from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import (
    Booking,
    BookingStatus,
    Category,
    Resource,
    ResourceActivationAction,
    ResourceActivationLog,
    ResourceKind,
)

pytestmark = pytest.mark.django_db

RESOURCES_URL = "/api/v1/manager/resources/"


@pytest.fixture
def manager_client() -> APIClient:
    """Создаёт клиент кабинета менеджера."""
    manager = User.objects.create_user(username="lifecycle_manager", role=Role.MANAGER)
    client = APIClient()
    client.force_authenticate(user=manager)
    return client


@pytest.fixture
def resource_payload() -> dict:
    """Подготавливает данные нового ресурса."""
    category = Category.objects.create(name="Rooms", slug="qa-lifecycle-rooms")
    return {
        "kind": ResourceKind.UNIVERSITY_ROOM,
        "name": "Seminar room",
        "category": category.pk,
        "price": "1200.50",
        "capacity": 10,
    }


@pytest.mark.parametrize("in_progress", [False, True], ids=["future", "in-progress"])
def test_manager_resource_lifecycle_after_booking_conflict(
    manager_client: APIClient,
    resource_payload: dict,
    user: User,
    times: tuple[datetime, datetime],
    in_progress: bool,
) -> None:
    """Проверяет операции с ресурсом до и после снятия блокировки по брони."""
    created = manager_client.post(RESOURCES_URL, resource_payload, format="json")
    assert created.status_code == 201
    resource_id = created.json()["id"]
    url = f"{RESOURCES_URL}{resource_id}/"

    read = manager_client.get(url)
    assert read.status_code == 200
    assert read.json() == created.json()

    update = {"name": "Workshop room", "capacity": 12, "price": "1350.25"}
    updated = manager_client.patch(url, update, format="json")
    assert updated.status_code == 200
    assert {field: updated.json()[field] for field in update} == update
    resource = Resource.objects.get(pk=resource_id)
    assert resource.price == Decimal("1350.25")
    assert resource.manager_id == created.json()["manager"]

    start, end = times
    if in_progress:
        now = timezone.now()
        start, end = now - timedelta(minutes=30), now + timedelta(minutes=30)
    booking = Booking.objects.create(
        resource=resource,
        user=user,
        start_at=start,
        end_at=end,
        guests=1,
        status=BookingStatus.CONFIRMED,
    )
    before = Resource.objects.values().get(pk=resource_id)
    original_booking = Booking.objects.values().get(pk=booking.pk)
    conflict = manager_client.delete(url)
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "RESOURCE_HAS_ACTIVE_BOOKINGS"
    assert Resource.objects.values().get(pk=resource_id) == before
    assert Booking.objects.values().get(pk=booking.pk) == original_booking
    assert not ResourceActivationLog.objects.filter(resource_id=resource_id).exists()

    customer = APIClient()
    customer.force_authenticate(user=user)
    cancelled = customer.post(f"/api/v1/bookings/{booking.pk}/cancel/")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == BookingStatus.CANCELLED
    history = Booking.objects.values().get(pk=booking.pk)
    assert history["status"] == BookingStatus.CANCELLED
    deleted = manager_client.delete(url)
    assert deleted.status_code == 204
    assert deleted.content == b""
    resource.refresh_from_db()
    assert resource.is_active is False
    assert resource.name == update["name"]
    assert Booking.objects.values().get(pk=booking.pk) == history
    log = ResourceActivationLog.objects.get(resource_id=resource_id)
    assert log.action == ResourceActivationAction.DEACTIVATED
    assert log.actor_id == resource.manager_id


def test_validation_rejects_entire_create_and_update(
    manager_client: APIClient, resource_payload: dict
) -> None:
    """Проверяет, что ошибка полей не сохраняет даже корректную часть запроса."""
    invalid_fields = {"price": "-0.01", "capacity": 0}
    invalid_create = manager_client.post(
        RESOURCES_URL, resource_payload | invalid_fields, format="json"
    )
    assert invalid_create.status_code == 400
    assert invalid_create.json()["code"] == "VALIDATION_ERROR"
    assert set(invalid_create.json()["details"]) == set(invalid_fields)
    assert not Resource.objects.exists()

    created = manager_client.post(RESOURCES_URL, resource_payload, format="json")
    assert created.status_code == 201
    resource_id = created.json()["id"]
    before = Resource.objects.values().get(pk=resource_id)
    invalid_update = manager_client.patch(
        f"{RESOURCES_URL}{resource_id}/",
        {"name": "Valid new name"} | invalid_fields,
        format="json",
    )
    assert invalid_update.status_code == 400
    assert invalid_update.json()["code"] == "VALIDATION_ERROR"
    assert set(invalid_update.json()["details"]) == set(invalid_fields)
    assert Resource.objects.values().get(pk=resource_id) == before
