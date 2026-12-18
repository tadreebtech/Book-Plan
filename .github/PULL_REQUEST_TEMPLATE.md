## Description

<!-- Explain what changed and why. -->

## Changes Made

- <!-- List the main changes. -->

## Testing

Run the relevant checks from the directory shown. Note any skipped checks.

- [ ] `backend/` — `uv run black --check .` and `uv run flake8 .`
- [ ] `backend/` — `uv run python manage.py check` and `uv run python manage.py makemigrations --check --dry-run`
- [ ] `backend/` — `uv run pytest -q apps integration`
- [ ] `frontend/` — `npm run lint` and `npm run format:check`
- [ ] `frontend/` — `npm run typecheck`, `npm test` and `npm run build`

## Checklist

- [ ] Code follows the project conventions.
- [ ] No unnecessary files or dependencies were added.
- [ ] Changes were tested locally.
- [ ] README.md was updated if necessary.
