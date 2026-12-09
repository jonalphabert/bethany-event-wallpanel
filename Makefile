# Salam Natal: perintah singkat untuk deployment dan development.
#
#   make            daftar semua perintah
#   make install    pemasangan pertama (production)
#   make update     ambil kode terbaru, build ulang, jalankan ulang
#   make dev        development dengan hot reload
#
# Semua perintah production memakai compose.yml, perintah dev-* memakai compose.dev.yml.

SHELL := /bin/sh
.DEFAULT_GOAL := help
# Langkah install/update harus berurutan walau dipanggil dengan -j
.NOTPARALLEL:

# docker compose (v2) atau docker-compose (v1)
COMPOSE ?= $(shell docker compose version >/dev/null 2>&1 && echo "docker compose" || echo "docker-compose")

PROD        := $(COMPOSE) -f compose.yml
DEV         := $(COMPOSE) -f compose.dev.yml
SERVICE     := app
PROJECT     := salam-natal
VOLUME      := $(PROJECT)_ucapan-data
BACKUP_DIR  := backups
# Branch yang dipakai `make update`; ganti dengan `make update BRANCH=nama-branch`
BRANCH      ?= master
CURRENT_BRANCH := $(shell git rev-parse --abbrev-ref HEAD 2>/dev/null)

# Port dari .env (bila ada) untuk menampilkan alamat
PORT_HOST := $(shell [ -f .env ] && sed -n 's/^PORT=\([0-9][0-9]*\).*/\1/p' .env | tail -n 1)
PORT_HOST := $(if $(PORT_HOST),$(PORT_HOST),3000)

.PHONY: help install env check update pull pre-update-backup build up start stop down restart \
        logs ps status health pin shell backup restore prune clean destroy \
        dev dev-up dev-down dev-restart dev-logs dev-shell dev-rebuild dev-clean \
        npm-install test build-local

## —— Umum ————————————————————————————————————————————————
help: ## Tampilkan daftar perintah
	@awk 'BEGIN {FS = ":.*?## "} \
		/^## / { sub(/^## /, ""); printf "\n\033[1m%s\033[0m\n", $$0; next } \
		/^[a-zA-Z0-9_-]+:.*?## / { printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@echo

check: ## Periksa Docker dan Docker Compose tersedia
	@command -v docker >/dev/null 2>&1 || { echo "Docker belum terpasang: https://docs.docker.com/get-docker/"; exit 1; }
	@docker info >/dev/null 2>&1 || { echo "Docker daemon tidak berjalan, atau user ini belum boleh memakai Docker."; exit 1; }
	@$(COMPOSE) version >/dev/null 2>&1 || { echo "Docker Compose belum terpasang."; exit 1; }
	@echo "Docker siap ($(COMPOSE))."

## —— Production ——————————————————————————————————————————
install: check env build up ## Pemasangan pertama: buat .env, build image, jalankan
	@echo
	@echo "Salam Natal berjalan."
	@echo "  Jemaat    : http://<alamat-server>:$(PORT_HOST)/kirim"
	@echo "  Layar LED : http://<alamat-server>:$(PORT_HOST)/wall"
	@echo "  Moderasi  : http://<alamat-server>:$(PORT_HOST)/moderasi"
	@$(MAKE) --no-print-directory pin

env: ## Buat .env dari .env.example (PIN acak bila kosong); tidak menimpa .env yang ada
	@if [ -f .env ]; then \
		echo ".env sudah ada, tidak diubah."; \
	else \
		cp .env.example .env && echo ".env dibuat dari .env.example."; \
	fi
	@if ! grep -q '^MODERASI_PIN=..*' .env; then \
		pin=$$(LC_ALL=C tr -dc '0-9' </dev/urandom | head -c 6); \
		awk -v pin="$$pin" 'BEGIN{done=0} /^MODERASI_PIN=/{print "MODERASI_PIN=" pin; done=1; next} {print} END{if(!done) print "MODERASI_PIN=" pin}' .env > .env.tmp \
			&& mv .env.tmp .env; \
		echo "MODERASI_PIN acak dibuat dan disimpan di .env."; \
	fi

update: pull pre-update-backup build up prune ## Ambil kode terbaru, cadangkan data, build ulang, jalankan ulang
	@echo "Update selesai."
	@$(MAKE) --no-print-directory ps

pull: ## Ambil kode terbaru dari git (bawaan: master, hanya fast-forward)
	@if [ "$(CURRENT_BRANCH)" != "$(BRANCH)" ]; then \
		echo "Branch aktif '$(CURRENT_BRANCH)', bukan '$(BRANCH)'."; \
		echo "Pindah dulu: git checkout $(BRANCH)"; \
		echo "atau pakai branch ini: make update BRANCH=$(CURRENT_BRANCH)"; \
		exit 1; \
	fi
	git pull --ff-only origin $(BRANCH)

build: ## Build image production
	$(PROD) build

up: ## Jalankan (atau perbarui) container production di latar belakang
	$(PROD) up -d --remove-orphans

start: up ## Alias untuk up

stop: ## Hentikan container tanpa menghapusnya
	$(PROD) stop

down: ## Hentikan dan hapus container (data di volume tetap aman)
	$(PROD) down --remove-orphans

restart: ## Mulai ulang container production
	$(PROD) restart $(SERVICE)

logs: ## Ikuti log production (Ctrl+C untuk keluar)
	$(PROD) logs -f --tail=200 $(SERVICE)

ps: ## Status container production
	$(PROD) ps

status: ps health ## Status container dan healthcheck

health: ## Cek /api/health
	@if command -v curl >/dev/null 2>&1; then \
		curl -fsS http://127.0.0.1:$(PORT_HOST)/api/health && echo; \
	else \
		wget -qO- http://127.0.0.1:$(PORT_HOST)/api/health && echo; \
	fi || { echo "Server tidak menjawab di port $(PORT_HOST)."; exit 1; }

pin: ## Tampilkan PIN moderasi (dari .env, atau PIN sementara di log)
	@pin=$$( [ -f .env ] && sed -n 's/^MODERASI_PIN=//p' .env | tail -n 1 ); \
	if [ -n "$$pin" ]; then \
		echo "  PIN moderasi: $$pin"; \
	else \
		line=$$($(PROD) logs $(SERVICE) 2>/dev/null | grep 'PIN sementara' | tail -n 1); \
		if [ -n "$$line" ]; then echo "$$line"; \
		else echo "PIN belum diatur di .env dan tidak ditemukan di log."; fi; \
	fi

shell: ## Buka shell di dalam container production
	$(PROD) exec $(SERVICE) sh

backup: ## Cadangkan volume data (ucapan + foto) ke backups/
	@mkdir -p $(BACKUP_DIR)
	@file=ucapan-$$(date +%Y%m%d-%H%M%S).tar.gz; \
	docker run --rm -v $(VOLUME):/data:ro -v "$(CURDIR)/$(BACKUP_DIR)":/backup alpine \
		tar czf /backup/$$file -C /data . \
		&& echo "Cadangan tersimpan: $(BACKUP_DIR)/$$file"

# Dipanggil oleh `make update`. Lewati dengan `make update SKIP_BACKUP=1`.
pre-update-backup:
	@if [ -n "$(SKIP_BACKUP)" ]; then \
		echo "Cadangan sebelum update dilewati (SKIP_BACKUP)."; \
	elif docker volume inspect $(VOLUME) >/dev/null 2>&1; then \
		echo "Mencadangkan data sebelum update..."; \
		$(MAKE) --no-print-directory backup; \
	else \
		echo "Volume $(VOLUME) belum ada, cadangan dilewati."; \
	fi

restore: ## Pulihkan data dari cadangan: make restore FILE=backups/ucapan-xxx.tar.gz
	@[ -n "$(FILE)" ] || { echo "Pakai: make restore FILE=$(BACKUP_DIR)/ucapan-xxxx.tar.gz"; exit 1; }
	@[ -f "$(FILE)" ] || { echo "File $(FILE) tidak ditemukan."; exit 1; }
	@printf "Data sekarang akan DITIMPA oleh %s. Lanjut? [y/N] " "$(FILE)"; read ans; [ "$$ans" = "y" ] || { echo "Batal."; exit 1; }
	$(PROD) stop $(SERVICE)
	docker run --rm -v $(VOLUME):/data -v "$(abspath $(dir $(FILE)))":/backup:ro alpine \
		sh -c 'rm -rf /data/* && tar xzf /backup/$(notdir $(FILE)) -C /data && chown -R 1000:1000 /data'
	$(PROD) up -d
	@echo "Data dipulihkan dari $(FILE)."

prune: ## Hapus image lama yang tidak terpakai (dangling)
	docker image prune -f

clean: down ## Alias untuk down (data tetap aman)

destroy: ## HAPUS container, image, DAN volume data (ucapan + foto hilang!)
	@printf "Semua ucapan dan foto akan DIHAPUS PERMANEN. Ketik 'hapus' untuk lanjut: "; read ans; [ "$$ans" = "hapus" ] || { echo "Batal."; exit 1; }
	$(PROD) down --volumes --rmi local --remove-orphans

## —— Development (hot reload) ————————————————————————————
dev: ## Jalankan development di foreground (client :5173, server :3000)
	$(DEV) up --build

dev-up: ## Jalankan development di latar belakang
	$(DEV) up -d --build

dev-down: ## Hentikan development
	$(DEV) down --remove-orphans

dev-restart: ## Mulai ulang container development
	$(DEV) restart

dev-logs: ## Ikuti log development
	$(DEV) logs -f --tail=200

dev-shell: ## Buka shell di container server development
	$(DEV) exec server sh

dev-rebuild: ## Build ulang setelah menambah dependency baru
	$(DEV) up -d --build --renew-anon-volumes

dev-clean: ## Hentikan development dan hapus volume anonim (node_modules)
	$(DEV) down --volumes --remove-orphans

## —— Tanpa Docker ————————————————————————————————————————
npm-install: ## npm install di host
	npm install

test: ## Jalankan test server (penyaring kata kasar dll.)
	npm test --workspace server

build-local: ## Build client ke client/dist di host
	npm run build
