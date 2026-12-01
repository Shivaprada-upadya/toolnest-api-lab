# Architecture

## Runtime

- Astro serves the static application shell.
- React components own the interactive request workspace.
- The browser Fetch API sends requests; IndexedDB persists workspace data, collections, history, and environments.
- `src/engine/testRunner.ts` evaluates response assertions as data using a fixed grammar. It does not evaluate JavaScript, expressions, or generated functions.

## Testing engine

Request configurations store the assertion source as plain text in `RequestConfig.tests`. After a successful HTTP response, the assertion engine returns line-numbered results. The collection runner sends saved requests sequentially, applies the active environment variables, and displays each response's assertions or request error.

The assertion grammar accepts only the documented scalar targets and operators in [README.md](./README.md). JSON path traversal uses own-property checks and rejects prototype-related path segments.

## Boundaries

- All request execution and data storage remain client-side.
- CORS and browser network restrictions apply.
- Tests run only after an HTTP response is received; transport failures are reported as request errors.
- Collection run reports exist in memory only.
