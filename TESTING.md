# Testing

## Automated checks

Requires Node.js 22.23.4 or newer and npm. Run:

```sh
npm run type-check
npm test
npm run build
```

The assertion-engine tests verify successful and failing status/time/body/header/content-type checks, array paths, malformed assertions, non-JSON responses, and blocked prototype traversal. Import/export tests cover Postman/native conversion, OpenAPI JSON import, cURL round-trips, invalid input, shell-syntax rejection, and secret redaction.

Backend tests start the API on an ephemeral loopback port and use a fake PostgreSQL pool. They cover health, collection CRUD routing, validation, parameterized writes, allowed origins, local Host enforcement, and unsupported methods. They do not verify a live PostgreSQL server or execute the migration.

## Current verification scope

- TypeScript compilation: enabled with `npm run type-check`.
- Unit tests: Node's built-in test runner with TypeScript transpilation through the project's TypeScript dependency.
- Production build: Astro static build.
- Optional backend API: tested with a fake PostgreSQL pool; live database integration requires a configured `DATABASE_URL`.
- Dependency audit: `npm audit` should report zero known vulnerabilities for the lockfile.
- GitHub Pages build: set `BASE_PATH=/toolnest-api-lab`, run `npm run build`, and verify generated `dist/index.html` asset URLs use that prefix.
- Browser verification: transfer UI and testing workflow exercised with the integrated browser and mocked HTTP responses.
- Linting and automated browser tests: not configured yet.

Do not treat a successful build as evidence of browser-level interaction coverage.
