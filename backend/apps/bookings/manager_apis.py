from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsManagerRole
from apps.bookings.models import Category, Resource
from apps.bookings.selectors import resource_get, resource_list
from apps.bookings.services import resource_create, resource_delete, resource_update
from apps.common.apis import parse_object_id
from apps.common.pagination import MAX_DB_ID, PaginationInputSerializer, paginated_response_data


class ManagerResourceApi(APIView):
    """Класс, задающий права доступа и формат ответа для ресурсов менеджера"""

    permission_classes = [IsManagerRole]

    class OutputSerializer(serializers.ModelSerializer):
        """Класс, представляющий собственный ресурс менеджера"""

        class Meta:
            """Класс, задающий поля ресурса в ответе"""

            model = Resource
            fields = (
                "id",
                "kind",
                "name",
                "category",
                "price",
                "capacity",
                "manager",
                "is_active",
                "status",
                "moderation_status",
                "rejection_reason",
                "created_at",
                "updated_at",
            )
            read_only_fields = fields


class ManagerResourceListApi(ManagerResourceApi):
    """Класс, возвращающий список собственных ресурсов текущего менеджера"""

    InputSerializer = PaginationInputSerializer

    def get(self, request: Request) -> Response:
        """Метод, возвращающий страницу ресурсов текущего менеджера"""

        serializer = self.InputSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        return Response(
            paginated_response_data(
                queryset=resource_list(provider=request.user.pk),
                serializer_class=self.OutputSerializer,
                **serializer.validated_data,
            )
        )


class ManagerResourceDetailApi(ManagerResourceApi):
    """Класс, возвращающий сведения о собственном ресурсе менеджера"""

    def get(self, request: Request, resource_id: str) -> Response:
        """Метод, возвращающий карточку ресурса текущего менеджера"""

        resource = resource_get(resource_id=parse_object_id(resource_id), provider=request.user.pk)
        if resource is None:
            raise NotFound()
        return Response(self.OutputSerializer(resource).data)


class ManagerResourceCreateApi(ManagerResourceApi):
    """Класс, создающий ресурс текущего менеджера"""

    class InputSerializer(serializers.ModelSerializer):
        """Класс, проверяющий редактируемые поля ресурса"""

        category = serializers.PrimaryKeyRelatedField(
            queryset=Category.objects.all(),
            pk_field=serializers.IntegerField(min_value=1, max_value=MAX_DB_ID),
        )

        class Meta:
            """Класс, задающий обязательные поля и ограничения при создании ресурса"""

            model = Resource
            fields = ("kind", "name", "category", "price", "capacity")
            extra_kwargs = {
                "capacity": {"min_value": 1},
                "price": {"required": True, "allow_null": False},
            }

        def validate_name(self, value: str) -> str:
            """Метод, проверяющий, что название передано строкой"""

            if not isinstance(self.initial_data["name"], str):
                raise serializers.ValidationError("Expected a string.")
            return value

    def post(self, request: Request) -> Response:
        """Метод, сохраняющий ресурс с текущим менеджером в качестве владельца"""

        serializer = self.InputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        resource = resource_create(manager=request.user, **serializer.validated_data)
        return Response(self.OutputSerializer(resource).data, status=status.HTTP_201_CREATED)


class ManagerResourceUpdateApi(ManagerResourceApi):
    """Класс, обновляющий собственный ресурс менеджера"""

    InputSerializer = ManagerResourceCreateApi.InputSerializer

    def patch(self, request: Request, resource_id: str) -> Response:
        """Метод, сохраняющий переданные поля ресурса текущего менеджера"""

        resource_pk = parse_object_id(resource_id)
        serializer = self.InputSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        resource = resource_update(
            manager=request.user, resource_id=resource_pk, **serializer.validated_data
        )
        return Response(self.OutputSerializer(resource).data)


class ManagerResourceDeleteApi(ManagerResourceApi):
    """Класс, снимающий собственный ресурс менеджера с бронирования"""

    def delete(self, request: Request, resource_id: str) -> Response:
        """Метод, деактивирующий ресурс текущего менеджера"""

        resource_delete(manager=request.user, resource_id=parse_object_id(resource_id))
        return Response(status=status.HTTP_204_NO_CONTENT)
