from datetime import UTC, datetime, timedelta

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.bookings.models import BlockedInterval, Booking, BookingStatus

pytestmark = pytest.mark.django_db

URL = "/api/v1/manager/calendar/"
START = datetime(2030, 3, 10, 10, tzinfo=UTC)
HOUR = timedelta(hours=1)
PERIOD = {"start": START.isoformat(), "end": (START + 4 * HOUR).isoformat()}


@pytest.fixture
def manager_client(resource_manager):
    client = APIClient()
    client.force_authenticate(resource_manager)
    return client


@pytest.fixture
def calendar(listing_factory, client_user):
    """Два своих ресурса и один чужой с одинаковыми периодами занятости."""
    other = User.objects.create_user(username="other", role=Role.MANAGER)
    rooms = [listing_factory(name="A"), listing_factory(name="B"), listing_factory(manager=other)]
    for room in rooms:
        Booking.objects.create(
            resource=room, user=client_user, guests=2, start_at=START, end_at=START + HOUR
        )
        BlockedInterval.objects.create(
            resource=room, reason="Ремонт", start_at=START + HOUR, end_at=START + 2 * HOUR
        )
    return rooms


def test_all_owned_events_in_two_queries(manager_client, calendar, django_assert_num_queries):
    first, second, _ = calendar
    with django_assert_num_queries(2):
        response = manager_client.get(URL, PERIOD)

    assert response.status_code == 200
    events = response.json()
    assert [(e["type"], e["resource_id"]) for e in events] == [
        ("booking", first.pk),
        ("booking", second.pk),
        ("block", first.pk),
        ("block", second.pk),
    ]
    assert events[0] == {
        "id": first.bookings.get().pk,
        "type": "booking",
        "title": "Бронирование — Анна Петрова",
        "status": "confirmed",
        "resource_id": first.pk,
        "resource_name": "A",
        "start": "2030-03-10T13:00:00+03:00",
        "end": "2030-03-10T14:00:00+03:00",
    }
    assert events[2] == {
        "id": first.blocked_intervals.get().pk,
        "type": "block",
        "title": "Ремонт",
        "reason": "Ремонт",
        "status": "active",
        "resource_id": first.pk,
        "resource_name": "A",
        "start": "2030-03-10T14:00:00+03:00",
        "end": "2030-03-10T15:00:00+03:00",
    }


def test_resource_filter_and_ownership(manager_client, calendar):
    first, second, foreign = calendar
    query = PERIOD | {"resource_id": second.pk}
    events = manager_client.get(URL, query).json()
    assert [event["resource_id"] for event in events] == [second.pk, second.pk]
    for pk in (foreign.pk, foreign.pk + 100):
        response = manager_client.get(URL, PERIOD | {"resource_id": pk})
        assert response.status_code == 200
        assert response.json() == []
    second.manager = foreign.manager
    second.save()
    assert manager_client.get(URL, query).json() == []


@pytest.mark.parametrize(
    ("start", "end", "included"),
    [
        (-3, -1, False),
        (-1, 0, False),
        (-1, 1, True),
        (-1, 5, True),
        (0, 4, True),
        (1, 3, True),
        (3, 5, True),
        (4, 5, False),
        (5, 6, False),
    ],
)
def test_half_open_period(manager_client, resource, client_user, start, end, included):
    bounds = {"start_at": START + start * HOUR, "end_at": START + end * HOUR}
    Booking.objects.create(resource=resource, user=client_user, guests=1, **bounds)
    BlockedInterval.objects.create(resource=resource, **bounds)
    response = manager_client.get(
        URL, {"start": "2030-03-10T15:00:00+05:00", "end": "2030-03-10T14:00:00Z"}
    )
    assert response.status_code == 200
    if not included:
        assert response.json() == []
        return
    booking, block = response.json()
    assert booking["type"] == "booking"
    assert block["type"] == "block"
    assert block["title"] == "Блокировка"
    for event in (booking, block):
        assert datetime.fromisoformat(event["start"]) == bounds["start_at"]
        assert datetime.fromisoformat(event["end"]) == bounds["end_at"]


@pytest.mark.parametrize("status", BookingStatus.values)
def test_booking_status_and_username(manager_client, resource, resource_manager, status):
    Booking.objects.create(
        resource=resource,
        user=resource_manager,
        guests=1,
        status=status,
        start_at=START,
        end_at=START + HOUR,
    )
    (event,) = manager_client.get(URL, PERIOD).json()
    assert event["status"] == status.lower()
    assert event["title"].endswith(resource_manager.username)


@pytest.mark.parametrize(
    "query",
    [
        {},
        {"end": PERIOD["end"]},
        {"start": PERIOD["start"]},
        PERIOD | {"start": "wrong"},
        PERIOD | {"end": "2030-02-31T00:00:00Z"},
        PERIOD | {"start": "2030-03-10T10:00:00"},
        PERIOD | {"end": PERIOD["start"]},
        {"start": PERIOD["end"], "end": PERIOD["start"]},
        *[PERIOD | {"resource_id": value} for value in ("", "abc", 0, -1, 2**63)],
    ],
)
def test_bad_parameters(manager_client, query):
    response = manager_client.get(URL, query)
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize("role", [None, Role.CLIENT, Role.ADMIN, Role.MANAGER])
def test_only_active_managers_allowed(role):
    client = APIClient()
    if role:
        client.force_authenticate(
            User(username="denied", role=role, is_active=role != Role.MANAGER)
        )
    response = client.get(URL, PERIOD)
    assert response.status_code == 403
    assert response.json()["code"] == ("ACCESS_DENIED" if role else "UNAUTHORIZED")


def test_calendar_block_lifecycle_and_booking_details(manager_client, resource, client_user, times):
    """Карточка, создание и удаление блокировки работают с ID из календаря."""
    start, end = times
    booking = Booking.objects.create(
        resource=resource, user=client_user, start_at=start, end_at=end, guests=2
    )
    query = {"start": start.isoformat(), "end": end.isoformat(), "resource_id": resource.pk}
    blocks = f"/api/v1/manager/resources/{resource.pk}/blocks/"
    payload = {"start_at": query["start"], "end_at": query["end"], "reason": "Ремонт"}
    created = manager_client.post(blocks, payload, format="json")
    assert created.status_code == 201
    booking_event, block_event = manager_client.get(URL, query).json()
    assert block_event["id"] == created.json()["id"]
    details = manager_client.get(f"/api/v1/provider/bookings/{booking_event['id']}/")
    assert details.status_code == 200
    assert details.json()["client"]["email"] == client_user.email
    assert details.json()["id"] == booking.pk
    assert manager_client.delete(f"{blocks}{block_event['id']}/").status_code == 204
    assert manager_client.get(URL, query).json() == [booking_event]
