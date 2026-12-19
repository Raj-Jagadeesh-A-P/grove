.PHONY: up up-routing down logs migrate test build validate-k8s

COMPOSE ?= $(shell command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1 && echo "docker compose" || echo "podman compose")

up:
	$(COMPOSE) up -d --build

up-routing:
	$(COMPOSE) --profile routing up -d --build

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f

migrate:
	cd backend && npm run migrate

test:
	cd backend && npm test

build:
	cd frontend && npm run build

validate-k8s:
	kubectl apply --dry-run=client -f deploy/k3s/ -f deploy/knative/
