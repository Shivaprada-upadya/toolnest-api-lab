# Requirements Traceability

| Requirement | Feature | Implementation | Test / evidence | Status |
|---|---|---|---|---|
| ST9-01 | Assert HTTP status and response time | `src/engine/testRunner.ts` | `tests/testRunner.test.mjs` | VERIFIED |
| ST9-02 | Validate JSON body paths, headers, and content type | `src/engine/testRunner.ts` | `tests/testRunner.test.mjs` | VERIFIED |
| ST9-03 | Reject malformed assertions and unsafe property paths without code execution | `src/engine/testRunner.ts` | Invalid syntax, prototype path, and non-JSON test cases in `tests/testRunner.test.mjs` | VERIFIED |
| ST9-04 | Edit per-request assertions and display pass/fail results | `src/components/RequestBuilder.tsx`, `src/components/ResponseViewer.tsx` | Type-check, production build, and browser request flow with mocked response | VERIFIED |
| ST9-05 | Run a saved collection and display each request's assertion results | `src/components/App.tsx`, `src/components/Sidebar.tsx`, `src/components/CollectionRunnerModal.tsx` | Type-check, production build, and browser collection run with one saved request and mocked response | VERIFIED |
| ST9-06 | Execute each collection request sequentially | `src/components/App.tsx` | Sequential `await` loop; multi-request ordering not independently exercised | IMPLEMENTED |
| ST10-01 | Import/export Postman collections | `src/engine/importExport.ts`, `src/components/DataTransferModal.tsx` | Automated Postman parse/export checks and browser import/download flow | VERIFIED |
| ST10-02 | Import/export native ToolNest collections | `src/engine/importExport.ts` | Native round-trip and default redaction tests in `tests/importExport.test.mjs` | VERIFIED |
| ST10-03 | Import OpenAPI specifications where practical | `src/engine/importExport.ts` | OpenAPI 3.1 JSON paths, parameters, examples, and auth test | VERIFIED |
| ST10-04 | Import/export cURL requests | `src/engine/importExport.ts`, `src/components/DataTransferModal.tsx` | cURL round-trip/shell rejection tests and browser import flow | VERIFIED |
| ST10-05 | Validate imports and protect secrets in exports | `src/engine/importExport.ts`, `src/components/DataTransferModal.tsx` | Invalid-document and redaction tests; explicit include-secrets UI opt-in | VERIFIED |
| ST11-01 | Persist collections and environments in PostgreSQL | `server/server.mjs`, `server/migrations/001_initial_schema.sql` | API tests with a fake pool; live PostgreSQL migration not run | IMPLEMENTED |
| ST11-02 | Expose local backend health and CRUD API | `server/server.mjs` | `tests/backend.test.mjs`: health, list/write, validation, CORS, Host, and method checks | VERIFIED |
| ST11-03 | Restrict unauthenticated backend to local use | `server/server.mjs` | Loopback binding, Host and origin rejection tests; deployment remains prohibited | IMPLEMENTED |
| ST11-04 | Synchronize browser workspace with backend | Not implemented | UI remains backed by IndexedDB | NOT IMPLEMENTED |
| ST12-01 | Remediate known npm dependency CVEs | `package.json`, `package-lock.json` | Appmod final scan and `npm audit` report zero findings | VERIFIED |
| ST12-02 | Review SQL injection, command injection, path traversal, and XSS boundaries | Backend API and browser response rendering | Manual review of SQL parameterization, fixed route/file paths, non-shell cURL parsing, React escaping, and sandboxed HTML preview; no confirmed findings | VERIFIED |
| ST13-01 | Build and publish the static app to GitHub Pages | `.github/workflows/deploy.yml` | Local build passes; remote run stopped at `configure-pages` because Pages is not enabled/configured; no deployment occurred | IMPLEMENTED; PUBLICATION BLOCKED |
| ST13-02 | Support GitHub Pages project-site base paths | `astro.config.mjs`, `src/layouts/Layout.astro` | `/toolnest-api-lab` build output contains correctly prefixed script, CSS, and favicon URLs | VERIFIED |
