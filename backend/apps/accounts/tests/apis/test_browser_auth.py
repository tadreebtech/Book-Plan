import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User

pytestmark = pytest.mark.django_db
AUTH = "/api/v1/auth/"
SIGNUP = {
    "username": "alice",
    "email": "alice@example.org",
    "first_name": "Анна",
    "last_name": "Петрова",
    "password": "berry-tree-winter-9821",
    "password_confirm": "berry-tree-winter-9821",
}


def post(browser, action, data):
    return browser.post(
        f"{AUTH}{action}/",
        data,
        format="json",
        HTTP_X_CSRFTOKEN=browser.cookies["csrftoken"].value,
    )


@pytest.fixture
def browser():
    client = APIClient(enforce_csrf_checks=True)
    client.get(AUTH + "session/")
    return client


@pytest.mark.parametrize("action", ["login", "register", "logout"])
def test_auth_requires_csrf_even_without_session(browser, action):
    response = browser.post(AUTH + action + "/", SIGNUP, format="json")
    assert response.status_code == 403
    assert response.json()["code"] == "ACCESS_DENIED"
    assert not User.objects.exists()


def test_registration_only_grants_client_role_and_rotates_csrf(browser):
    previous = browser.cookies["csrftoken"].value
    result = post(browser, "register", SIGNUP | {"role": "ADMIN", "is_staff": True})
    assert result.status_code == 201
    user = User.objects.get(username="alice")
    assert not user.is_staff and not user.is_superuser
    assert user.first_name == "Анна" and user.check_password(SIGNUP["password"])
    assert result.json() == {"user": {"id": user.pk, "username": "alice", "role": Role.CLIENT}}
    assert "no-store" in result["Cache-Control"]
    assert browser.get(AUTH + "session/").json() == result.json()
    assert browser.get("/api/v1/manager/resources/").status_code == 403
    assert browser.cookies["csrftoken"].value != previous
    assert browser.post(AUTH + "logout/", HTTP_X_CSRFTOKEN=previous).status_code == 403
    assert post(browser, "logout", {}).status_code == 204
    assert browser.get(AUTH + "session/").json() == {"user": None}
    assert browser.get("/api/v1/bookings/").status_code == 403


@pytest.mark.parametrize(
    "changes",
    [
        {"password": "123", "password_confirm": "123"},
        {"password_confirm": "different"},
        {"username": "a b"},
        {"email": "invalid"},
    ],
)
def test_invalid_signup_does_not_create_session(browser, changes):
    response = post(browser, "register", SIGNUP | changes)
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"
    assert not User.objects.exists()
    assert browser.get(AUTH + "session/").json()["user"] is None


def test_duplicate_registration_and_invalid_login(browser):
    user = User.objects.create_user(username="alice", password=SIGNUP["password"])
    duplicate = post(browser, "register", SIGNUP)
    assert duplicate.status_code == 400
    assert "username" in duplicate.json()["details"]
    wrong = post(browser, "login", SIGNUP | {"password": "wrong"})
    user.is_active = False
    user.save()
    blocked = post(browser, "login", SIGNUP)
    assert wrong.status_code == blocked.status_code == 403
    assert wrong.json() == blocked.json()
    assert browser.get(AUTH + "session/").json()["user"] is None


@pytest.mark.parametrize("role", Role.values)
def test_login_uses_server_role_and_password_whitespace(browser, role):
    user = User.objects.create_user(username="alice", password="  winter sun! ", role=role)
    response = post(browser, "login", {"username": "alice", "password": "  winter sun! "})
    assert response.status_code == 200
    assert response.json()["user"] == {"id": user.pk, "username": "alice", "role": role}
    assert browser.get("/api/v1/manager/resources/").status_code == (
        200 if role == Role.MANAGER else 403
    )
