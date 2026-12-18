"""Проверка TypeScript-клиентов через Vite и временный сервер Django."""

import os
import subprocess

from django.conf import settings

from apps.accounts.models import Role, User


def test_frontend_booking_flow(live_server):
    User.objects.create_superuser(
        username="admin", password="sample-string-for-qa", role=Role.ADMIN
    )
    subprocess.run(
        ["node", "tests/booking-flow.mjs"],
        cwd=settings.BASE_DIR.parent / "frontend",
        env={**os.environ, "VITE_API_PROXY_TARGET": live_server.url},
        check=True,
        timeout=60,
    )
