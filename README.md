# trace-a

Herramienta de desarrollo local para microservicios Go con OpenTelemetry. Reemplaza Jaeger con una UI enfocada en mostrar las queries SQL **ya armadas con parámetros sustituidos**, listas para copiar y ejecutar en DataGrip. Incluye gestión de procesos, cliente HTTP integrado y vinculación automática request → traza.

---

## Inicio rápido

```bash
cd trace-a

# 1. Levantar el backend Go (OTLP :4317, UI :8081)
go run .

# 2. En desarrollo con hot reload del frontend
cd web && npm run dev   # → http://localhost:5173  (proxy API → :8081)

# 3. Build de producción (lo que sirve go run . por defecto)
cd web && npm run build
```

Abrir **http://localhost:8081**

---

## Variables de entorno

| Variable | Default | Descripción |
|---|---|---|
| `GRPC_ADDR` | `:4317` | Puerto OTLP gRPC |
| `HTTP_ADDR` | `:8081` | Puerto de la UI web |
| `PROJECTS_CONFIG` | `projects.yaml` | Ruta al archivo de proyectos |
| `REQUESTS_FILE` | `.requests.json` | Historial HTTP persistido |
| `TRACES_FILE` | `.traces.json` | Trazas persistidas entre reinicios |

---

## Conectar tu microservicio Go

No hay que cambiar nada si el microservicio ya apunta a `localhost:4317`. Solo verificar que `otelpgx` tenga `WithIncludeQueryParameters()` para que los parámetros lleguen al ensamblador:

```go
// bootstrap/database.go
config.ConnConfig.Tracer = otelpgx.NewTracer(
    otelpgx.WithIncludeQueryParameters(), // necesario para ver la query armada
    otelpgx.WithTrimSQLInSpanName(),
    otelpgx.WithSpanNameFunc(utils.CustomSpanNameFunc),
)
```

---

## Archivo de configuración (`projects.yaml`)

```yaml
projects_dir: ~/projects

# Ambientes globales — se comparten entre todos los proyectos.
# Formato KEY=valor por ambiente. Las variables propias del proyecto
# se mezclan encima (las propias tienen prioridad).
envs:
  local:
    ENDPOINT_COLLECTOR_OTLP: localhost:4317
    APP_ENV: local
    LOG_LEVEL: debug
    DEBUG_MODE: "true"
  staging:
    ENDPOINT_COLLECTOR_OTLP: localhost:4317
    APP_ENV: staging
    LOG_LEVEL: info
    DB_HOST: localhost
    DB_PORT: "5433"
    DB_NAME: myapp_staging
    DB_USER: app_user
    DB_PASS: "..."
    RK_GIN_0_PORT: "8080"   # override del puerto gin via rk-entry
  production:
    ENDPOINT_COLLECTOR_OTLP: localhost:4317
    APP_ENV: production
    LOG_LEVEL: warn
    DB_HOST: localhost
    DB_PORT: "5434"
    DB_NAME: myapp_production
    DB_USER: app_user
    DB_PASS: "..."
    RK_GIN_0_PORT: "8080"

projects:
  - name: orders-api
    path: ~/projects/orders-api
    cmd: go run .
    port: 8091
    port_env: RK_GIN_0_PORT   # trace-a lee esta var para mostrar el puerto real
    envs:
      local:
        RK_APP_NAME: orders-api      # reemplaza #{Release.Name} en boot.yaml
        RK_GIN_0_PORT: "8091"        # puerto propio para correr en paralelo
        DB_HOST: localhost
        DB_PORT: "5432"
        DB_NAME: orders_local
      staging:
        RK_APP_NAME: orders-api
      production:
        RK_APP_NAME: orders-api

  - name: inventory-api
    path: ~/projects/inventory-api
    cmd: go run .
    port: 8092
    port_env: RK_GIN_0_PORT
    envs:
      local:
        RK_APP_NAME: inventory-api
        RK_GIN_0_PORT: "8092"
        DB_HOST: localhost
        DB_PORT: "5432"
        DB_NAME: inventory_local
      staging:
        RK_APP_NAME: inventory-api
      production:
        RK_APP_NAME: inventory-api
```

Al iniciar un proyecto, trace-a:
1. Mezcla variables globales del ambiente + variables propias del proyecto
2. Inyecta `ENDPOINT_COLLECTOR_OTLP=localhost:4317` automáticamente
3. Inyecta un header `traceparent` en cada request HTTP para vincular traza ↔ request

### Port env (`port_env`)

El framework rk-gin/rk-entry soporta override de puerto via `RK_GIN_0_PORT` (índice = posición del gin entry en `boot.yaml`). Al definir `port_env: RK_GIN_0_PORT`, trace-a resuelve el puerto mostrado en la UI desde esa variable de entorno en lugar del campo `port` estático.

---

## Tab Trazas

- **Lista** en tiempo real (polling cada 2s), filtrable por servicio u operación
- **Vista tipo Jaeger**: barra de timing proporcional por span, colores por tipo
- **Spans colapsados** por defecto — click para expandir
- **Persistencia**: las trazas se guardan en `.traces.json` cada 5s; sobreviven reinicios del servidor
- Para navegar a una traza desde el historial HTTP: botón **Ver traza** en cada entry

### Spans de base de datos

Cada span con `db.system = postgresql` muestra:

| Sección | Descripción |
|---|---|
| **Query armada** | SQL con `$1`, `$2`... sustituidos — listo para DataGrip |
| **Parámetros** | Chips `$N = valor` individuales |
| **SQL original** | Colapsado por defecto, expandible |

### Ensamblado de queries

El ensamblador usa `db.statement` + `pgx.query.parameters` (atributo de otelpgx v0.5+, formato `fmt.Sprintf("%+v", arg)`):

| Tipo Go | Ejemplo entrada | Salida SQL |
|---|---|---|
| `int` / `float` | `42`, `3.14` | `42`, `3.14` |
| `string` | `hello world` | `'hello world'` |
| `bool` | `true` | `true` |
| `nil` | `<nil>` | `NULL` |
| `[]int` | `[1 2 3]` | `'{1,2,3}'` |
| `[]string` | `[a b]` | `'{"a","b"}'` |
| `time.Time` | `2024-01-15 10:00:00 +0000 UTC` | `'2024-01-15T10:00:00Z'` |

---

## Tab Proyectos

### Panel izquierdo — lista de proyectos

- **Click en el nombre** → selecciona el proyecto y va a Logs
- **Selector de ambiente** → elige con qué env vars arrancar
- **▶ Iniciar** → lanza el proceso con las variables mezcladas del ambiente
- **■ Detener** → mata el proceso
- **✎** → abre modal de edición del proyecto
- **✕** → elimina el proyecto del `projects.yaml`

### Logs

- **En vivo** (proceso corriendo): stream SSE en tiempo real, indicador `●` verde pulsante
- **Última ejecución** (proceso detenido): los logs del último run se conservan en memoria hasta el próximo inicio; útil para ver errores de crash (ej: `bind: address already in use`)
- Colores: rojo = stderr/error, amarillo = WARN, gris = INFO
- Auto-scroll toggle, botón Limpiar

### HTTP Client (`/projects/http`)

- **Importar cURL**: pegar un comando curl completo (con `--location`, headers multiline, body JSON) — se parsea automáticamente
- **traceparent** inyectado automáticamente en cada request para vincular con la traza resultante
- Campos: método, URL, headers personalizados, body JSON
- Guardar requests con nombre; recargarlos con click en toda la fila

**Después de enviar:**
- Muestra status, duración y respuesta con pretty-print JSON
- Mientras busca la traza: spinner `⟳ Buscando traza…`
- Cuando la traza llega: botón **Ver traza** → navega directamente a `/traces?select=<id>`

### Historial (`/projects/history`)

- Últimas 100 peticiones, persistidas en `.requests.json`
- **Click en la fila** → carga el request en el cliente
- **`▶` (chevron)** → abre panel de detalle inline con 3 tabs:
  - **Respuesta**: body formateado + botón Copiar
  - **Body enviado**: payload del request + botón Copiar
  - **Headers**: tabla de todos los headers enviados
- **Ver traza**: navega a la traza vinculada (si existe)

#### Vinculación request → traza

1. Antes de enviar, se genera un `traceparent` W3C único: `00-<traceId>-<spanId>-01`
2. El microservicio usa `propagation.TraceContext{}` y adopta ese trace ID
3. trace-a sondea `/api/traces/<traceId>` cada ~1s hasta encontrarla (máx 8s)
4. Cuando aparece, guarda el vínculo en `.requests.json`
5. El vínculo persiste entre reinicios — el botón **Ver traza** / **Traza** aparece en el historial

### Ambientes (`/projects/envs`)

Editor estilo `.env` por ambiente:
- Cada ambiente tiene un textarea con formato `KEY=valor` (una por línea)
- Líneas con `#` son ignoradas
- Al guardar, se parsean y muestran como lista `CLAVE = valor`
- Botón **Editar** para abrir/cerrar el textarea por ambiente
- Los ambientes y sus variables se guardan en `projects.yaml`

### Edición de proyectos (modal)

- **Nombre, ruta, comando, puerto** (`port_env` opcional)
- **Variables por ambiente**: una sección por cada ambiente global definido
- El modal se abre con ✎ o con el botón `＋` para proyectos nuevos

---

## Estructura del proyecto

```
trace-a/
├── main.go
├── go.mod
├── projects.yaml           # configuración de proyectos y ambientes
├── .traces.json            # trazas persistidas (auto-generado)
├── .requests.json          # historial HTTP + vínculos traza (auto-generado)
│
├── internal/
│   ├── collector/
│   │   └── collector.go    # receptor OTLP gRPC → convierte spans a structs
│   ├── store/
│   │   └── store.go        # almacén in-memory + persistencia JSON (500 trazas)
│   ├── api/
│   │   └── api.go          # REST API + SSE logs + SPA fallback
│   ├── sqlbuilder/
│   │   └── assembler.go    # ensamblador SQL: $N → valor literal
│   ├── projects/
│   │   ├── config.go       # carga/guarda projects.yaml
│   │   └── manager.go      # ciclo de vida de procesos + streaming de logs
│   └── httpclient/
│       └── requests.go     # cliente HTTP + historial + vínculos traza
│
└── web/                    # frontend React + Vite + Tailwind
    ├── package.json
    ├── vite.config.ts      # proxy /api → :8081 en dev
    └── src/
        ├── main.tsx
        ├── App.tsx          # routing con React Router v6
        ├── pages/
        │   ├── TracesPage.tsx
        │   └── ProjectsPage.tsx
        ├── components/
        │   ├── traces/SpanRow.tsx
        │   ├── projects/
        │   │   ├── LogsPanel.tsx
        │   │   ├── HttpClient.tsx
        │   │   └── EnvsPanel.tsx
        │   └── ui/
        │       ├── CopyButton.tsx
        │       └── TracePreview.tsx
        ├── hooks/
        │   ├── useTraces.ts
        │   ├── useProjects.ts   # + useLogs (live + histórico)
        │   └── useHttpClient.ts # + traceparent injection
        └── lib/
            ├── api.ts
            ├── curl.ts      # parser de comandos curl
            ├── fmt.ts
            └── types.ts
```

---

## API REST

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/traces` | Lista de trazas (sin spans) |
| `GET` | `/api/traces/:id` | Traza completa con spans |
| `DELETE` | `/api/traces` | Borrar todas las trazas |
| `GET` | `/api/projects` | Lista de proyectos con estado |
| `POST` | `/api/projects/:name/start?env=local` | Iniciar proyecto con ambiente |
| `POST` | `/api/projects/:name/stop` | Detener proyecto |
| `GET` | `/api/projects/:name/logs` | SSE: logs en vivo o histórico del último run |
| `POST` | `/api/projects` | Crear/actualizar proyecto en projects.yaml |
| `DELETE` | `/api/projects/:name` | Eliminar proyecto |
| `GET` | `/api/config` | Leer configuración global |
| `PATCH` | `/api/config` | Actualizar `projects_dir` y/o ambientes globales |
| `POST` | `/api/http/send` | Enviar petición HTTP (guarda en historial) |
| `GET` | `/api/http/saved` | Requests guardados |
| `POST` | `/api/http/saved` | Guardar request |
| `DELETE` | `/api/http/saved/:id` | Eliminar request guardado |
| `GET` | `/api/http/history` | Historial de peticiones |
| `PATCH` | `/api/http/history/:id` | Vincular `trace_id` a un entry del historial |

---

## Rutas de la UI

| Ruta | Vista |
|---|---|
| `/traces` | Lista de trazas + detalle con spans |
| `/projects/logs` | Logs del proyecto seleccionado |
| `/projects/http` | Constructor de peticiones HTTP |
| `/projects/history` | Historial de peticiones con detalle |
| `/projects/envs` | Editor de ambientes globales |
