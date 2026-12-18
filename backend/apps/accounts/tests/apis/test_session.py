import pytest
from rest_framework.test import APIClient

from apps.accounts.models import Role, User

SESSION_URL = "/api/v1/auth/session/"


def test_guest_gets_csrf_cookie_without_session():
    client = APIClient(enforce_csrf_checks=True)
    response = client.get(SESSION_URL)

    assert response.status_code == 200
    assert response.json() == {"user": None}
    assert response.cookies["csrftoken"].value
    assert "sessionid" not in response.cookies
    assert "no-store" in response["Cache-Control"]
    assert client.get("/api/v1/manager/resources/").status_code == 403


@pytest.mark.django_db
@pytest.mark.parametrize("role", Role.values)
def test_session_returns_only_current_user_and_reflects_block(role):
    user = User.objects.create_user(username="tester", role=role)
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(user)

    response = client.get(SESSION_URL)

    assert response.json() == {"user": {"id": user.pk, "username": "tester", "role": role}}
    assert "no-store" in response["Cache-Control"]
    assert response.cookies["csrftoken"].value
    user.is_active = False
    user.save(update_fields=["is_active"])
    assert client.get(SESSION_URL).json() == {"user": None}


@pytest.mark.django_db
def test_session_cookie_allows_csrf_protected_manager_requests():
    user = User.objects.create_user(username="manager", role=Role.MANAGER)
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(user)
    token = client.get(SESSION_URL).cookies["csrftoken"].value

    url = "/api/v1/manager/resources/"
    assert client.post(url, {}, format="json").status_code == 403
    response = client.post(url, {}, format="json", HTTP_X_CSRFTOKEN=token)
    assert response.status_code == 400
    assert response.json()["code"] == "VALIDATION_ERROR"
