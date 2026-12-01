# Changelog

## Unreleased

### Added

- Safe line-based assertions for status, response time, JSON body paths, headers, and content type.
- Per-request assertion editor and response test results.
- Sequential collection runner with per-request outcomes.
- Automated tests for supported assertions and rejected input.
- Postman and native collection import/export.
- OpenAPI 3.0/3.1 JSON import and cURL request import/export.
- Secure-by-default exports that mask credentials and omit request bodies unless explicitly included.
- Optional loopback-only PostgreSQL API and initial schema migration for collections and environments.
- Backend API tests for health checks, input validation, parameterized writes, CORS, and local Host restrictions.
- Patched Astro, Vite, esbuild, sharp, and Zod dependency advisories; final `npm audit` and CVE scans are clean. Minimum supported Node.js is now 22.23.4.
- Added pinned GitHub Pages deployment workflow and Astro project-site base-path support; the static artifact excludes the local backend.
- Project status, development log, architecture, testing, roadmap, and traceability documentation.

### Validation

- Final local audit passed: type-check, all 13 tests, supported-runtime production build, and npm dependency audit.
- Remote Pages publication is blocked until Pages is enabled for GitHub Actions in repository settings.
