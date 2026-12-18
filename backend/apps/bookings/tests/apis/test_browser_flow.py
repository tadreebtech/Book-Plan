import pytest
from rest_framework.test import APIClient

from apps.bookings.models import BookingStatus


@pytest.mark.django_db
def test_client_and_manager_use_independent_browser_sessions(resource, times, resource_manager):
    """От регистрации и поиска до входящей заявки, отмены и освобождения слота."""
    password = "orchid-snow-9325"
    resource_manager.set_password(password)
    resource_manager.save()

    def browser(action, fields):
        api = APIClient(enforce_csrf_checks=True)
        api.get("/api/v1/auth/session/")
        response = api.post(
            f"/api/v1/auth/{action}/",
            fields,
            format="json",
            HTTP_X_CSRFTOKEN=api.cookies["csrftoken"].value,
        )
        assert response.status_code in (200, 201)
        api.credentials(HTTP_X_CSRFTOKEN=api.cookies["csrftoken"].value)
        return api

    client = browser(
        "register",
        {
            "username": "sasha",
            "email": "sasha@example.org",
            "password": password,
            "password_confirm": password,
        },
    )
    manager = browser("login", {"username": resource_manager.username, "password": password})
    listings = client.get("/api/v1/listings/", {"category": resource.kind, "search": "101"})
    assert listings.data["count"] == 1
    payload = {
        "resource": listings.data["results"][0]["id"],
        "guests": 2,
        "start_at": times[0].isoformat(),
        "end_at": times[1].isoformat(),
    }
    created = client.post("/api/v1/bookings/", payload, format="json")
    assert created.status_code == 201
    pk = created.data["id"]
    assert client.post("/api/v1/bookings/", payload, format="json").status_code == 409
    assert manager.get("/api/v1/bookings/").data == []
    incoming = manager.get("/api/v1/provider/bookings/").data["results"]
    assert incoming[0]["id"] == pk
    assert incoming[0]["client"]["email"] == "sasha@example.org"
    assert manager.post(f"/api/v1/provider/bookings/{pk}/cancel/").status_code == 200
    assert client.get(f"/api/v1/bookings/{pk}/").data["status"] == BookingStatus.CANCELLED
    again = client.post("/api/v1/bookings/", payload, format="json")
    assert again.status_code == 201
    cancelled = client.post(f"/api/v1/bookings/{again.data['id']}/cancel/")
    assert cancelled.data["status"] == BookingStatus.CANCELLED
