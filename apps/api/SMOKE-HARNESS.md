# Isolated AIOS API smoke harness

Run with:

```sh
npm run test:api
```

The smoke harness starts the extracted API application on an ephemeral loopback port and injects:
- a deterministic test-token verifier,
- an in-memory SQL adapter with transaction snapshot/rollback behavior,
- one explicit allow grant and one no-grant identity.

It exercises the HTTP route for allow, deny, invalid bearer, audit append, and audit-write rollback. It performs no outbound network calls, does not read environment secrets, does not connect to Clerk or Neon, and does not deploy.

**Boundary:** these tests verify API route orchestration and transaction behavior against the in-memory adapter. They do not prove live Clerk JWT acceptance or PostgreSQL/Neon transaction behavior. Existing `auth.node.mjs` continues to verify Clerk JWT cryptography locally. A separate staging integration run is still required for real Clerk + Neon end-to-end evidence.
