# Категории для администратора

Доступно только `ADMIN`.

- `GET /api/v1/admin/categories/` — список
- `POST /api/v1/admin/categories/` — создание (`201`)
- `GET /api/v1/admin/categories/{id}/` — карточка
- `PATCH /api/v1/admin/categories/{id}/` — изменение переданных полей
- `DELETE /api/v1/admin/categories/{id}/` — удаление (`204`)

## Объект категории

```json
{"id": 1, "name": "Помещения", "slug": "rooms", "description": "", "is_active": true}
```

- `id` — только чтение
- `name` — обязательное название до 255 символов
- `slug` — обязательный уникальный код до 255 символов из латинских букв, цифр, `_` и `-`
- `description` — по умолчанию пустая строка
- `is_active` — по умолчанию `true`

`slug` хранится в нижнем регистре, поэтому `Rooms` и `rooms` считаются одним значением.

## Список

- `search` — часть названия, `slug` или описания без учёта регистра
- `page`, `page_size` — [пагинация](README.md#пагинация)

Категории отсортированы по названию, неактивные включены.

## Создание

```json
{"name": "Помещения", "slug": "Rooms"}
```

Если код уже занят, сервер вернёт `400 VALIDATION_ERROR`.

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Invalid request data.",
  "details": {"slug": ["A category with this slug already exists."]}
}
```

## Удаление

Перед удалением архивируйте все объявления категории, включая неактивные.
При наличии неархивных объявлений сервер вернёт `409 CATEGORY_IN_USE` с их количеством.
Отключение категории сохраняет связи. После удаления у архивных объявлений `category_id=null`.

## Ошибки

- `400 VALIDATION_ERROR` — неверные поля или повторный `slug`
- `409 CATEGORY_IN_USE` — остались неархивные объявления
