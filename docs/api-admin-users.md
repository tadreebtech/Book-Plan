# Пользователи для администратора

Для управления пользователями нужна активная учётная запись с ролью `ADMIN`.

## Первый администратор

Команда `createsuperuser` даёт доступ к Django admin, но оставляет роль `CLIENT`.
Чтобы сразу получить и права суперпользователя, и роль `ADMIN`, после миграций
откройте оболочку Django.

```bash
docker compose exec backend python manage.py shell
```

Выполните в оболочке и введите пароль по запросу.

```python
from getpass import getpass
from apps.accounts.models import Role, User

User.objects.create_superuser(username="admin", password=getpass(), role=Role.ADMIN)
```

Для первой публикации [создайте категорию](api-admin-categories.md).
Зарегистрируйте менеджера и назначьте ему роль `MANAGER` в Django admin
или [через API](#смена-роли). Когда менеджер создаст ресурс,
[одобрите объявление](api-admin-listing-moderation.md).

## Список

`GET /api/v1/admin/users/`

- `search` — часть логина, имени, фамилии или адреса почты, до 150 символов
- `role` — `CLIENT`, `MANAGER` или `ADMIN`. Значение `PROVIDER` равнозначно `MANAGER`
- `is_active` — `true` или `false`
- `ordering` — `-created_at` (по умолчанию), `created_at`, `email`, `-email`
- `page`, `page_size` — [пагинация](README.md#пагинация)

```json
{
  "count": 1,
  "page": 1,
  "page_size": 20,
  "results": [
    {
      "id": 5,
      "email": "anna@example.com",
      "name": "Анна Петрова",
      "role": "MANAGER",
      "is_active": true,
      "created_at": "2026-11-01T12:00:00+03:00"
    }
  ]
}
```

В `name` попадает полное имя, а при его отсутствии логин.

## Карточка

`GET /api/v1/admin/users/{id}/`

К полям списка добавляются `updated_at` и `last_login` (`null`, пока пользователь не входил).
Пароль не возвращается.

## Блокировка

- `POST /api/v1/admin/users/{id}/block/` — отключить учётную запись
- `POST /api/v1/admin/users/{id}/unblock/` — включить снова

```bash
curl -u admin:password -X POST http://localhost:8000/api/v1/admin/users/5/block/
```

В ответе `200` сервер вернёт текущее состояние аккаунта.

```json
{"id": 5, "is_active": false}
```

- Нельзя заблокировать себя или другого администратора.
- Изменение и запись в `AuditLog` сохраняются вместе. Повторный запрос журнал не меняет.
- До разблокировки вход и запросы к защищённым методам вернут `403 UNAUTHORIZED`.

## Смена роли

`PATCH /api/v1/admin/users/{id}/role/`

```json
{"role": "MANAGER"}
```

Допустимы `CLIENT`, `MANAGER`, `ADMIN` и синоним `PROVIDER` для `MANAGER`.
Регистр не важен. Пример ответа `200` — `{"id": 5, "role": "MANAGER"}`.

- При смене роли в `AuditLog` записываются `CHANGE_ROLE`, `old_value` и `new_value`.
- Повторное назначение той же роли возвращает `200` без записи в журнал.
- Можно сменить роль другого администратора. Снять роль `ADMIN` с себя нельзя.

## Ошибки

- `403 ACCESS_DENIED` — блокировка себя или другого администратора
- `403 SELF_ADMIN_DEMOTION_FORBIDDEN` — снятие роли `ADMIN` с себя
