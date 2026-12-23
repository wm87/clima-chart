.PHONY: install dev build up down logs update test test-frontend test-updater test-e2e config

install:
	npm ci
	python3 -m pip install --group services/updater/pyproject.toml:dev

dev:
	npm run dev

build:
	npm run build

up:
	docker compose up --build -d

down:
	docker compose down

logs:
	docker compose logs -f

update:
	docker compose exec updater python -m klimachart_updater update

test: test-frontend test-updater config

test-frontend:
	npm run check

test-updater:
	cd services/updater && ruff format --check . && ruff check . && mypy && pytest

test-e2e:
	npm run test:e2e

config:
	docker compose config --quiet
