# Roadmap

Stage order follows the product development brief.

| Stage | Name | Status |
|---|---|---|
| 0 | Repository audit | Existing repository reviewed; full historical requirement audit not independently re-run |
| 1–8 | Architecture, interface, HTTP, response, auth, local storage, collections, environments | Existing implementation is present; historical feature completeness is not asserted here |
| 9 | Testing engine | Implemented; automated checks and core browser flows pass |
| 10 | Import and export | Implemented; supported formats tested |
| 11 | Backend and PostgreSQL | Local-only API and schema implemented; UI sync and authenticated multi-user access deferred |
| 12 | Quality and security audit | NOT STARTED |
| 13 | Deployment | NOT STARTED |
| 14 | Final product audit | NOT STARTED |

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
