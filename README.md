# Book&Plan

[![CI](https://github.com/tadreebtech/Book-Plan/actions/workflows/ci.yml/badge.svg)](https://github.com/tadreebtech/Book-Plan/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-5.2_LTS-092E20?logo=django&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)

Платформа бронирования помещений университета, столиков ресторанов и номеров отелей
с ролями клиента, менеджера и администратора.

## Стек

- Backend: Python 3.13, Django 5.2 LTS, Django REST Framework
- Frontend: React 19, TypeScript, Vite, Vitest
- PostgreSQL 18, Docker Compose, GitHub Actions

## Быстрый старт

Для запуска базы и backend нужны Docker и Docker Compose. Frontend запускается отдельно через npm.

```bash
cp .env.example .env
docker compose up --build
docker compose exec backend python manage.py createsuperuser
```

Миграции применяются при старте контейнера. После запуска доступны:

- Проверка сессии API — <http://localhost:8000/api/v1/auth/session/>
- Django admin: <http://localhost:8000/admin/>

## Разработка

### Backend

Нужны Python 3.13 и [uv](https://docs.astral.sh/uv/). База работает в Docker, сервер на хосте,
поэтому в `.env` задайте `POSTGRES_HOST=localhost` (значение `db` годится только внутри Compose).

```bash
docker compose up -d db
cd backend
uv sync
uv run python manage.py migrate
uv run python manage.py runserver
```

Тесты, lint, форматирование и новая миграция, из `backend/`:

```bash
uv run pytest
uv run flake8 .
uv run black .
uv run python manage.py makemigrations <app>
```

Тесты требуют PostgreSQL: запрет пересечения броней держит exclusion constraint, которого нет в SQLite.

### Frontend

Нужны Node.js 24 (`frontend/.nvmrc`) и npm. Запустите backend одним из способов выше,
затем в отдельном терминале из корня проекта выполните

```bash
cd frontend
npm ci
npm run dev
```

- [Главная](http://localhost:5173/) и [каталог](http://localhost:5173/#catalog) используют
  статические данные из `src/data/`. Вход и регистрация в интерфейсе пока отключены.
- [Кабинет менеджера](http://localhost:5173/manager/resources) работает с API ресурсов
  и расписания. Нужна активная сессия пользователя с ролью `MANAGER`.
  Для локальной проверки можно войти в Django admin под тестовым сотрудником
  с `is_staff=True` и ролью `MANAGER`. Сам по себе статус суперпользователя эту роль не даёт.
  Используйте один хост для обоих портов, например `localhost`.
- Vite проксирует `/api/` на `http://127.0.0.1:8000`. Для другого адреса задайте
  `VITE_API_PROXY_TARGET` в окружении Vite или в `frontend/.env.local`.
  В production запросы проксирует Nginx на `backend:8000`.

Проверить связку без входа можно командой
`curl -i http://localhost:5173/api/v1/auth/session/`. Ожидается ответ `200`
с `{"user":null}` и cookie `csrftoken`.

Lint, форматирование, типы, тесты и сборка в `frontend/dist`, из `frontend/`:

```bash
npm run lint
npm run format
npm run format:check
npm run typecheck
npm test
npm run build
```

## Конфигурация

Настройки читаются из переменных окружения; значения процесса важнее `.env`.

Значения по умолчанию лежат в `.env.example`. Создайте `.env` копированием, а не вручную: пароль
`POSTGRES_PASSWORD` должен совпадать с тем, с которым создан том PostgreSQL.

```bash
cp .env.example .env
```

Переменные: `DJANGO_SECRET_KEY`, `DEBUG`, `DJANGO_ALLOWED_HOSTS`, `POSTGRES_DB`, `POSTGRES_USER`,
`POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`.

`DJANGO_ALLOWED_HOSTS` принимает хосты через запятую. `POSTGRES_HOST` равен `localhost` при запуске
на хосте и `db` внутри Compose. Переменные `POSTGRES_*` читает и контейнер PostgreSQL.
Флаг [BOOKING_REQUIRE_ACTIVE_MANAGER](docs/api-listing-catalog.md) по умолчанию выключен.

## Структура

```text
Book-Plan/
├── backend/
│   ├── config/                 # настройки Django, urls
│   └── apps/
│       ├── common/             # BaseModel, формат ошибок, пагинация
│       ├── accounts/           # пользователи, роли, аудит
│       └── bookings/           # ресурсы, брони, категории, справочники, модерация
├── frontend/                   # React + TypeScript
├── docs/                       # документация API
├── .github/                    # CI и dependabot
├── docker-compose.yml          # разработка
└── docker-compose.prod.yml     # production
```

## Документация

[Справочник API и страниц кабинета](docs/README.md) содержит правила работы с сессией,
описание ролей, форматы ошибок, пагинацию и ссылки на контракты отдельных методов.
