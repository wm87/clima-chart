.PHONY: install dev build up down logs test config

install:
	npm ci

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

test:
	npm test
	python3 -m compileall -q services/updater
	bash -n services/updater/update.sh
	docker compose config --quiet
	@if git ls-files data/processed public/js | grep -v '/.gitkeep$$'; then \
		echo "Runtime measurement and station data must not be tracked"; exit 1; \
	fi
	@if git ls-files node_modules | grep -q .; then \
		echo "node_modules must not be tracked"; exit 1; \
	fi

config:
	docker compose config
