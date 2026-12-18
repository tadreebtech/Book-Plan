# Документация API

Базовый путь `/api/v1/`. Тела запросов и ответов в JSON, даты в ISO 8601 с часовым поясом.

## Аутентификация

Защищённые методы принимают HTTP Basic или сессию Django. Без аутентификации
они отвечают `403 UNAUTHORIZED`.

```bash
curl -u client:password http://localhost:8000/api/v1/listings/
```

### Сессия браузера

`GET /api/v1/auth/session/` доступен гостям, учитывает только сессию Django и
устанавливает cookie `csrftoken`. Ответ не кешируется. Для гостя, истёкшей сессии
или заблокированного пользователя возвращается `200` с `{"user":null}`.
Пример ответа для менеджера

```json
{"user": {"id": 7, "username": "manager", "role": "MANAGER"}}
```

На фронтенде `src/services/session.ts` получает пользователя через общий клиент
`src/services/api.ts`. Кабинет открывается только для `MANAGER`. Сервер проверяет
права на каждом защищённом запросе. При ошибке загрузки сессии можно повторить проверку.

Для JSON-тела передавайте `Content-Type: application/json`. При работе с сессией
клиент читает актуальное значение `csrftoken` перед каждым `POST`, `PUT`, `PATCH`
и `DELETE` и отправляет его в заголовке `X-CSRFToken`. Вход, регистрация и выход
проверяют CSRF также для гостя. Сначала выполните `GET /api/v1/auth/session/`.
После входа или регистрации Django меняет CSRF-токен.

| Метод | Поля JSON | Успех |
| --- | --- | --- |
| `POST /api/v1/auth/register/` | `username`, `email`, `password`, `password_confirm`, необязательные `first_name` и `last_name` | `201`, новая сессия клиента |
| `POST /api/v1/auth/login/` | `username`, `password` | `200`, сессия существующего пользователя |
| `POST /api/v1/auth/logout/` | Без тела | `204`, сессия закрыта |

Регистрация и вход возвращают объект `user` того же формата, что и проверка сессии.
Публичная регистрация всегда создаёт `CLIENT`. Логин должен быть свободен, пароли должны
совпадать и проходить проверку Django. Ошибки полей возвращают `400 VALIDATION_ERROR`.
Неверные учётные данные и неактивный аккаунт дают одинаковый ответ `403 UNAUTHORIZED`.
Неверный или пропущенный CSRF-токен возвращает `403 ACCESS_DENIED`.

При переходе на защищённую страницу гостю предлагается войти. Параметр `next` поддерживает
только каталог, личные брони и известные маршруты менеджера с проверкой роли.

## Роли

- `CLIENT`: каталог и свои брони
- `MANAGER`: каталог, свои брони, свои ресурсы и входящие брони
- `ADMIN`: каталог, свои брони, все ресурсы и входящие брони в `/provider/`, все методы `/admin/`

## Ошибки

Любая ошибка приходит в одном формате:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "Invalid request data.",
  "details": {"guests": ["Ensure this value is greater than or equal to 1."]}
}
```

`details` заполняется только у `VALIDATION_ERROR`: ключ это поле запроса, значение это список
сообщений. Коды, общие для всех методов:

- `400 VALIDATION_ERROR`: неверные параметры, тело или `id`
- `403 UNAUTHORIZED`: нет действующей аутентификации
- `403 ACCESS_DENIED`: роль не подходит или учётная запись неактивна
- `404 NOT_FOUND`: объект не найден
- `405 METHOD_NOT_ALLOWED`: метод не поддерживается

## Пагинация

Все списки, кроме `GET /bookings/` и `GET /manager/calendar/`, принимают `page` (с 1, по умолчанию 1) и `page_size`
(1–100, по умолчанию 20) и отвечают так:

```json
{"count": 42, "page": 1, "page_size": 20, "results": []}
```

За последней страницей `results` пуст, `count` остаётся точным.

## Сценарий бронирования

1. `GET /listings/`: выбрать объявление и взять его `id`.
2. `POST /bookings/`: забронировать период. Занятый период даёт `409 BOOKING_CONFLICT`.
3. `GET /bookings/`: найти бронь в своём списке.
4. `POST /bookings/{id}/cancel/`: отменить бронь и освободить период.

## Методы

- [Брони клиента](api-bookings.md): `/bookings/`, `/bookings/{id}/`, `/bookings/{id}/cancel/`
- [Каталог и объявления менеджера](api-listing-catalog.md): `/listings/`, `/provider/listings/`
- [Управление ресурсами менеджера](api-manager-resources.md): `/manager/resources/`, `/manager/resources/{id}/`
- [Ресурс и входящие брони менеджера](api-provider-bookings.md): `/provider/listings/{id}/`, `/provider/bookings/`, `/provider/bookings/{id}/`, `/provider/bookings/{id}/cancel/`
- [Пользователи](api-admin-users.md): `/admin/users/`, `/admin/users/{id}/`, `block/`, `unblock/`, `role/`
- [Брони платформы](api-admin-bookings.md): `/admin/bookings/`, `/admin/bookings/{id}/`
- [Объявления](api-admin-listings.md): `/admin/listings/`
- [Модерация](api-admin-listing-moderation.md): `/admin/listings/{id}/approve/`, `reject/`, `hide/`
- [Категории](api-admin-categories.md): `/admin/categories/`, `/admin/categories/{id}/`
- [Справочники](api-admin-references.md): `/admin/references/`, `/admin/references/{id}/`
- [Календарь менеджера](api-manager-calendar.md) — брони и блокировки за период
- [Доступность](api-availability.md) — расписание и блокировки
- [Активация объявлений](api-listing-activation.md) — включение и отключение ресурса

## Кабинет менеджера

- [Мои ресурсы](ui-manager-resource-list.md)
- [Создание и редактирование](ui-manager-resource-form.md)
- [Часы работы](ui-manager-schedule.md)
- [Блокировки ресурса](ui-manager-blocks.md)
- [Календарь бронирований и блокировок](ui-manager-calendar.md)
- [Входящие бронирования и отмена](ui-manager-bookings.md)
