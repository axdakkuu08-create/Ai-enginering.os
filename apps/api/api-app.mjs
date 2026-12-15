import { createServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { ClerkKeyDiscoveryError, bearerFromRequest, isNativeBearerRequest } from "./clerk-auth.mjs";
import { evaluateResourceGrant, validatePolicyEvaluationInput } from "./policy-decision.mjs";

const maxBody = 16_384;

function send(response, status, body, origin) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    ...(origin ? { "access-control-allow-origin": origin, "vary": "Origin", "access-control-allow-headers": "Authorization, Content-Type, X-AIOS-Client", "access-control-allow-methods": "GET, POST, OPTIONS" } : {}),
  });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  const declaredLength = Number(request.headers["content-length"] || 0);
  if (declaredLength > maxBody) throw Object.assign(new Error("Request body too large"), { status: 413 });
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > maxBody) throw Object.assign(new Error("Request body too large"), { status: 413 });
    chunks.push(chunk);
  }
  if (total === 0) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Malformed JSON request body"), { status: 400 }); }
}

async function appendAudit(tx, streamId, event) {
  await tx.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [streamId]);
  const heads = await tx.unsafe("SELECT sequence, last_hash FROM app.aios_audit_heads WHERE stream_id = $1 FOR UPDATE", [streamId]);
  const previous = heads[0] ?? { sequence: 0, last_hash: "0".repeat(64) };
  const sequence = Number(previous.sequence) + 1;
  const eventId = randomUUID();
  const payload = { ...event, eventId, streamId, sequence, occurredAt: new Date().toISOString() };
  const eventHash = createHash("sha256").update(String(previous.last_hash).trim() + JSON.stringify(payload)).digest("hex");
  if (!heads.length) throw new Error("Audit stream is not initialized");
  await tx.unsafe("UPDATE app.aios_audit_heads SET sequence = $2, last_hash = $3 WHERE stream_id = $1", [streamId, sequence, eventHash]);
  await tx.unsafe("INSERT INTO app.aios_audit_events(stream_id, sequence, event_id, previous_hash, event_hash, event_json) VALUES ($1, $2, $3, $4, $5, $6::jsonb)", [streamId, sequence, eventId, String(previous.last_hash).trim(), eventHash, JSON.stringify(payload)]);
  return payload;
}

export function createApiServer({ verifier, sql, allowedOrigins }) {
  if (!verifier || !sql || !Array.isArray(allowedOrigins) || allowedOrigins.length === 0) {
    throw new TypeError("verifier, sql and allowedOrigins are required");
  }

  async function authenticate(request) {
    const origin = request.headers.origin;
    if (origin !== undefined && (typeof origin !== "string" || !allowedOrigins.includes(origin))) {
      throw Object.assign(new Error("Origin is not allowed"), { status: 403 });
    }
    const nativeBearer = isNativeBearerRequest(request);
    let identity;
    try {
      identity = await verifier.verifyToken(bearerFromRequest(request), { allowMissingAzp: nativeBearer });
    } catch (error) {
      if (error instanceof ClerkKeyDiscoveryError) {
        throw Object.assign(new Error("Authentication service temporarily unavailable"), { status: 503 });
      }
      throw Object.assign(new Error("Invalid bearer token"), { status: 401 });
    }
    if (origin && origin !== identity.authorizedParty) {
      throw Object.assign(new Error("Request origin does not match the authenticated Clerk party"), { status: 403 });
    }
    const rows = await sql.unsafe("SELECT permission FROM app.aios_user_permissions WHERE subject_id = $1 AND enabled = true", [identity.subjectId]);
    return { ...identity, permissions: rows.map((row) => row.permission) };
  }

  const server = createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (request.method === "OPTIONS") {
      if (typeof origin !== "string" || !allowedOrigins.includes(origin)) return send(response, 403, { error: "Origin not allowed" });
      response.writeHead(204, { "access-control-allow-origin": origin, "access-control-allow-headers": "Authorization, Content-Type, X-AIOS-Client", "access-control-allow-methods": "GET, POST, OPTIONS", "vary": "Origin" });
      return response.end();
    }
    const url = new URL(request.url, "http://localhost");
    try {
      if (request.method === "GET" && url.pathname === "/healthz") return send(response, 200, { status: "ok", service: "aios-api", mode: "staging" }, origin && allowedOrigins.includes(origin) ? origin : undefined);
      if (request.method === "GET" && url.pathname === "/readyz") {
        await sql`SELECT 1`;
        return send(response, 200, { status: "ready", database: "connected" }, origin && allowedOrigins.includes(origin) ? origin : undefined);
      }
      if (url.pathname.startsWith("/v1/")) {
        const identity = await authenticate(request);
        if (request.method === "GET" && url.pathname === "/v1/me") return send(response, 200, { subject: identity.subjectId, permissions: identity.permissions }, origin);
        if (request.method === "POST" && url.pathname === "/v1/policy/evaluate") {
          if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers["content-type"] || ""))) return send(response, 415, { error: "Content-Type must be application/json" }, origin);
          const body = await readBody(request);
          let policyRequest;
          try { policyRequest = validatePolicyEvaluationInput(body); }
          catch { return send(response, 400, { error: "Invalid policy evaluation request" }, origin); }
          const decision = await sql.begin(async (tx) => {
            const grants = await tx.unsafe(
              "SELECT grant_id::text AS grant_id, scopes, status, policy_version, version, expires_at FROM app.aios_resource_grants WHERE subject_id = $1 AND project_id = $2 AND resource_type = $3 AND resource_id = $4 AND action = $5 AND status = 'ACTIVE' AND scopes @> $6::text[] AND (expires_at IS NULL OR expires_at > now()) ORDER BY granted_at DESC, grant_id DESC LIMIT 1",
              [identity.subjectId, policyRequest.projectId, policyRequest.resourceType, policyRequest.resourceId, policyRequest.action, policyRequest.requestedScopes]
            );
            const result = evaluateResourceGrant({ request: policyRequest, subjectId: identity.subjectId, grant: grants[0] ?? null });
            await appendAudit(tx, "policy-decisions", {
              type: "policy.decision", actor: identity.subjectId, requestId: policyRequest.requestId,
              projectId: policyRequest.projectId, resourceType: policyRequest.resourceType, resourceId: policyRequest.resourceId,
              action: policyRequest.action, requestedScopes: policyRequest.requestedScopes,
              decision: result.decision, reasonCode: result.reasonCode, policyRef: result.policyRef
            });
            return result;
          });
          return send(response, 200, { policyDecision: decision }, origin);
        }
        const auditMatch = url.pathname.match(/^\/v1\/audit\/([A-Za-z0-9._:-]{1,128})$/);
        if (request.method === "GET" && auditMatch) {
          if (!identity.permissions.includes("audit:read")) throw Object.assign(new Error("Insufficient permission"), { status: 403 });
          const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);
          const rows = await sql.unsafe("SELECT sequence, event_id, previous_hash, event_hash, event_json FROM app.aios_audit_events WHERE stream_id = $1 ORDER BY sequence DESC LIMIT $2", [auditMatch[1], limit]);
          return send(response, 200, { events: rows }, origin);
        }
        const approvalMatch = url.pathname.match(/^\\/v1\\/approvals\\/([A-Za-z0-9._:-]{1,128})\\/decision$/);
        if (request.method === "POST" && approvalMatch) {
          if (!identity.permissions.includes("approval:write")) throw Object.assign(new Error("Insufficient permission"), { status: 403 });
          if (!/^application\\/json(?:\\s*;|$)/i.test(String(request.headers["content-type"] || ""))) {
            return send(response, 415, { error: "Content-Type must be application/json" }, origin);
          }
          const body = await readBody(request);
          if (!body || typeof body !== "object" || Array.isArray(body) || !["APPROVED", "DENIED"].includes(body.status) || typeof body.proposalDigest !== "string" || typeof body.baseRevision !== "string") {
            return send(response, 400, { error: "Invalid approval decision payload" }, origin);
          }
          const result = await sql.begin(async (tx) => {
            const gates = await tx.unsafe("SELECT gate_id, task_id, requested_by, status, proposal_digest, base_revision FROM app.aios_approval_gates WHERE gate_id = $1 FOR UPDATE", [approvalMatch[1]]);
            const gate = gates[0];
            if (!gate) throw Object.assign(new Error("Approval gate not found"), { status: 404 });
            if (gate.requested_by === identity.subjectId) throw Object.assign(new Error("Self-approval is forbidden"), { status: 403 });
            if (gate.status !== "PENDING" || gate.proposal_digest !== body.proposalDigest || gate.base_revision !== body.baseRevision) {
              throw Object.assign(new Error("Approval is stale or already decided"), { status: 409 });
            }
            const decidedAt = new Date();
            const expiresAt = new Date(decidedAt.getTime() + 60 * 60 * 1000);
            const updated = await tx.unsafe("UPDATE app.aios_approval_gates SET status = $2, authorized_by = $3, decided_at = $4, expires_at = $5, version = version + 1 WHERE gate_id = $1 AND status = 'PENDING' RETURNING gate_id, status, authorized_by, decided_at, expires_at, version", [gate.gate_id, body.status, identity.subjectId, decidedAt, expiresAt]);
            await appendAudit(tx, "approvals", { type: "approval.decision", actor: identity.subjectId, gateId: gate.gate_id, taskId: gate.task_id, decision: body.status, proposalDigest: body.proposalDigest, baseRevision: body.baseRevision });
            return updated[0];
          });
          return send(response, 200, { approval: result }, origin);
        }
        return send(response, 404, { error: "Route not found" }, origin);
      }
      return send(response, 404, { error: "Route not found" });
    } catch (error) {
      const status = Number(error?.status) || 500;
      if (status === 500) console.error(JSON.stringify({ event: "request_failed", path: url.pathname, name: error?.name || "Error" }));
      return send(response, status, { error: status === 500 ? "Internal server error" : error.message }, origin && allowedOrigins.includes(origin) ? origin : undefined);
    }
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 12_000;
  server.keepAliveTimeout = 5_000;
  return server;
}
