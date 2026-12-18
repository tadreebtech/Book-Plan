# Модерация объявлений

Доступно только `ADMIN`. Возьмите `id` из [списка объявлений](api-admin-listings.md).

- `POST /api/v1/admin/listings/{id}/approve/` — одобрить (`APPROVED`)
- `POST /api/v1/admin/listings/{id}/reject/` — отклонить с указанием причины (`REJECTED`)
- `POST /api/v1/admin/listings/{id}/hide/` — скрыть (`HIDDEN`)

## Отклонение

```bash
curl -u admin:password -X POST http://localhost:8000/api/v1/admin/listings/5/reject/ \
  -H "Content-Type: application/json" \
  -d '{"rejection_reason": "Неверный адрес"}'
```

Укажите причину длиной от 1 до 1000 символов без учёта пробелов по краям.
Для одобрения и скрытия тело запроса не требуется.

## Ответ

Все три метода возвращают `200` и объект одного формата.

```json
{
  "id": 5,
  "moderation_status": "REJECTED",
  "rejection_reason": "Неверный адрес",
  "moderated_at": "2026-12-01T10:00:00+03:00",
  "moderated_by": 1
}
```

После одобрения и скрытия `rejection_reason` содержит пустую строку.

## Правила

- Статус можно сменить на любой другой.
- В одной транзакции с решением в `ResourceModerationLog` сохраняются объявление,
  администратор, оба статуса, причина и время.
- Для отсутствующего объявления `reject` возвращает `404` до проверки причины.

## Ошибки

- `400 VALIDATION_ERROR` — неверный `id` или причина отклонения
- `409 MODERATION_STATUS_UNCHANGED` — статус уже установлен, повторной записи в журнале нет
