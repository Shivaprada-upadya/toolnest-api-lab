# ToolNest API Lab

ToolNest API Lab is a browser-based workspace for creating HTTP requests, inspecting responses, organizing collections, and managing local environments. Request data is stored in the browser with IndexedDB; no account or hosted backend is required.

## Features

- HTTP request builder with query parameters, headers, body formats, and authentication.
- Response body, headers, timing, and status inspection.
- Request tabs, collections, history, and environment-variable interpolation.
- Response assertions with per-request results and a sequential collection runner.
- Assertion rules use a restricted syntax; user-entered JavaScript is never evaluated.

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

## Development

Requirements: Node.js and npm.

```sh
npm install
npm run dev
npm run type-check
npm test
npm run build
```

`npm run dev` starts the local development server. `npm run build` creates the static production build in `dist/`.

## Current scope

The app runs fully in the browser. Browser CORS restrictions still apply to requests; no server-side proxy is included. Import/export, cloud synchronization, and a backend are future roadmap items. See [ROADMAP.md](./ROADMAP.md) and [PROJECT_STATUS.md](./PROJECT_STATUS.md).
