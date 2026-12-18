from django.utils import timezone
from rest_framework import serializers

from apps.bookings.models import Booking, BookingStatus, Resource
from apps.common.pagination import MAX_DB_ID


class BookingCreateSerializer(serializers.Serializer):
    """Класс, проверяющий ресурс, период и число гостей создаваемой брони"""

    resource = serializers.PrimaryKeyRelatedField(
        queryset=Resource.objects.all(),
        pk_field=serializers.IntegerField(min_value=1, max_value=MAX_DB_ID),
    )
    start_at = serializers.DateTimeField()
    end_at = serializers.DateTimeField()
    guests = serializers.IntegerField(min_value=1)

    def validate(self, attrs: dict) -> dict:
        """Метод, проверяющий, что бронь заканчивается позже, чем начинается"""

        if attrs["end_at"] <= attrs["start_at"]:
            raise serializers.ValidationError({"end_at": ["End time must be after start time."]})
        return attrs


class BookingReadSerializer(serializers.ModelSerializer):
    """Класс, представляющий бронь клиента с учётом фактического завершения"""

    resource_name = serializers.CharField(source="resource.name", read_only=True)
    resource_kind = serializers.CharField(source="resource.kind", read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        """Класс, задающий поля брони в ответе"""

        model = Booking
        fields = (
            "id",
            "resource",
            "resource_name",
            "resource_kind",
            "start_at",
            "end_at",
            "guests",
            "status",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_status(self, obj: Booking) -> str:
        """Метод, вычисляющий фактический статус брони по времени её окончания

        Сохранённый в базе статус при этом не меняется
        """

        if obj.status == BookingStatus.CONFIRMED and obj.end_at <= timezone.now():
            return BookingStatus.COMPLETED
        return obj.status
