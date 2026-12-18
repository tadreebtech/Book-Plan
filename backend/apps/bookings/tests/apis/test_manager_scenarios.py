"""Изоляция ресурсов и проверка доступности в независимых сессиях менеджеров и клиента."""

from datetime import datetime, timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import Booking, BookingStatus, ModerationStatus, ResourceKind

pytestmark = pytest.mark.django_db

RESOURCES = "/api/v1/manager/resources/"
INCOMING = "/api/v1/provider/bookings/"
CALENDAR = "/api/v1/manager/calendar/"


def _session(user: User) -> APIClient:
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(user)
    session = client.get("/api/v1/auth/session/")
    assert session.json()["user"]["id"] == user.pk
    client.credentials(HTTP_X_CSRFTOKEN=session.cookies["csrftoken"].value)
    return client


@pytest.fixture
def manager(resource_manager):
    return _session(resource_manager)


@pytest.fixture
def customer(client_user):
    return _session(client_user)


@pytest.fixture
def day() -> datetime:
    return timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(
        days=2
    )


def _book(customer, resource, day):
    return customer.post(
        "/api/v1/bookings/",
        {
            "resource": resource.pk,
            "guests": 2,
            "start_at": (day + timedelta(hours=10)).isoformat(),
            "end_at": (day + timedelta(hours=11)).isoformat(),
        },
        format="json",
    )


def _block(day):
    return {
        "start_at": day.isoformat(),
        "end_at": (day + timedelta(days=1)).isoformat(),
        "reason": "Ремонт",
    }


def _schedule(*days):
    return {
        "rules": [
            {"weekday": day.weekday(), "start_time": "09:00", "end_time": "18:00"} for day in days
        ]
    }


def test_restaurant_manager_cannot_manage_hotel(manager, customer, listing_factory, day):
    table = listing_factory(kind=ResourceKind.RESTAURANT_TABLE, name="Столик у окна")
    owner = User.objects.create_user(username="hotel", role=Role.MANAGER)
    hotel = _session(owner)
    room = listing_factory(
        manager=owner,
        kind=ResourceKind.HOTEL_ROOM,
        name="Номер 101",
        moderation_status=ModerationStatus.APPROVED,
    )
    url = f"{RESOURCES}{room.pk}/"
    schedule = f"{url}schedule/"
    blocks = f"{url}blocks/"
    assert hotel.put(schedule, _schedule(day), format="json").status_code == 200
    booked = _book(customer, room, day)
    assert booked.status_code == 201, booked.data
    booking = f"{INCOMING}{booked.data['id']}/"
    blocked = hotel.post(blocks, _block(day + timedelta(days=1)), format="json")
    assert blocked.status_code == 201, blocked.data

    assert [r["id"] for r in manager.get(RESOURCES).json()["results"]] == [table.pk]
    assert manager.get(f"{RESOURCES}{table.pk}/").status_code == 200
    assert manager.get(url).status_code == 404
    assert manager.patch(url, {"name": "Столик"}, format="json").status_code == 404
    assert manager.delete(url).status_code == 404
    assert manager.get(schedule).status_code == 403
    assert manager.put(schedule, _schedule(), format="json").status_code == 403
    assert manager.post(blocks, _block(day + timedelta(days=2)), format="json").status_code == 403
    assert manager.delete(f"{blocks}{blocked.data['id']}/").status_code == 403

    period = {"start": day.isoformat(), "end": (day + timedelta(days=2)).isoformat()}
    for filters in ({}, {"resource_id": room.pk}):
        assert manager.get(CALENDAR, period | filters).json() == []
        assert manager.get(INCOMING, filters).json()["results"] == []
    assert manager.get(booking).status_code == 403
    assert manager.post(f"{booking}cancel/").status_code == 403

    assert hotel.get(url).json()["name"] == room.name
    assert hotel.get(schedule).json()["rules"][0]["weekday"] == day.weekday()
    assert hotel.get(booking).json()["status"] == BookingStatus.CONFIRMED
    assert [(e["type"], e["id"]) for e in hotel.get(CALENDAR, period).json()] == [
        ("booking", booked.data["id"]),
        ("block", blocked.data["id"]),
    ]


def _assert_unavailable(customer, resource, day):
    response = _book(customer, resource, day)
    assert response.status_code == 400, response.data
    assert response.data["code"] == "RESOURCE_UNAVAILABLE"
    assert not Booking.objects.filter(resource=resource).exists()


def test_closed_weekday_prevents_booking_until_reopened(manager, customer, resource, day):
    url = f"{RESOURCES}{resource.pk}/schedule/"
    tomorrow = day + timedelta(days=1)
    working_days = _schedule(day, tomorrow)
    assert manager.put(url, working_days, format="json").status_code == 200

    # Пустое расписание означает круглосуточную доступность. Закрываем только один день.
    assert manager.put(url, _schedule(tomorrow), format="json").status_code == 200
    _assert_unavailable(customer, resource, day)
    _assert_unavailable(customer, resource, day + timedelta(weeks=1))
    assert _book(customer, resource, tomorrow).status_code == 201

    assert manager.put(url, working_days, format="json").status_code == 200
    assert _book(customer, resource, day).status_code == 201


def test_one_day_block_only_closes_selected_date(manager, customer, resource, day):
    url = f"{RESOURCES}{resource.pk}/blocks/"
    blocked = manager.post(url, _block(day), format="json")
    assert blocked.status_code == 201, blocked.data
    _assert_unavailable(customer, resource, day)
    assert _book(customer, resource, day + timedelta(weeks=1)).status_code == 201

    assert manager.delete(f"{url}{blocked.data['id']}/").status_code == 204
    assert _book(customer, resource, day).status_code == 201
