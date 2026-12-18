from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsManagerRole
from apps.accounts.selectors import user_get_display_name
from apps.bookings.availability_apis import OffsetDateTimeField
from apps.bookings.models import BlockedInterval, Booking
from apps.bookings.selectors import manager_calendar_events
from apps.common.pagination import MAX_DB_ID


@method_decorator(never_cache, name="dispatch")
class ManagerCalendarApi(APIView):
    """Брони и ручные блокировки собственных ресурсов за видимый период."""

    permission_classes = [IsManagerRole]

    class InputSerializer(serializers.Serializer):
        start = OffsetDateTimeField()
        end = OffsetDateTimeField()
        resource_id = serializers.IntegerField(min_value=1, max_value=MAX_DB_ID, required=False)

        def validate(self, attrs: dict) -> dict:
            if attrs["start"] >= attrs["end"]:
                raise serializers.ValidationError({"end": "End must be after start."})
            return attrs

    class OutputSerializer(serializers.Serializer):
        id = serializers.IntegerField()
        resource_id = serializers.IntegerField()
        resource_name = serializers.CharField(source="resource.name")
        start = serializers.DateTimeField(source="start_at")
        end = serializers.DateTimeField(source="end_at")

        def to_representation(self, instance: Booking | BlockedInterval) -> dict:
            data = super().to_representation(instance)
            if isinstance(instance, Booking):
                name = user_get_display_name(user=instance.user)
                return {
                    **data,
                    "type": "booking",
                    "title": f"Бронирование — {name}",
                    "status": instance.status.lower(),
                }
            return {
                **data,
                "type": "block",
                "title": instance.reason or "Блокировка",
                "reason": instance.reason,
                "status": "active",
            }

    def get(self, request: Request) -> Response:
        params = self.InputSerializer(data=request.query_params.dict())
        params.is_valid(raise_exception=True)
        events = manager_calendar_events(user=request.user, **params.validated_data)
        return Response(self.OutputSerializer(events, many=True).data)
