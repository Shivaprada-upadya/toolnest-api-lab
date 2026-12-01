# Testing

## Automated checks

Run:

```sh
npm run type-check
npm test
npm run build
```

The assertion-engine tests verify successful and failing status/time/body/header/content-type checks, array paths, malformed assertions, non-JSON responses, and blocked prototype traversal. Import/export tests cover Postman/native conversion, OpenAPI JSON import, cURL round-trips, invalid input, shell-syntax rejection, and secret redaction.

## Current verification scope

- TypeScript compilation: enabled with `npm run type-check`.
- Unit tests: Node's built-in test runner with TypeScript transpilation through the project's TypeScript dependency.
- Production build: Astro static build.
- Browser verification: transfer UI and testing workflow exercised with the integrated browser and mocked HTTP responses.
- Linting and automated browser tests: not configured yet.

Do not treat a successful build as evidence of browser-level interaction coverage.
