import test from "node:test";
import assert from "node:assert/strict";
import { createApiServer } from "./api-app.mjs";

const requestBody = (requestId) => ({
  requestId,
  projectId: "project-1",
  resourceType: "repository",
  resourceId: "repo-1",
  action: "repository.read",
  requestedScopes: ["contents:read"],
});

function createFakeSql({ failAuditInsert = false } = {}) {
  const state = {
    grants: [{
      grant_id: "grant-allow",
      subject_id: "user_allow",
      project_id: "project-1",
      resource_type: "repository",
      resource_id: "repo-1",
      action: "repository.read",
      scopes: ["contents:read", "metadata:read"],
      status: "ACTIVE",
      policy_version: "v1",
      version: 1,
      expires_at: "2027-01-01T00:00:00.000Z",
    }],
    head: { sequence: 0, last_hash: "0".repeat(64) },
    events: [],
    failAuditInsert,
  };

  const sql = async () => [];
  sql.unsafe = async (query, params = []) => {
    if (query.includes("aios_user_permissions")) return [];
    if (query.includes("FROM app.aios_audit_events")) return [...state.events].reverse().slice(0, params[1] ?? 50);
    throw new Error("Unexpected non-transaction SQL in smoke harness: " + query);
  };
  sql.begin = async (callback) => {
    const snapshot = structuredClone({ head: state.head, events: state.events });
    const tx = {
      unsafe: async (query, params = []) => {
        if (query.includes("pg_advisory_xact_lock")) return [];
        if (query.includes("FROM app.aios_audit_heads")) return [structuredClone(state.head)];
        if (query.includes("FROM app.aios_resource_grants")) {
          const [subject, project, type, resource, action, scopes] = params;
          return state.grants.filter((grant) =>
            grant.subject_id === subject && grant.project_id === project &&
            grant.resource_type === type && grant.resource_id === resource &&
            grant.action === action && grant.status === "ACTIVE" &&
            scopes.every((scope) => grant.scopes.includes(scope)) &&
            (!grant.expires_at || Date.parse(grant.expires_at) > Date.now())
          ).map(({ subject_id, project_id, resource_type, resource_id, action: ignoredAction, ...grant }) => grant);
        }
        if (query.includes("UPDATE app.aios_audit_heads")) {
          state.head = { sequence: params[1], last_hash: params[2] };
          return [];
        }
        if (query.includes("INSERT INTO app.aios_audit_events")) {
          if (state.failAuditInsert) throw new Error("Injected audit insert failure");
          state.events.push({
            stream_id: params[0], sequence: params[1], event_id: params[2],
            previous_hash: params[3], event_hash: params[4], event_json: JSON.parse(params[5]),
          });
          return [];
        }
        throw new Error("Unexpected transaction SQL in smoke harness: " + query);
      },
    };
    try {
      return await callback(tx);
    } catch (error) {
      state.head = snapshot.head;
      state.events = snapshot.events;
      throw error;
    }
  };
  return { sql, state };
}

async function withServer(t, options = {}) {
  const { sql, state } = createFakeSql(options);
  const identities = {
    "test-allow": { subjectId: "user_allow", sessionId: "sess_allow", authorizedParty: null },
    "test-deny": { subjectId: "user_deny", sessionId: "sess_deny", authorizedParty: null },
  };
  const verifier = {
    async verifyToken(token) {
      if (!identities[token]) throw new Error("Invalid bearer token");
      return identities[token];
    },
  };
  const server = createApiServer({ verifier, sql, allowedOrigins: ["https://test.example"] });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return { baseUrl: "http://127.0.0.1:" + server.address().port, state };
}

async function evaluate(baseUrl, token, body) {
  return fetch(baseUrl + "/v1/policy/evaluate", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token,
      "content-type": "application/json",
      "x-aios-client": "android-native",
    },
    body: JSON.stringify(body),
  });
}

test("authenticated allow request returns allow for an explicit matching grant", async (t) => {
  const { baseUrl } = await withServer(t);
  const response = await evaluate(baseUrl, "test-allow", requestBody("allow-1"));
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.policyDecision.decision, "allow");
  assert.equal(payload.policyDecision.reasonCode, "EXPLICIT_ALLOW");
});

test("authenticated deny request defaults to deny without a grant", async (t) => {
  const { baseUrl } = await withServer(t);
  const response = await evaluate(baseUrl, "test-deny", requestBody("deny-1"));
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.policyDecision.decision, "deny");
  assert.equal(payload.policyDecision.reasonCode, "DEFAULT_DENY");
});

test("invalid bearer token is rejected before policy evaluation", async (t) => {
  const { baseUrl, state } = await withServer(t);
  const response = await evaluate(baseUrl, "not-a-valid-token", requestBody("invalid-1"));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Invalid bearer token" });
  assert.equal(state.events.length, 0);
  assert.equal(state.head.sequence, 0);
});

test("successful policy decision appends a sequenced audit event", async (t) => {
  const { baseUrl, state } = await withServer(t);
  const response = await evaluate(baseUrl, "test-allow", requestBody("audit-1"));
  assert.equal(response.status, 200);
  assert.equal(state.events.length, 1);
  assert.equal(state.events[0].stream_id, "policy-decisions");
  assert.equal(state.events[0].sequence, 1);
  assert.equal(state.events[0].event_json.decision, "allow");
  assert.equal(state.head.sequence, 1);
  assert.equal(state.head.last_hash, state.events[0].event_hash);
});

test("audit failure rolls back the head and event in the same transaction", async (t) => {
  const { baseUrl, state } = await withServer(t, { failAuditInsert: true });
  const response = await evaluate(baseUrl, "test-allow", requestBody("rollback-1"));
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: "Internal server error" });
  assert.equal(state.events.length, 0);
  assert.equal(state.head.sequence, 0);
  assert.equal(state.head.last_hash, "0".repeat(64));
});
