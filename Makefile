BINARY   := trace-a
VERSION  := $(shell git describe --tags --always --dirty 2>/dev/null || echo "dev")
LDFLAGS  := -s -w -X main.version=$(VERSION)

.PHONY: all build build-windows dist-windows clean dev

all: build

## Construir para Linux (plataforma actual)
build: web/dist
	go build -ldflags "$(LDFLAGS)" -o $(BINARY) .

## Servidor de desarrollo: Vite con hot reload
dev:
	cd web && npm run dev

## Build del frontend React
web/dist: web/src web/package.json
	cd web && npm ci && npm run build

## Forzar rebuild del frontend
frontend:
	cd web && npm run build

## Compilar para Windows x64
build-windows: web/dist
	GOOS=windows GOARCH=amd64 go build -ldflags "$(LDFLAGS)" -o $(BINARY).exe .

## Crear paquete distribuible para Windows
dist-windows: build-windows
	@echo "Creando paquete Windows..."
	@mkdir -p dist/windows
	@cp $(BINARY).exe dist/windows/
	@cp projects.yaml.example dist/windows/projects.yaml 2>/dev/null || \
	  cp projects.yaml dist/windows/projects.yaml
	@cp installer/install.ps1 dist/windows/
	@cp installer/uninstall.ps1 dist/windows/
	@cd dist/windows && zip -r ../trace-a-windows-$(VERSION).zip . && cd ../..
	@echo "✓ dist/trace-a-windows-$(VERSION).zip"

## Construir instalador NSIS (requiere: apt install nsis)
installer-nsis: build-windows
	makensis installer/setup.nsi

clean:
	rm -f $(BINARY) $(BINARY).exe
	rm -rf dist/
