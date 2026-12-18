from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.forms import UserCreationForm
from django.db import IntegrityError, transaction
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import serializers, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.session import session_data


class BrowserAuthentication(SessionAuthentication):
    """Проверяет CSRF в том числе до появления сессии при входе и регистрации."""

    def authenticate(self, request: Request):
        result = super().authenticate(request)
        if result is None:
            self.enforce_csrf(request)
        return result


@method_decorator(never_cache, name="dispatch")
class BrowserApi(APIView):
    authentication_classes = [BrowserAuthentication]
    permission_classes = [AllowAny]


class LoginApi(BrowserApi):
    class InputSerializer(serializers.Serializer):
        username = serializers.CharField(max_length=150)
        password = serializers.CharField(trim_whitespace=False, write_only=True)

    def post(self, request: Request) -> Response:
        data = self.InputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        user = authenticate(request, **data.validated_data)
        if user is None:
            raise AuthenticationFailed()
        login(request, user)
        return Response(session_data(user))


class RegistrationForm(UserCreationForm):
    """Роль и права доступа не входят в поля публичной регистрации."""

    class Meta(UserCreationForm.Meta):
        model = User
        fields = ("username", "email", "first_name", "last_name")


class RegisterApi(BrowserApi):
    class InputSerializer(serializers.Serializer):
        username = serializers.CharField(max_length=150)
        email = serializers.EmailField(max_length=254)
        first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
        last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
        password = serializers.CharField(trim_whitespace=False, write_only=True)
        password_confirm = serializers.CharField(trim_whitespace=False, write_only=True)

    def post(self, request: Request) -> Response:
        serializer = self.InputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        data["password1"] = data.pop("password")
        data["password2"] = data.pop("password_confirm")
        form = RegistrationForm(data)
        if not form.is_valid():
            fields = {"password1": "password", "password2": "password_confirm"}
            raise ValidationError(
                {fields.get(key, key): list(errors) for key, errors in form.errors.items()}
            )
        try:
            with transaction.atomic():
                user = form.save()
        except IntegrityError:
            if User.objects.filter(username=form.cleaned_data["username"]).exists():
                raise ValidationError({"username": ["This username is already taken."]}) from None
            raise
        login(request, user)
        return Response(session_data(user), status=status.HTTP_201_CREATED)


class LogoutApi(BrowserApi):
    def post(self, request: Request) -> Response:
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)
