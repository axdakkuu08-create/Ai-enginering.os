# AIOS API Contracts v1.0

**Status:** Proposed contract baseline; only the routes explicitly marked Existing are implemented in the inspected staging API.  
**Related:** [AIOS + RETRO Architecture v1.0](AIOS-RETRO-ARCHITECTURE-v1.0.md)

## 1. Contract principles

- Android and Web use the same HTTPS API.
- The backend is the sole authorization authority.
- The client sends a Clerk session token as `Authorization: Bearer <token>`.
- Never accept client-supplied user IDs, permission lists, roles, or approval authority as proof.
- All request bodies are schema-validated and size-limited.
- Collection endpoints use bounded pagination.
- Writes use idempotency keys where retrying could otherwise duplicate effects.
- Every response includes a request/correlation identifier once that middleware is implemented.
- Errors are explicit; clients must not infer success from a timeout or optimistic UI state.
- New endpoints are additive; existing response shapes must not change without a versioned compatibility decision.

## 2. Common transport rules

**Base path:** `/v1`  
**Transport:** HTTPS only outside local development.  
**Content type:** `application/json` for JSON request bodies.  
**Authentication:** Bearer session token for all `/v1/*` routes. Browser requests retain strict Origin + signed `azp` matching. Native Android requests omit Origin and send `X-AIOS-Client: android-native`; the server permits absent `azp` only on that explicit path, while any present `azp` must remain allow-listed.  
**Cache policy:** Private user-specific responses use `Cache-Control: no-store` unless a reviewed endpoint-specific policy says otherwise.

### Standard status codes

| Status | Meaning | Client behavior |
|---|---|---|
| 200 | Successful read or update | Render returned server state |
| 201 | Resource created | Render returned resource |
| 204 | Successful operation with no body | Treat as completed only after response |
| 400 | Invalid request | Show field-safe validation feedback |
| 401 | Missing, expired, or invalid authentication | Clear stale auth state and reauthenticate |
| 403 | Authenticated but not authorized | Show access denied; do not retry automatically |
| 404 | Resource absent or intentionally concealed | Show not found |
| 409 | Conflict, stale revision, or idempotency conflict | Refresh server state; do not replay blindly |
| 413 | Payload too large | Ask user to reduce the payload |
| 415 | Unsupported content type | Correct request format |
| 422 | Schema/business validation failure | Show safe validation feedback |
| 429 | Rate limit | Respect bounded Retry-After |
| 500 | Unexpected server failure | Show generic error and request ID |
| 503 | Required dependency unavailable | Fail closed; retry only when safe |

### Proposed error shape for new endpoints

```json
{
  "error": {
    "code": "permission_denied",
    "message": "You do not have access to this operation.",
    "requestId": "req_example"
  }
}
```

This is a proposed shape for new endpoints. Existing routes currently return a simpler `{ "error": "..." }` body; do not silently break existing clients.

## 3. Existing staging endpoints

These routes were verified by source inspection in the current authentication-remediation branch. They are not all verified against the actual Render database target.

### GET /healthz

- Authentication: none.
- Purpose: process health.
- Current response: `{ "status": "ok", "service": "aios-api", "mode": "staging" }`.
- Does not prove database readiness or user authorization.

### GET /readyz

- Authentication: none.
- Purpose: checks that the API can execute a database query.
- Current response: `{ "status": "ready", "database": "connected" }`.
- Does not identify which Neon branch is connected.

### GET /v1/me

- Authentication: required.
- Permission required: none beyond valid identity.
- Purpose: return the authenticated Clerk subject and current enabled AIOS permissions.
- Current response:

```json
{
  "subject": "user_example",
  "permissions": []
}
```

- Permissions are loaded by the backend from Neon for the verified Clerk subject.
- JWT permission or role claims are not trusted.

### GET /v1/audit/{streamId}

- Authentication: required.
- Required permission: `audit:read`.
- Purpose: read a bounded page of audit events for the named stream.
- Expected denial for a valid user without `audit:read`: HTTP 403.
- This route is the next read-only authorization test. Use only a known, non-sensitive stream identifier. Do not test approval decision writes as part of a denial check.

### POST /v1/approvals/{gateId}/decision

- Authentication: required.
- Required permission: `approval:write`.
- Body requires `status` (`APPROVED` or `DENIED`), `proposalDigest`, and `baseRevision`.
- Existing checks include requester self-approval rejection, pending-state enforcement, and proposal/base-revision matching.
- This is a state-changing route. Do not use it for connectivity or negative authorization smoke tests.

## 4. Proposed resource contracts (not implemented)

The following endpoint families are design proposals. They must not be presented in clients as live until implemented and tested.

### Projects

| Method | Route | Purpose | Permission |
|---|---|---|---|
| GET | `/v1/projects` | List projects visible to the actor | `projects:read` |
| POST | `/v1/projects` | Create a project | `projects:write` |
| GET | `/v1/projects/{projectId}` | Read one project | `projects:read` |
| PATCH | `/v1/projects/{projectId}` | Update permitted metadata | `projects:write` |
| GET | `/v1/projects/{projectId}/repositories` | List linked repositories | `repositories:read` |

### Tasks

| Method | Route | Purpose | Permission |
|---|---|---|---|
| GET | `/v1/projects/{projectId}/tasks` | List project tasks | `tasks:read` |
| POST | `/v1/projects/{projectId}/tasks` | Create a task | `tasks:write` |
| GET | `/v1/tasks/{taskId}` | Read a task | `tasks:read` |
| PATCH | `/v1/tasks/{taskId}` | Update allowed task fields | `tasks:write` |
| POST | `/v1/tasks/{taskId}/plans` | Submit a plan proposal | `tasks:plan` |

### Runs and evidence

| Method | Route | Purpose | Permission |
|---|---|---|---|
| POST | `/v1/tasks/{taskId}/runs` | Request a bounded run | `runs:create` |
| GET | `/v1/runs/{runId}` | Read run status | `runs:read` |
| GET | `/v1/runs/{runId}/evidence` | Read run evidence | `evidence:read` |
| GET | `/v1/projects/{projectId}/activity` | Read project activity | `activity:read` |

### Approvals

| Method | Route | Purpose | Permission |
|---|---|---|---|
| GET | `/v1/approvals` | List approval requests visible to actor | `approval:read` |
| GET | `/v1/approvals/{gateId}` | Read approval details | `approval:read` |
| POST | `/v1/approvals/{gateId}/decision` | Existing decision route; retain strict proposal binding | `approval:write` |

Permission names above are proposed AIOS permission identifiers, not claims that matching Neon grants currently exist.

## 5. Resource shape conventions

Proposed project representation:

```json
{
  "id": "prj_example",
  "name": "Example project",
  "description": null,
  "status": "active",
  "repositoryCount": 1,
  "createdAt": "2026-12-05T00:00:00Z",
  "updatedAt": "2026-12-05T00:00:00Z"
}
```

Proposed task representation:

```json
{
  "id": "task_example",
  "projectId": "prj_example",
  "title": "Document API contract",
  "status": "planned",
  "priority": "normal",
  "acceptanceCriteria": [],
  "createdAt": "2026-12-05T00:00:00Z",
  "updatedAt": "2026-12-05T00:00:00Z"
}
```

These examples are illustrative schemas, not existing database rows.

## 6. Pagination and filtering

New collection endpoints should use cursor pagination:

```json
{
  "items": [],
  "page": {
    "nextCursor": null,
    "hasMore": false
  }
}
```

- Default page size: 25.
- Maximum page size: 100.
- Validate cursors server-side and bind them to the relevant query scope.
- Filtering and sorting fields must be allow-listed.
- Never accept raw SQL fragments or arbitrary column names from clients.

## 7. Write safety and idempotency

- Mutating requests should accept an `Idempotency-Key` header.
- The backend stores the key with actor, route, payload digest, and result for a documented retention window.
- Reuse of the same key with a different payload returns 409.
- Retries are bounded and only allowed for operations with defined idempotent behavior.
- Protected operations re-check permissions, approval status, proposal digest, and base revision immediately before execution.
- No client optimistic update is treated as final until the backend confirms the result.

## 8. Cross-client behavior

Android and Web must:
- Use the same route, schema, and permission semantics.
- Render the same server-authoritative status.
- Distinguish loading, empty, offline, expired session, denied, conflict, and dependency-unavailable states.
- Never expose controls as executable when the backend capability is unavailable.
- Avoid storing long-lived bearer tokens in ordinary app preferences or browser local storage.
- Avoid sending secrets, tokens, or raw private repository contents to analytics.
- The `X-AIOS-Client` header is a client-path selector, not app attestation or proof of device integrity.

## 9. Contract test matrix

| Test | Expected result |
|---|---|
| Missing bearer token on /v1/me | 401 |
| Invalid/expired token | 401 |
| Valid token with no AIOS permissions on /v1/me | 200 with empty permissions |
| Same user on audit stream without audit:read | 403 |
| Forged permission in client payload | No elevation |
| Invalid project/task identifier | 400 or 404 per route policy |
| Stale task revision | 409 |
| Repeated idempotency key, same payload | Same recorded outcome |
| Repeated idempotency key, different payload | 409 |
| Oversized request | 413 |
| Invalid JSON content type | 415 |
| Rate limit exceeded | 429 |
| Neon unavailable for protected authorization | Fail closed; no protected action |
| Audit write unavailable for protected operation | Fail closed |

## 10. Implementation order

1. Verify the existing auth and database target.
2. Add API contract tests for existing routes.
3. Design the project/task schema and migration plan on an isolated test database.
4. Implement read-only project endpoints first.
5. Implement task reads and writes with idempotency and revision checks.
6. Add run/evidence visibility.
7. Add approval listing and review flows.
8. Add integrations only after their permission and audit contracts pass.

No database migration, permission grant, deployment, or production change is authorized by this contract.
