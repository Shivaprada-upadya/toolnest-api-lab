# Roadmap

Stage order follows the product development brief.

| Stage | Name | Status |
|---|---|---|
| 0 | Repository audit | Existing repository reviewed; full historical requirement audit not independently re-run |
| 1–8 | Architecture, interface, HTTP, response, auth, local storage, collections, environments | Existing implementation is present; historical feature completeness is not asserted here |
| 9 | Testing engine | Implemented; automated checks and core browser flows pass |
| 10 | Import and export | Implemented; supported formats tested |
| 11 | Backend and PostgreSQL | Local-only API and schema implemented; UI sync and authenticated multi-user access deferred |
| 12 | Quality and security audit | Dependency CVEs remediated; focused CWE source review completed |
| 13 | Deployment | Static GitHub Pages workflow and base-path support implemented; publication requires repository Pages configuration |
| 14 | Final product audit | Local checks passed; GitHub Pages publication is blocked on repository Pages configuration |

## Stage 10 scope and limitations

- Validated Postman collection import and export.
- cURL import and export.
- OpenAPI JSON import for supported 3.0/3.1 operations.
- Safe validation and user-visible errors for unsupported or invalid documents.

OpenAPI YAML and external `$ref` resolution remain unsupported.

## Stage 11 scope and limitations

- Optional local PostgreSQL API for collection and environment records.
- Idempotent schema migration and database health endpoint.
- Service binds to loopback and restricts browser origins; it has no authentication.

The existing UI still uses IndexedDB and does not sync to this API. Do not expose the service outside the local machine. Multi-user access, identity integration, and cloud synchronization require a separate authenticated design.

## Stage 12 scope and results

- Dependency CVEs were scanned with the GitHub Security Advisories assessment and `npm audit`; both final scans report zero known findings.
- The vulnerable Astro/Vite build chain was upgraded to patched releases, including required major versions. Node.js `>=22.23.4` is now required.
- Manual CWE review covered path traversal, command injection, cross-site scripting, and SQL injection. No confirmed instances were found in the reviewed paths.

## Stage 13 scope and limitations

- GitHub Actions builds and publishes the static frontend on `main` pushes or manual dispatch; action versions are pinned to immutable commit SHAs.
- Astro base-path support is configured from the GitHub Pages output and verified with a project-site build.
- The workflow publishes only `dist/`. The loopback-only PostgreSQL API is excluded. The initial workflow run did not complete because GitHub Pages is not enabled/configured for the repository.

## Stage 14 audit results

- Type-check, all 13 automated tests, production build, and `npm audit --audit-level=low` passed using Node.js 22.23.4.
- The build on the default Node.js 22.14.0 failed because it is below the declared `>=22.23.4` engine requirement; rerunning with the supported runtime passed.
- The GitHub Actions run for commit `36d90e9` failed at `actions/configure-pages` because Pages is not enabled/configured. No deployment occurred; enable the Pages source as GitHub Actions to unblock publication.
- Stages 0–8 historical completeness was not re-audited. Live PostgreSQL integration, backend/UI sync, multi-user authentication, linting, and automated browser testing remain unverified or out of scope.
