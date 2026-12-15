from datetime import timedelta

import pytest
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import override_settings
from django.utils import timezone

from apps.bookings.selectors import bookable_resource_list


@pytest.mark.django_db(transaction=True)
def test_manager_migration_preserves_existing_resources_and_bookings() -> None:
    """Функция, проверяющая миграцию и откат со старыми ресурсами, владельцами и бронями"""

    before = [("bookings", "0010_resource_availability")]
    after = [("bookings", "0011_resource_manager")]
    executor = MigrationExecutor(connection)
    try:
        old_apps = executor.migrate(before).apps
        user_model = old_apps.get_model("accounts", "User")
        resource_model = old_apps.get_model("bookings", "Resource")
        booking_model = old_apps.get_model("bookings", "Booking")
        manager = user_model.objects.create(username="existing-manager", role="MANAGER")
        client = user_model.objects.create(username="existing-client", role="CLIENT")
        fields = {"kind": "HOTEL_ROOM", "capacity": 2, "moderation_status": "APPROVED"}
        owned = resource_model.objects.create(name="Managed room", manager=manager, **fields)
        legacy = resource_model.objects.create(name="Unassigned room", **fields)
        inactive_manager = user_model.objects.create(
            username="inactive-manager", role="MANAGER", is_active=False
        )
        resource_model.objects.create(name="Blocked owner", manager=inactive_manager, **fields)
        resource_model.objects.create(name="Former manager", manager=client, **fields)
        start = timezone.now() + timedelta(days=1)
        booking_model.objects.create(
            resource=legacy, user=client, start_at=start, end_at=start + timedelta(days=1), guests=1
        )
        original_resources = list(resource_model.objects.order_by("pk").values())
        original_bookings = list(booking_model.objects.order_by("pk").values())

        for target in (after, before, after):
            migrated_apps = MigrationExecutor(connection).migrate(target).apps
            migrated_resources = migrated_apps.get_model("bookings", "Resource")
            migrated_bookings = migrated_apps.get_model("bookings", "Booking")
            assert list(migrated_resources.objects.order_by("pk").values()) == original_resources
            assert list(migrated_bookings.objects.order_by("pk").values()) == original_bookings

        with override_settings(BOOKING_REQUIRE_ACTIVE_MANAGER=False):
            assert set(bookable_resource_list().values_list("pk", flat=True)) == {
                owned.pk,
                legacy.pk,
            }
        with override_settings(BOOKING_REQUIRE_ACTIVE_MANAGER=True):
            assert list(bookable_resource_list().values_list("pk", flat=True)) == [owned.pk]
    finally:
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
