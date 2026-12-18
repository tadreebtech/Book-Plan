from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import Booking, BookingStatus

pytestmark = pytest.mark.django_db
URL = "/api/v1/provider/bookings/"


@pytest.fixture
def booking(resource, times, client_user):
    return Booking.objects.create(
        resource=resource, user=client_user, start_at=times[0], end_at=times[1], guests=2
    )


@pytest.fixture
def manager_client(resource_manager):
    client = APIClient()
    client.force_authenticate(resource_manager)
    return client


def test_filters_before_pagination(manager_client, booking, listing_factory):
    other = listing_factory()
    Booking.objects.create(
        user=booking.user,
        resource=other,
        start_at=booking.start_at,
        end_at=booking.end_at,
        guests=1,
    )
    day = timezone.localdate(booking.start_at)
    params = {
        "resource_id": booking.resource_id,
        "status": "CONFIRMED",
        "date_from": day,
        "date_to": day,
        "page_size": 1,
    }
    data = manager_client.get(URL, params).json()
    assert data["count"] == 1
    assert data["results"][0]["id"] == booking.pk
    assert data["results"][0]["client"]["email"] == booking.user.email
    for changes in (
        {"status": "CANCELLED"},
        {"date_to": day - timedelta(days=1), "date_from": day - timedelta(days=1)},
    ):
        assert manager_client.get(URL, params | changes).json()["count"] == 0
    assert manager_client.get(URL, {"resource_id": 0}).status_code == 400


def test_cancel_updates_client_calendar_and_provider(manager_client, booking):
    url = f"{URL}{booking.pk}/cancel/"
    response = manager_client.post(url)
    assert response.status_code == 200
    assert response.json()["status"] == BookingStatus.CANCELLED
    booking.refresh_from_db()
    assert booking.status == BookingStatus.CANCELLED
    assert manager_client.get(URL, {"status": "CONFIRMED"}).json()["count"] == 0
    assert manager_client.get(URL, {"status": "CANCELLED"}).json()["count"] == 1
    params = {"start": booking.start_at.isoformat(), "end": booking.end_at.isoformat()}
    assert (
        manager_client.get("/api/v1/manager/calendar/", params).json()[0]["status"] == "cancelled"
    )
    client = APIClient()
    client.force_authenticate(booking.user)
    assert client.get(f"/api/v1/bookings/{booking.pk}/").json()["status"] == "CANCELLED"
    repeated = manager_client.post(url)
    assert repeated.status_code == 409
    assert repeated.json()["code"] == "ALREADY_CANCELLED"


@pytest.mark.parametrize("role", [None, Role.CLIENT, Role.ADMIN, Role.MANAGER])
def test_cancel_forbidden_without_active_manager(booking, resource_manager, role):
    client = APIClient()
    if role:
        resource_manager.role = role
        resource_manager.is_active = role != Role.MANAGER
        client.force_authenticate(resource_manager)
    assert client.post(f"{URL}{booking.pk}/cancel/").status_code == 403
    booking.refresh_from_db()
    assert booking.status == BookingStatus.CONFIRMED


@pytest.mark.parametrize("unassigned", [True, False])
def test_previous_manager_loses_access(booking, manager_client, unassigned):
    booking.resource.manager = (
        None if unassigned else User.objects.create_user(username="other", role=Role.MANAGER)
    )
    booking.resource.save()
    assert manager_client.get(URL, {"resource_id": booking.resource_id}).json()["results"] == []
    assert manager_client.post(f"{URL}{booking.pk}/cancel/").status_code == 403
    booking.refresh_from_db()
    assert booking.status == BookingStatus.CONFIRMED


@pytest.mark.parametrize("expired", [True, False])
def test_finished_booking_cannot_be_cancelled(manager_client, booking, expired):
    if expired:
        booking.end_at = timezone.now()
        booking.start_at = booking.end_at - timedelta(hours=1)
    else:
        booking.status = BookingStatus.COMPLETED
    booking.save()
    result = manager_client.post(f"{URL}{booking.pk}/cancel/")
    assert result.status_code == 409
    assert result.json()["code"] == "BOOKING_COMPLETED"
    booking.refresh_from_db()
    assert booking.status != BookingStatus.CANCELLED


def test_cancel_invalid_missing_and_get(manager_client, booking):
    assert manager_client.post(f"{URL}abc/cancel/").status_code == 400
    assert manager_client.post(f"{URL}{booking.pk + 1}/cancel/").status_code == 404
    assert manager_client.get(f"{URL}{booking.pk}/cancel/").status_code == 405
