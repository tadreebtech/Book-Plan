# Book&Plan

[![CI](https://github.com/tadreebtech/Book-Plan/actions/workflows/ci.yml/badge.svg)](https://github.com/tadreebtech/Book-Plan/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-5.2_LTS-092E20?logo=django&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)

Book&Plan — сервис бронирования аудиторий, столиков в ресторанах и номеров в отелях.

## Стек

- Python 3.13, Django 5.2 LTS, Django REST Framework
- Node.js 24, React 19, TypeScript, Vite, Vitest
- PostgreSQL 18, Docker Compose, GitHub Actions

## Быстрый старт

Запустите PostgreSQL и Django через Docker Compose из корня проекта.

```bash
test -f .env || cp .env.example .env
docker compose up -d --build
```

Миграции применяются автоматически. Для гостя [проверка сессии](http://localhost:8000/api/v1/auth/session/)
вернёт `{"user":null}`.

[Запустите интерфейс](#frontend) отдельно. Для пустой базы [создайте администратора](docs/api-admin-users.md#первый-администратор)
и войдите в [Django admin](http://localhost:8000/admin/).

## Разработка

### Backend

Для запуска Django на хосте нужны Python 3.13, [uv](https://docs.astral.sh/uv/)
и [`.env`](#конфигурация) с `POSTGRES_HOST=localhost`. Если порт 8000 занят контейнером,
остановите его командой `docker compose stop backend`.

```bash
docker compose up -d --wait db
cd backend
uv sync --locked
uv run python manage.py migrate
uv run python manage.py runserver
```

Запустите проверки из `backend/`. Тестам нужен PostgreSQL для проверки пересечений броней.

```bash
uv run pytest
uv run flake8 .
uv run black --check .
```

Форматирование — `uv run black .`. После изменения моделей выполните
`uv run python manage.py makemigrations` и `uv run python manage.py migrate`.

### Frontend

После запуска Django откройте второй терминал в корне проекта.
Нужны Node.js 24 (`frontend/.nvmrc`) и npm.

```bash
cd frontend
npm ci
npm run dev
```

Откройте [Book&Plan](http://localhost:5173/) или адрес из вывода Vite.

- [Регистрация](http://localhost:5173/#register) создаёт клиента. Для существующего аккаунта
  используйте [вход](http://localhost:5173/#login).
- В [каталоге](http://localhost:5173/#catalog) выберите ресурс, период по Москве и число гостей.
  Просмотр и отмена доступны в разделе [«Мои брони»](http://localhost:5173/#my-bookings).
- [Кабинет поставщика](http://localhost:5173/manager/resources) доступен
  [менеджеру](docs/api-admin-users.md#смена-роли). Для публикации ресурса нужны активная категория
  и одобрение администратора.

Vite направляет `/api/` на `http://127.0.0.1:8000`. Для другого адреса задайте
`VITE_API_PROXY_TARGET` в `frontend/.env.local`. На сервере Nginx использует `backend:8000`.

Проверка прокси — `curl -i http://localhost:5173/api/v1/auth/session/`.
Ожидается `200` с `{"user":null}` и cookie `csrftoken`.

Запустите проверки и сборку из `frontend/`. Результат появится в `dist/`. Форматирование — `npm run format`.

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

### Проверка интеграции

Установите зависимости обеих частей проекта и запустите PostgreSQL.
Из `backend/` выполните `uv run pytest -q integration` или `uv run pytest -q apps integration`
для запуска вместе с тестами Django.

Тест запускает временные серверы Vite и Django с тестовой базой.
Он проверяет регистрацию, публикацию ресурса, поиск, бронь, отмену и повторное
бронирование после снятия блокировки.

## Конфигурация

Создайте `.env` в корне проекта, если его ещё нет.

```bash
test -f .env || cp .env.example .env
```

Переменные окружения имеют приоритет над `.env`.

- `DJANGO_SECRET_KEY` — секретный ключ. На сервере используйте собственный ключ и `DEBUG=0`.
- `DJANGO_ALLOWED_HOSTS` — имена хостов через запятую.
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` — база, пользователь и пароль.
  Изменение `.env` не меняет пароль в существующей базе.
- `POSTGRES_HOST` и `POSTGRES_PORT` — `localhost:5432` на хосте, `db:5432` в Compose.
- [`BOOKING_REQUIRE_ACTIVE_MANAGER`](docs/api-listing-catalog.md#назначение-менеджера)
  исключает ресурсы без менеджера из каталога. По умолчанию выключен.

## Структура

```text
Book-Plan/
├── backend/
│   ├── config/                 # настройки Django и маршруты
│   └── apps/
│       ├── common/             # BaseModel, формат ошибок, пагинация
│       ├── accounts/           # пользователи, роли, аудит
│       └── bookings/           # ресурсы, брони, категории, справочники, модерация
├── frontend/                   # React + TypeScript
├── docs/                       # справочник API и кабинета менеджера
├── .github/                    # проверки CI и Dependabot
├── docker-compose.yml          # разработка
└── docker-compose.prod.yml     # рабочее окружение
```

## Документация

[Справочник API и кабинета менеджера](docs/README.md)
