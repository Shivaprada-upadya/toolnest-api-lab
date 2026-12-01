# ToolNest API Lab

ToolNest API Lab is a browser-based workspace for creating HTTP requests, inspecting responses, organizing collections, and managing local environments. Request data is stored in the browser with IndexedDB; no account or hosted backend is required.

## Features

- HTTP request builder with query parameters, headers, body formats, and authentication.
- Response body, headers, timing, and status inspection.
- Request tabs, collections, history, and environment-variable interpolation.
- Response assertions with per-request results and a sequential collection runner.
- Assertion rules use a restricted syntax; user-entered JavaScript is never evaluated.
- Import/export for Postman collections, ToolNest collections, cURL, and OpenAPI 3 JSON.
- Optional loopback-only PostgreSQL API for collections and environments; the browser app remains local-first.

### Response assertion examples

Enter one assertion per line in a request's **Tests** tab:

```text
status == 200
responseTime < 1000
body.user.id exists
body.user.name == "Asha"
header.content-type contains "application/json"
contentType contains "json"
```

Supported targets are `status`, `responseTime` (milliseconds), `contentType`, `header.<name>`, and `body.<json.path>` (including numeric array indexes). Operators are `==`, `!=`, `>`, `>=`, `<`, `<=`, `contains`, and `exists`. Values use JSON syntax. Lines beginning with `#` are comments.

## Import and export

Open **Collections → Transfer** to import Postman Collection JSON, ToolNest Collection JSON, OpenAPI 3.0/3.1 JSON, or a cURL command. Postman folders are flattened into the collection's request list. OpenAPI YAML and external `$ref` resolution are not supported.

Exports are available as Postman JSON, ToolNest JSON, or cURL for the active request. Request bodies and credentials are omitted or replaced with placeholders by default; enable **Include request bodies and credentials** only when you intend to export them.

## Development

Requirements: Node.js 22.23.4 or newer and npm.

```sh
npm install
npm run dev
npm run type-check
npm test
npm run build
```

`npm run dev` starts the local development server. `npm run build` creates the static production build in `dist/`.

## Deployment

The pinned GitHub Actions workflow in `.github/workflows/deploy.yml` builds and publishes the static frontend to GitHub Pages on pushes to `main` or manual dispatch. In repository settings, configure **Pages → Build and deployment → Source** to **GitHub Actions**. The build uses the repository base path automatically.

Only the static frontend is published. The optional PostgreSQL API is not built or deployed; it remains loopback-only and must not be exposed publicly.

## Optional local PostgreSQL backend

The backend is a single-user local API for collections and environments. It binds only to `127.0.0.1`; it has no user authentication and must not be exposed publicly. The browser workspace still reads and writes IndexedDB—API sync is not wired into the UI.

Set `DATABASE_URL` to a PostgreSQL database you control, then run:

```powershell
$env:DATABASE_URL = "postgresql://toolnest:your-local-password@127.0.0.1:5432/toolnest"
npm run db:migrate
npm run backend
```

The API listens on port `3001` by default. `PORT` changes the port; `ALLOWED_ORIGINS` can override the exact comma-separated browser origins allowed by CORS. Default origins are localhost ports `4321` and `4322`.

- `GET /health` checks the database connection.
- `GET /api/collections` and `GET /api/environments` list saved records.
- `GET`, `PUT`, and `DELETE /api/collections/:id` and `/api/environments/:id` access individual records.

PostgreSQL stores the complete collection/environment JSON, including any credentials or environment values present in those records. Protect the local database and its backups. Never use this unauthenticated service on a network or public deployment; multi-user access requires an authenticated identity layer.

## Current scope

The default app runs fully in the browser. Browser CORS restrictions still apply to outbound requests; no server-side request proxy or cloud synchronization is included. The optional local API is independent of the UI. See [ROADMAP.md](./ROADMAP.md) and [PROJECT_STATUS.md](./PROJECT_STATUS.md).
