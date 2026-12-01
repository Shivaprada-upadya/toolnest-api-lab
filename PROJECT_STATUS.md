# Project Status

**Updated:** 2026-12-02
**Current stage:** Stage 13 — Deployment
**Overall:** Stages 9–12 are validated. Static GitHub Pages workflow and base-path support are implemented; actual Pages activation/publication has not been verified. Live PostgreSQL validation, UI sync, multi-user authentication, and Stage 14 remain.

## Delivered

- Browser-based request builder and response viewer.
- Authentication settings, collections, request history, IndexedDB persistence, and environments.
- Safe response assertion DSL, per-request test results, and sequential collection runs.
- Validated Postman, native ToolNest, OpenAPI 3 JSON, and cURL import/export flows.
- Optional loopback-only PostgreSQL API and schema migration for collections and environments.
- Pinned GitHub Actions workflow for deploying the static app to GitHub Pages.

## Stage 9–11 verification

| Check | Result |
|---|---|
| TypeScript (`npm run type-check`) | Passed |
| Automated tests (`npm test`) | Passed (13 tests) |
| Production build (`npm run build`) | Passed |
| Browser workflows (assertions, collection runner, Postman/cURL transfer UI) | Passed |
| Backend API routes (fake PostgreSQL pool) | Passed |
| PostgreSQL migration against a live database | Not run; no database URL was provided |
| ESLint | Not configured in this repository |

Automated tests cover assertion evaluation, import/export formats, validation, shell-syntax rejection, default secret redaction, API validation, CORS/Host checks, and parameterized writes. Browser verification exercised the assertion editor, one-request collection runner, Postman collection import/export, and cURL import; temporary data was removed afterward.

## Known limitations

- Requests execute from the browser and are subject to target-server CORS policies.
- Assertions intentionally use a small documented grammar; arbitrary JavaScript and Postman scripting APIs are not supported.
- Collection execution is sequential and local; it does not persist run reports.
- Browser verification did not separately assert ordering across multiple saved requests.
- OpenAPI import accepts JSON 3.0/3.1 only; YAML and external `$ref` resolution are unsupported.
- The optional backend has no authentication, is restricted to loopback, and is not connected to the browser UI; it must not be exposed publicly.
- PostgreSQL stores collection/environment JSON as-is, including credentials and environment values. Protect the local database and backups.

## Stage 12 security verification

| Check | Result |
|---|---|
| Dependency advisory scan (`npm audit`) | Passed; 0 known vulnerabilities |
| Appmod CVE assessment | Initial scan found 33 advisories across 5 dependencies; final scan clean |
| CWE source review | No confirmed path traversal, command injection, XSS, or SQL injection in reviewed paths |
| Framework build and tests on supported Node.js | Passed on Node.js 22.23.4 |

## Stage 13 deployment verification

| Check | Result |
|---|---|
| Static build with `/toolnest-api-lab` base path | Passed; asset and favicon paths verified |
| Astro development browser smoke test | Passed; app rendered and Collections tab responded |
| GitHub Pages workflow execution | Not run against GitHub; repository Pages source must be set to GitHub Actions |
| Backend included in deployment artifact | No; workflow publishes only `dist/` |
