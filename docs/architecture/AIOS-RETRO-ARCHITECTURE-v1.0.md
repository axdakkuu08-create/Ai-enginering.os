# AIOS + RETRO Architecture Specification v1.0

**Status:** Architecture direction accepted; implementation not yet authorized by this document  
**Baseline branch:** `main` at `e030750f66120b15829eb1f39504370efe5cba1c`  
**Working branch:** `docs/aios-retro-architecture-v1`  
**Product direction:** One governed platform, two clients (Android + Web)

## 1. Executive decision

Build one product with two clients, not two separate products.

- **AIOS** is the operating foundation and governance authority. It owns identity-bound authorization, policy enforcement, approval gates, audit integrity, and shared data access.
- **RETRO AI Engineering** is the engineering intelligence and workspace experience. It coordinates projects, repositories, tasks, agents, code intelligence, security, CI, documentation, and engineering workflows.
- **Android** is a native Kotlin application and a first-class client.
- **Web** is a Next.js application and a first-class but optional-to-use client.
- Both clients use the same AIOS API, identity provider, authorization policy, and data model.

The clients are presentation and interaction layers. Neither is a security authority.

## 2. Goals and non-goals

### Goals

1. Deliver consistent project and engineering workflows on Android and Web.
2. Reuse the existing Clerk development application, Node API, Render service, and Neon database where verified.
3. Keep authorization in the backend and permissions in Neon.
4. Provide evidence-backed engineering workflows with explicit human approval for protected actions.
5. Keep the system modular, provider-neutral, mobile-friendly, and free-first.
6. Build incrementally with isolated branches, verifiable acceptance criteria, and no silent production changes.

### Non-goals for the initial release

- Replacing Clerk, Render, Neon, or the current Node API.
- Building two independent backends.
- Giving clients direct database access.
- Autonomous merge, release, or deployment.
- Running untrusted repository code inside the API or UI process.
- Requiring a paid model provider or paid infrastructure to complete the initial client foundations.
- Treating mock data as live project or agent activity.

## 3. Logical architecture

```mermaid
flowchart TB
  subgraph Clients
    A[Android - Kotlin / Compose]
    W[Web - Next.js / TypeScript]
  end
  A --> C[Shared API contracts]
  W --> C
  C --> API[AIOS API - Node.js on Render]
  API --> ID[Clerk identity verification]
  API --> POL[AIOS policy and authorization]
  POL --> DB[(Neon PostgreSQL)]
  API --> ORCH[RETRO orchestration services]
  ORCH --> CAP[Capability registry]
  CAP --> GH[GitHub integration]
  CAP --> MODEL[Provider-neutral model adapters]
  CAP --> WORK[Isolated execution workers]
  API --> AUD[Append-only audit and approval boundary]
  AUD --> DB
```

This is a target logical architecture. A box in the diagram is not evidence that the component is already implemented or deployed.

## 4. Component responsibilities

| Component | Owns | Must not own |
|---|---|---|
| Android client | Native navigation, forms, local presentation, safe read-only cache | Permission decisions, DB credentials, integration secrets |
| Web client | Browser workspace, administration views, responsive project workflows | Permission decisions, DB credentials, integration secrets |
| Clerk | User authentication and session lifecycle | AIOS project permissions or protected-operation approval |
| AIOS API | Token verification, request validation, authorization, application services | Unbounded agent execution or client-trusted permissions |
| AIOS policy layer | Permission checks, approval requirements, fail-closed decisions | Identity impersonation or self-approval |
| Neon | Authoritative application records and permission assignments | Direct client access |
| RETRO orchestrator | Bounded task coordination and evidence collection | Self-approval, unrestricted repository access, autonomous release |
| Capability registry | Tool, skill, plugin, and adapter metadata and lifecycle | Implicit permission escalation |
| GitHub adapter | Explicitly scoped repository operations | Broad user credentials or direct protected-branch writes |
| Model adapters | Provider-neutral request/response contracts | Silent provider selection or secret disclosure |
| Workers | Isolated, bounded build/test execution | Production secrets or unrestricted network egress |
| Audit service | Traceable, integrity-protected events | Ordinary application mutation of historical events |

## 5. Technology baseline

| Layer | Direction | Decision |
|---|---|---|
| Android | Kotlin + Jetpack Compose | Selected |
| Android authentication | Clerk Android SDK with native UI components | Selected for evaluation; exact SDK version pinned during implementation |
| Web | Next.js + TypeScript | Selected |
| Identity | Existing Clerk application | Retain |
| Backend | Existing Node.js API | Retain |
| Database | Existing Neon PostgreSQL | Retain |
| API hosting | Existing Render service | Retain |
| Repository integration | Governed GitHub adapter | Planned |
| AI providers | Provider-neutral adapters | Planned |
| Execution | Platform-isolated workers | Deferred until an execution requirement and platform are verified |

Do not add another backend, database, message broker, or hosting service without a demonstrated requirement and a separate cost/security review.

## 6. Client experience

### Android

- Native Kotlin and Jetpack Compose interface.
- Native navigation, touch targets, system back behavior, keyboard handling, and Android lifecycle integration.
- Native Clerk sign-in components or custom native screens backed by the Clerk Android SDK.
- Shared API models and consistent error states.
- Initial offline behavior limited to explicitly cached, read-only information.
- Every protected operation requires a live server authorization decision.

### Web

- Next.js and TypeScript.
- Responsive workspace for mobile browsers and larger screens.
- Same project/task data and backend permission rules as Android.
- Optional to use for daily work; retained for larger-screen workflows and administration.
- No privileged secrets in browser bundles.

### Cross-client parity

The essential project, task, activity, and approval-review workflows should be available on both clients. Advanced administration may be optimized for Web, but must still use the same server-side authorization.

## 7. Identity, authentication, and authorization

1. Clerk authenticates the human and issues a signed session token.
2. Each client obtains a current session token through its supported Clerk SDK.
3. The client sends the token as a Bearer token over TLS.
4. The API validates signature, issuer, audience, subject, session ID, time claims, and session state.
5. The API resolves AIOS permissions from Neon for the verified subject.
6. The API authorizes each protected operation independently.
7. The API records the actor and outcome for auditable operations.

**Permission source:** Neon, not frontend state, local cache, or JWT role/permission claims.

**Browser trust:** Continue exact allowed-origin and authorized-party checks for browser requests.

**Native trust:** Define and test a distinct native Bearer-token request policy. Clerk documents that the `azp` claim may be absent when the originating Origin is empty/null. The current staging verifier's authorized-party assumptions must therefore be reviewed before native integration. Do not remove authorized-party validation globally. If a native token contains `azp`, validate it according to the approved policy; if it is absent, accept only through the explicitly designed native Bearer path after all other JWT checks pass. A native bearer token authenticates the user session; it does not prove device integrity or attest that the caller is the genuine app.

**Authorization:** Backend-only. Any client-side permission display is a convenience, never an enforcement boundary.

## 8. Data ownership and domains

Neon is the authoritative shared application store. Logical domains:

- Identity references: Clerk subject IDs and account lifecycle references.
- Permissions: enabled AIOS permission assignments and grant provenance.
- Projects: project metadata, repository references, membership and status.
- Tasks: scope, plan, acceptance criteria, status, and ownership.
- Runs: agent/workflow identity, run status, timestamps, and correlation IDs.
- Evidence: test reports, review findings, build metadata, and artifact references.
- Approvals: requester, approver, status, proposal digest, base revision, expiry, and decision.
- Audit: append-only events, sequence, integrity metadata, and verification state.
- Integrations: provider identity, installation scope, and non-secret connection metadata.

Data rules:
- Clients never connect directly to Neon.
- Runtime database roles receive least privilege.
- Secrets and access tokens are not stored in ordinary application records.
- Audit payloads exclude credentials and unnecessary personal data.
- Retention, export, deletion, backup, and restore behavior must be documented before production data is onboarded.
- Offline cache is bounded, user-scoped, and read-only in the initial release.

## 9. API and integration boundaries

The API contract is specified separately in [API Contracts v1.0](API-CONTRACTS-v1.0.md).

All integrations are backend-mediated:
- GitHub credentials remain server-side and installation-scoped.
- Model-provider credentials remain server-side.
- Tool/plugin/skill execution is mediated by the capability registry and policy checks.
- Untrusted repository content and model output are data, not instructions that can change policy.
- Workers receive only task-scoped inputs and no production secrets.

Remote operations require bounded timeouts, bounded retries, rate limits, safe error handling, and correlation IDs. Writes that may be retried must use idempotency keys or an equivalent deduplication strategy.

## 10. Governance and approval boundary

Protected operations include, at minimum:
- Writing to protected repository branches.
- Merging pull requests.
- Deploying to protected environments.
- Changing production identity, database, or integration configuration.
- Granting or revoking privileged permissions.

Every protected request must identify:
- Human requester and intended approver.
- Operation and target.
- Repository/project and target environment where applicable.
- Exact proposal digest and base revision.
- Required evidence and policy result.
- Expiry and replay/idempotency behavior.

A new request starts pending. Pending and denied states block execution. Agent and reviewer verdicts are advisory. Agents cannot approve their own work. Re-check the exact proposal and authorization immediately before execution. A changed proposal invalidates prior approval.

## 11. Reliability, privacy, and observability

- Fail closed when identity, permission, policy, audit persistence, or required evidence is unavailable.
- Use bounded request and worker timeouts.
- Use bounded retries only for safe/idempotent operations.
- Apply rate limits to authentication and write endpoints.
- Redact secrets before logs or audit persistence.
- Record request IDs, actor IDs, target IDs, operation, outcome, and relevant revision references.
- Avoid logging session tokens, credentials, private repository content, or unnecessary personal information.
- Provide clear user-facing states for offline, expired session, denied permission, pending approval, and service failure.
- Backups and restore tests are required before production readiness.

## 12. Implementation phases

### Phase 0 — Baseline and security readiness
- Reconcile repository documentation with this dual-client architecture.
- Complete the API contract and native authentication design.
- Confirm which branch and commit represent the intended API baseline.
- Verify Render staging's actual Neon branch target without exposing credentials.
- Run the protected audit-read denial test with the current no-permission test subject.
- Record all current API and database limitations.

**Exit:** reviewed documents, verified branch/database facts, and evidence for the 401/403 authorization boundary.

### Phase 1 — Shared API foundation
- Stabilize versioned request/response contracts.
- Define project/task data ownership and migration plan.
- Standardize errors, pagination, idempotency, rate limits, and request tracing.
- Add contract and authorization tests.

**Exit:** contract tests pass against a disposable/isolated test database; no production migration.

### Phase 2 — Web client
- Build the Next.js workspace.
- Integrate the existing Clerk web session.
- Implement project, task, activity, and approval visibility.
- Replace demo data only where matching live API endpoints exist.
- Keep unsupported actions clearly disabled and labeled.

**Exit:** responsive web flows use staging APIs and cannot bypass backend permissions.

### Phase 3 — Android client
- Use the approved Android package name `com.retro.aios`; register it with Clerk only after explicit authorization for that live configuration change.
- Pin a verified Clerk Android SDK version.
- Implement native sign-in and session lifecycle.
- Implement shared API client, secure error handling, and read-only cache.
- Build project, task, activity, and approval views.

**Exit:** real-device authentication, token refresh, logout, expiry, and permission-denial tests pass.

### Phase 4 — Engineering integrations
- GitHub read-only inspection first.
- Repository, branch, commit, and pull-request views.
- CI/build evidence and traceable artifacts.
- Bounded code review and security findings.

**Exit:** all repository data is source-linked and scoped to the authorized installation.

### Phase 5 — Governed AI and workers
- Planner, implementer, reviewer, and tester roles.
- Capability registry and provider-neutral adapters.
- Platform-enforced worker isolation, resource limits, and deny-by-default network egress.

**Exit:** isolation and resource controls are demonstrated by platform tests, not just application-level interfaces.

### Phase 6 — Protected operations
- Approval lifecycle and proposal binding.
- Append-only audit integrity verification.
- Protected write/merge/deploy integrations only after separate authorization.

**Exit:** independent security review and explicit release approval.

### Phase 7 — Release readiness
- Android device compatibility and lifecycle tests.
- Web accessibility and responsive tests.
- Cross-client consistency.
- Security, backup/restore, observability, and cost review.

**Exit:** reviewed release evidence and separate human release authorization.

## 13. Acceptance tests

| Area | Required outcome |
|---|---|
| Valid session | API returns authenticated identity |
| Invalid/expired token | 401 |
| Missing permission | 403 |
| Forged client permission | No privilege elevation |
| Browser origin mismatch | Rejected |
| Native token with expected native claim behavior | Accepted only under explicit native policy |
| Native token with invalid issuer/audience/signature | Rejected |
| Session expiry/logout | Client clears authenticated state and requires sign-in |
| Permission revoked | Subsequent protected request is denied |
| Stale approval | Protected operation blocked |
| Agent self-approval | Rejected |
| Audit persistence unavailable | Protected operation blocked |
| Cross-client consistency | Same authorized records and status |
| Offline mode | No protected write is queued as if authorized |
| Worker resource limit | Job stops and records a bounded failure |
| Secret leakage | No secrets in client bundle, logs, or audit payload |

## 14. Known facts and unresolved decisions

Known from read-only inspection:
- Repository: `axdakkuu08-create/Ai-enginering.os`.
- `main` baseline at inspection: `e030750f66120b15829eb1f39504370efe5cba1c`.
- Existing Clerk application: AI Engineering OS development instance.
- Clerk Native API is enabled on that development instance.
- No Android package is currently registered on that instance.
- Existing Clerk session audience is `ai-engineering-os-api`.
- Current API staging authentication is browser-tested at `/v1/me`; a user with no permission returned HTTP 200 and an empty permission list.
- Current API code and its authentication remediation exist on a separate unmerged branch; this documentation branch intentionally starts from `main` and does not import that branch's code.

Unresolved:
- Android package name `com.retro.aios` is approved; final Gradle namespace alignment is to be confirmed during Android source setup.
- Exact stable Clerk Android SDK version at implementation time.
- Native token `azp` behavior for the selected native flow, verified using a real development session.
- Whether the current API branch is the approved implementation baseline.
- Actual Neon branch targeted by Render staging.
- Project/task schema and migration strategy.
- GitHub App installation scope.
- Worker platform and isolation evidence.
- Audit retention and backup policy.
- Production environment and rollout plan.

## 15. Approval boundaries

This specification approves the architectural direction only. It does not authorize:
- Clerk configuration changes or Android app registration.
- Neon migrations, permission grants, or production database changes.
- Render environment changes or deployments.
- GitHub App privileged permissions.
- Paid services or new billing.
- Merges, releases, or protected operations.

Each such action requires a separate, explicit authorization.

## 16. Official technical references

- [Clerk Android quickstart](https://clerk.com/docs/android/getting-started/quickstart)
- [Clerk Android authentication flows and session tokens](https://clerk.com/docs/android/reference/native-mobile/auth)
- [Clerk Android hosted authentication](https://clerk.com/docs/android/guides/account-portal/hosted-auth)
- [Clerk session token claims](https://clerk.com/docs/guides/sessions/session-tokens)
- [Clerk manual JWT verification](https://clerk.com/docs/guides/sessions/manual-jwt-verification)
- [Clerk authenticated requests](https://clerk.com/docs/guides/development/making-requests)
