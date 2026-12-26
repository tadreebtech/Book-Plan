from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsManagerRole
from apps.bookings.apis import BookingDetailApi, BookingListApi, ProviderListingListApi
from apps.bookings.models import Category, Resource
from apps.bookings.permissions import IsResourceManager
from apps.bookings.selectors import (
    booking_get,
    category_list,
    listing_get,
    provider_booking_list,
    resource_get,
    resource_list,
)
from apps.bookings.services import (
    manager_booking_cancel,
    resource_create,
    resource_delete,
    resource_update,
)
from apps.common.apis import parse_object_id
from apps.common.pagination import MAX_DB_ID, PaginationInputSerializer, paginated_response_data


class ManagerCategoryListApi(APIView):
    """Активные категории для формы ресурса без доступа к управлению справочником."""

    permission_classes = [IsManagerRole]

    class OutputSerializer(serializers.Serializer):
        id = serializers.IntegerField()
        name = serializers.CharField()

    def get(self, request: Request) -> Response:
        page = PaginationInputSerializer(data=request.query_params)
        page.is_valid(raise_exception=True)
        return Response(
            paginated_response_data(
                queryset=category_list().filter(is_active=True).only("id", "name"),
                serializer_class=self.OutputSerializer,
                **page.validated_data,
            )
        )


class ManagerResourceApi(APIView):
    """Класс, задающий права доступа и формат ответа для ресурсов менеджера"""

    permission_classes = [IsManagerRole]

    class OutputSerializer(serializers.ModelSerializer):
        """Класс, представляющий собственный ресурс менеджера"""

        category_name = serializers.CharField(
            source="category.name", read_only=True, allow_null=True
        )

        class Meta:
            """Класс, задающий поля ресурса в ответе"""

            model = Resource
            fields = (
                "id",
                "kind",
                "name",
                "address",
                "description",
                "category",
                "category_name",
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
                queryset=resource_list(provider=request.user.pk).select_related("category"),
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
            queryset=Category.objects.filter(is_active=True),
            pk_field=serializers.IntegerField(min_value=1, max_value=MAX_DB_ID),
        )

        class Meta:
            """Класс, задающий обязательные поля и ограничения при создании ресурса"""

            model = Resource
            fields = (
                "kind",
                "name",
                "address",
                "description",
                "category",
                "price",
                "capacity",
            )
            extra_kwargs = {
                "capacity": {"min_value": 1},
                "price": {"required": True, "allow_null": False},
            }

        def validate_name(self, value: str) -> str:
            """Метод, проверяющий, что название передано строкой"""

            return self._require_string(field="name", value=value)

        def validate_address(self, value: str) -> str:
            """Метод, проверяющий, что адрес передан строкой"""

            return self._require_string(field="address", value=value)

        def validate_description(self, value: str) -> str:
            """Метод, проверяющий, что описание передано строкой"""

            return self._require_string(field="description", value=value)

        def _require_string(self, *, field: str, value: str) -> str:
            """Метод, отклоняющий значения, которые DRF молча привёл бы к строке"""

            if not isinstance(self.initial_data[field], str):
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


class ProviderListingDetailApi(APIView):
    """Класс, возвращающий менеджеру карточку своего ресурса, а администратору любого"""

    permission_classes = [IsResourceManager]

    OutputSerializer = ProviderListingListApi.OutputSerializer

    def get(self, request: Request, resource_id: str) -> Response:
        """Метод, возвращающий ресурс после проверки прав на него"""

        resource = listing_get(resource_id=parse_object_id(resource_id))
        if resource is None:
            raise NotFound()
        self.check_object_permissions(request, resource)
        return Response(self.OutputSerializer(resource).data)


class ProviderBookingListApi(APIView):
    """Класс, возвращающий входящие брони только по ресурсам текущего менеджера"""

    permission_classes = [IsResourceManager]

    class InputSerializer(BookingListApi.InputSerializer):
        """Класс, проверяющий фильтры входящих броней"""

        resource_id = serializers.IntegerField(min_value=1, max_value=MAX_DB_ID, required=False)
        search = serializers.CharField(allow_blank=True, max_length=255, default="")

    OutputSerializer = BookingListApi.OutputSerializer

    def get(self, request: Request) -> Response:
        """Метод, возвращающий страницу броней с ограничением по владельцу на сервере"""

        serializer = self.InputSerializer(data=request.query_params.dict())
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data
        bookings = provider_booking_list(
            user=request.user,
            provider_id=params.get("provider"),
            resource_id=params.get("resource_id"),
            client_id=params.get("client"),
            status=params.get("status"),
            date_from=params.get("date_from"),
            date_to=params.get("date_to"),
            category=params.get("category"),
            ordering=params["ordering"],
            search=params["search"],
        )
        return Response(
            paginated_response_data(
                queryset=bookings,
                serializer_class=self.OutputSerializer,
                page=params["page"],
                page_size=params["page_size"],
            )
        )


class ProviderBookingDetailApi(APIView):
    """Класс, возвращающий карточку входящей брони с проверкой владельца ресурса"""

    permission_classes = [IsResourceManager]

    OutputSerializer = BookingDetailApi.OutputSerializer

    def get(self, request: Request, booking_id: str) -> Response:
        """Метод, возвращающий бронь после явной проверки объектных прав"""

        booking = booking_get(booking_id=parse_object_id(booking_id))
        if booking is None:
            raise NotFound()
        self.check_object_permissions(request, booking)
        return Response(self.OutputSerializer(booking).data)


class ProviderBookingCancelApi(APIView):
    """Отмена входящей брони менеджером назначенного ему ресурса."""

    permission_classes = [IsManagerRole]

    def post(self, request: Request, booking_id: str) -> Response:
        booking = manager_booking_cancel(actor=request.user, booking_id=parse_object_id(booking_id))
        return Response(ProviderBookingDetailApi.OutputSerializer(booking).data)
