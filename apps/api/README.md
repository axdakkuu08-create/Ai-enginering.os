# API configuration

The API validates Clerk session tokens server-side and derives application permissions
from the Neon database. JWT permission or role claims are never used for authorization.

## Required environment variables

- `CLERK_ISSUER`: exact HTTPS Clerk instance origin, without a trailing slash
  (for example, `https://your-instance.clerk.accounts.dev`).
- `CLERK_AUDIENCE`: the audience configured in the Clerk session token. The current
  AIOS development instance is configured with `ai-engineering-os-api`.
- `ALLOWED_ORIGINS`: comma-separated exact HTTPS browser origins used for CORS and
  Clerk's `azp` authorized-party validation. HTTP is accepted only for localhost
  development origins. Configure the actual deployed frontend origins only.
- `DATABASE_URL`: private Neon PostgreSQL connection string with TLS enabled.

Do not commit real values or paste secrets into issues, chat, source code, or logs.
The verifier uses the instance's public JWKS endpoint and does not require a Clerk
secret key. Do not configure production provider settings until the production
Clerk instance and dashboard origin have been verified.

## Authentication and trust boundary

The API loads signing keys from the Clerk issuer's `/.well-known/jwks.json`, accepts
RS256 session tokens only, and checks issuer, audience, Clerk user subject, session
ID, expiration and activation time claims, active session status when present, and
allow-listed `azp` authorized parties. RSA signing keys below 2048 bits are rejected.

JWKS responses are size-capped at 64 KiB. Requests are time-limited, cached for five
minutes, coalesced while in flight, and forced refreshes for unknown key IDs are
throttled to avoid remote-request
amplification. Key-discovery failures are treated as temporary service failures,
not as invalid user credentials.

For browser requests, the HTTP `Origin` must be allow-listed and must exactly match
the signed Clerk `azp` claim. The native Android path is selected only when the
request has no `Origin` and includes `x-aios-client: android-native`; this marker is
not app attestation, and the verified Clerk bearer remains the credential. Only
this explicit native path may omit `azp`; if `azp` is present it must still be
allow-listed. CORS preflight requests require an allow-listed origin.

After authentication, the API reads permissions from `app.aios_user_permissions`
using the verified Clerk subject ID. The backend and Neon database—not the token
or frontend—are the authorization authority. No token role or permission claims
are trusted.

## Local verification

Run the API authentication and policy-decision tests with:

```sh
npm run test:api
```

These tests exercise token verification, request-header parsing, scoped policy input validation, explicit-grant allow, and default-deny behavior. They do not
replace a live Clerk-to-Render integration test or independent Neon permission
and database-policy verification.


## RETRO policy decision endpoint (prepared, not deployed)

`POST /v1/policy/evaluate` authenticates the Clerk bearer token first and derives
`subjectId` only from the verified token. The request cannot choose an actor or
supply a role. The API evaluates an exact project/resource/action tuple against
`app.aios_resource_grants`, including `repository.connect` for registering a RETRO connection, requires every requested scope to be covered, and
returns a short-lived allow/deny decision. Missing, revoked, expired or
insufficient grants fail closed. Each result is appended to the hash-chained
`policy-decisions` audit stream in the same transaction.

The route requires migration `packages/core/sql/003-retro-resource-grants.sql`.
That migration is prepared for the isolated Neon staging test branch only and
has **not** been applied. The running staging service does not yet expose this
route. No environment variables, deployed service, or Neon branch were changed
by this feature branch.

Before connecting RETRO's frontend, add its exact HTTPS origin to the Render
staging API's `ALLOWED_ORIGINS`. The API checks both the HTTP Origin (when
present) and the signed Clerk `azp` claim. This environment change and any
subsequent deployment are separate approval-gated operations; neither has
been performed by this branch.
