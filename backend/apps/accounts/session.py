from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User


def session_data(user: User) -> dict:
    return {"user": {"id": user.pk, "username": user.username, "role": user.role}}


@method_decorator(never_cache, name="dispatch")
@method_decorator(ensure_csrf_cookie, name="dispatch")
class SessionApi(APIView):
    """Текущая сессия браузера и CSRF-cookie для последующих запросов."""

    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        user = request.user
        if not user.is_authenticated:
            return Response({"user": None})
        return Response(session_data(user))
