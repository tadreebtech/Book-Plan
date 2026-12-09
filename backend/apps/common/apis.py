from collections.abc import Callable

from django.http import HttpRequest, HttpResponseBase
from django.views.decorators.csrf import csrf_exempt
from rest_framework import serializers
from rest_framework.views import APIView

from apps.common.pagination import MAX_DB_ID


class ObjectIdSerializer(serializers.Serializer):
    """Класс, проверяющий идентификатор объекта из адреса запроса"""

    id = serializers.IntegerField(min_value=1, max_value=MAX_DB_ID)


def parse_object_id(value: str) -> int:
    """Функция, возвращающая проверенный идентификатор из адреса запроса"""

    serializer = ObjectIdSerializer(data={"id": value})
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data["id"]


def api_methods(*, methods: dict[str, type[APIView]]) -> Callable[..., HttpResponseBase]:
    """Функция, направляющая методы одного адреса в отдельные классы API"""

    if not methods:
        raise ValueError("At least one API method is required.")
    views = {method: api.as_view() for method, api in methods.items()}
    if "GET" in views:
        views["HEAD"] = views["GET"]
    default_view = next(iter(views.values()))
    allowed_methods = ", ".join((*views, "OPTIONS"))

    @csrf_exempt
    def dispatch(request: HttpRequest, *args: object, **kwargs: object) -> HttpResponseBase:
        """Функция, передающая запрос нужному API с его аутентификацией и проверкой прав"""

        view = views.get(request.method, default_view)
        response = view(request, *args, **kwargs)
        response["Allow"] = allowed_methods
        return response

    return dispatch
