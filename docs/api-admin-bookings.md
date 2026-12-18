# Брони платформы для администратора

Только чтение для `ADMIN`. Запросы `POST`, `PUT`, `PATCH` и `DELETE` вернут `405`.

## Список

`GET /api/v1/admin/bookings/`

- `status` — `CONFIRMED`, `CANCELLED` или `COMPLETED`
- `date_from` — первый день периода (`YYYY-MM-DD`)
- `date_to` — последний день периода (`YYYY-MM-DD`)
- `category` — `UNIVERSITY_ROOM`, `RESTAURANT_TABLE` или `HOTEL_ROOM`
- `provider` — `id` менеджера ресурса
- `client` — `id` клиента
- `ordering` — `-created_at` (по умолчанию), `created_at`, `start_at`, `-start_at`
- `page`, `page_size` — [пагинация](README.md#пагинация)

Даты включаются целиком по московскому времени. Можно задать одну или обе границы.
При `date_from > date_to` сервер вернёт `400 VALIDATION_ERROR`.
Достаточно частичного пересечения брони с периодом.

```json
{
  "count": 1,
  "page": 1,
  "page_size": 20,
  "results": [
    {
      "id": 12,
      "client": {"id": 8, "email": "client@example.com", "name": "Анна Петрова"},
      "resource": {"id": 1, "name": "Аудитория 101", "kind": "UNIVERSITY_ROOM"},
      "period": {
        "start_at": "2026-12-01T10:00:00+03:00",
        "end_at": "2026-12-01T12:00:00+03:00"
      },
      "status": "CONFIRMED",
      "created_at": "2026-11-20T09:15:00+03:00"
    }
  ]
}
```

Сервер возвращает сохранённый `status`. Пересчёт по времени окончания действует
только в [клиентском API](api-bookings.md#объект-брони).

## Карточка

`GET /api/v1/admin/bookings/{id}/`

Карточка дополняет запись из списка.

- `resource` — `capacity` и `is_active`
- `provider` — `id`, `email`, `name` менеджера или `null`
- `guests` — число гостей
- `updated_at` — время последнего изменения
