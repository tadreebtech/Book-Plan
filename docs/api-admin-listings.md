# Объявления для администратора

Список всех объявлений доступен только `ADMIN`.

## Список

`GET /api/v1/admin/listings/`

Фильтры необязательны. Их можно сочетать.

- `status` — `ACTIVE` или `ARCHIVED`, по умолчанию оба статуса
- `moderation_status` — `PENDING`, `APPROVED`, `REJECTED` или `HIDDEN`
- `category` — `UNIVERSITY_ROOM`, `RESTAURANT_TABLE` или `HOTEL_ROOM`
- `provider` — `id` менеджера
- `search` — часть названия без учёта регистра
- `page`, `page_size` — [пагинация](README.md#пагинация)

Новые объявления идут первыми.

```json
{
  "count": 1,
  "page": 1,
  "page_size": 20,
  "results": [
    {
      "id": 5,
      "title": "Номер 12",
      "category": "HOTEL_ROOM",
      "provider": 7,
      "status": "ACTIVE",
      "moderation_status": "PENDING",
      "created_at": "2026-11-20T09:15:00+03:00"
    }
  ]
}
```

`provider=null` означает, что менеджер не назначен. Поле `category` содержит вид ресурса.
Для публикации проверьте [статус модерации](api-admin-listing-moderation.md)
и [активность ресурса](api-listing-activation.md).
