import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateResourceGrant, validatePolicyEvaluationInput } from './policy-decision.mjs'

const request = validatePolicyEvaluationInput({
  requestId: 'retro-req-1',
  projectId: 'project-1',
  resourceType: 'repository',
  resourceId: 'repo-1',
  action: 'repository.read',
  requestedScopes: ['contents:read']
})

const grant = {
  grant_id: 'grant-1',
  policy_version: 'v1',
  version: 3,
  status: 'ACTIVE',
  scopes: ['contents:read', 'metadata:read'],
  expires_at: '2027-01-01T00:00:00.000Z'
}

test('validates a scoped repository read request', () => {
  assert.equal(request.resourceType, 'repository')
  assert.equal(request.action, 'repository.read')
})

test('validates a repository connection request', () => {
  const connectionRequest = validatePolicyEvaluationInput({
    requestId: 'retro-connect-1',
    projectId: 'project-1',
    resourceType: 'repository',
    resourceId: 'repo-1',
    action: 'repository.connect',
    requestedScopes: ['contents:read', 'metadata:read', 'connection:create']
  })
  assert.equal(connectionRequest.action, 'repository.connect')
  assert.equal(connectionRequest.resourceType, 'repository')
})

test('rejects action/resource-type mismatches', () => {
  assert.throws(() => validatePolicyEvaluationInput({
    requestId: 'req-2',
    projectId: 'project-1',
    resourceType: 'project',
    resourceId: 'repo-1',
    action: 'repository.read',
    requestedScopes: ['contents:read']
  }))
})

test('rejects caller-supplied actor or unsupported fields', () => {
  assert.throws(() => validatePolicyEvaluationInput({
    requestId: 'req-4',
    subjectId: 'spoofed-user',
    projectId: 'project-1',
    resourceType: 'repository',
    resourceId: 'repo-1',
    action: 'repository.read',
    requestedScopes: ['contents:read']
  }))
})

test('rejects duplicate or empty scopes', () => {
  assert.throws(() => validatePolicyEvaluationInput({
    requestId: 'req-3',
    projectId: 'project-1',
    resourceType: 'repository',
    resourceId: 'repo-1',
    action: 'repository.read',
    requestedScopes: ['contents:read', 'contents:read']
  }))
})

test('rejects malformed, empty, whitespace, and oversized scope entries', () => {
  for (const requestedScopes of [
    [''],
    [' '],
    ['contents:read', 'bad scope'],
    ['contents:read', 'bad/scope'],
    ['x'.repeat(129)],
    ['contents:read', 'contents:read']
  ]) {
    assert.throws(() => validatePolicyEvaluationInput({
      requestId: 'req-invalid-scope',
      projectId: 'project-1',
      resourceType: 'repository',
      resourceId: 'repo-1',
      action: 'repository.read',
      requestedScopes
    }))
  }
})

test('allows only an active grant with every requested scope', () => {
  const decision = evaluateResourceGrant({
    request,
    subjectId: 'user_verified_by_clerk',
    grant,
    now: Date.parse('2026-12-06T12:00:00.000Z')
  })
  assert.equal(decision.decision, 'allow')
  assert.equal(decision.requestId, request.requestId)
  assert.equal(decision.policyRef, 'aios-resource-grant:v1:v3:grant-1')
  assert.equal(decision.resourceId, 'repo-1')
})

test('defaults to deny when no grant exists', () => {
  const decision = evaluateResourceGrant({
    request,
    subjectId: 'user_verified_by_clerk',
    grant: null,
    now: Date.parse('2026-12-06T12:00:00.000Z')
  })
  assert.equal(decision.decision, 'deny')
  assert.equal(decision.reasonCode, 'DEFAULT_DENY')
})

test('denies insufficient scopes and expired grants', () => {
  const insufficient = evaluateResourceGrant({
    request,
    subjectId: 'user_verified_by_clerk',
    grant: { ...grant, scopes: ['metadata:read'] },
    now: Date.parse('2026-12-06T12:00:00.000Z')
  })
  assert.equal(insufficient.decision, 'deny')

  const expired = evaluateResourceGrant({
    request,
    subjectId: 'user_verified_by_clerk',
    grant: { ...grant, expires_at: '2026-12-01T00:00:00.000Z' },
    now: Date.parse('2026-12-06T12:00:00.000Z')
  })
  assert.equal(expired.decision, 'deny')
})
