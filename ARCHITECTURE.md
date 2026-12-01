# Architecture

## Runtime

- Astro serves the static application shell.
- React components own the interactive request workspace.
- The browser Fetch API sends requests; IndexedDB persists workspace data, collections, history, and environments.
- `src/engine/testRunner.ts` evaluates response assertions as data using a fixed grammar. It does not evaluate JavaScript, expressions, or generated functions.

## Testing engine

Request configurations store the assertion source as plain text in `RequestConfig.tests`. After a successful HTTP response, the assertion engine returns line-numbered results. The collection runner sends saved requests sequentially, applies the active environment variables, and displays each response's assertions or request error.

The assertion grammar accepts only the documented scalar targets and operators in [README.md](./README.md). JSON path traversal uses own-property checks and rejects prototype-related path segments.

## Import and export

- `src/engine/importExport.ts` maps supported Postman, native ToolNest, OpenAPI 3 JSON, and cURL formats to request/collection domain types.
- `src/components/DataTransferModal.tsx` provides validated text/file import and browser downloads.
- cURL text is tokenized as data and never passed to a shell. Unsupported operators and options are rejected.
- Exports omit request bodies and substitute authentication/sensitive values by default. Including bodies and credentials requires an explicit UI opt-in.
- OpenAPI YAML, external references, and folder preservation are not supported; Postman folders are flattened.

## Optional local backend

- `server/server.mjs` exposes collection and environment JSON CRUD routes backed by PostgreSQL `jsonb`; `server/migrate.mjs` applies the idempotent initial schema.
- The service binds to `127.0.0.1`, validates the local `Host`, applies an exact CORS origin allowlist, limits JSON bodies, and uses parameterized SQL for values.
- This is a local single-user backend, not an authenticated or multi-tenant service. The browser UI remains on IndexedDB and does not synchronize with it.
- Stored JSON may contain request credentials and environment values. Database access and backups must remain local and protected.

## Boundaries

- Outbound request execution and default workspace persistence remain client-side.
- The optional API is standalone and does not change the default browser persistence flow.
- CORS and browser network restrictions apply.
- Tests run only after an HTTP response is received; transport failures are reported as request errors.
- Collection run reports exist in memory only.
