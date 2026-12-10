const ACTION_RESOURCE_TYPES = Object.freeze({
  'project.read': 'project',
  'repository.read': 'repository',
  'repository.connect': 'repository',
  'analysis.submit': 'project',
  'analysis.read': 'analysis_job',
  'capability.invoke': 'capability',
  'artifact.read': 'artifact'
})

const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/
const IDENTIFIER = /^[A-Za-z0-9._:/-]{1,256}$/
const SCOPE = /^[A-Za-z0-9._:-]{1,128}$/

function nonEmptyString(value, pattern, maxLength) {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxLength &&
    value.trim() === value &&
    pattern.test(value)
}

export function validatePolicyEvaluationInput(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Policy request must be an object')
  }

  const allowedKeys = new Set(['requestId', 'projectId', 'resourceType', 'resourceId', 'action', 'requestedScopes'])
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new TypeError('Policy request contains unsupported fields')
  }

  const { requestId, projectId, resourceType, resourceId, action, requestedScopes } = value
  if (!nonEmptyString(requestId, REQUEST_ID, 128)) {
    throw new TypeError('Invalid policy request ID')
  }
  if (!nonEmptyString(projectId, IDENTIFIER, 128)) {
    throw new TypeError('Invalid project ID')
  }
  if (!nonEmptyString(resourceId, IDENTIFIER, 256)) {
    throw new TypeError('Invalid resource ID')
  }
  if (typeof action !== 'string' || !Object.hasOwn(ACTION_RESOURCE_TYPES, action)) {
    throw new TypeError('Unsupported policy action')
  }
  if (resourceType !== ACTION_RESOURCE_TYPES[action]) {
    throw new TypeError('Resource type does not match policy action')
  }
  if (!Array.isArray(requestedScopes) ||
      requestedScopes.length < 1 ||
      requestedScopes.length > 20 ||
      !requestedScopes.every((scope) => nonEmptyString(scope, SCOPE, 128)) ||
      new Set(requestedScopes).size !== requestedScopes.length) {
    throw new TypeError('Requested scopes must be a unique list of 1 to 20 valid scopes')
  }
  if ((action === 'project.read' || action === 'analysis.submit') && resourceId !== projectId) {
    throw new TypeError('Project-scoped action must target its project')
  }

  return Object.freeze({
    requestId,
    projectId,
    resourceType,
    resourceId,
    action,
    requestedScopes: Object.freeze([...requestedScopes])
  })
}

/**
 * The caller must supply a grant loaded by the trusted server from the exact
 * subject/project/resource/action tuple. No subject ID is accepted from input.
 */
export function evaluateResourceGrant({ request, subjectId, grant, now = Date.now() }) {
  if (!nonEmptyString(subjectId, IDENTIFIER, 256)) {
    throw new TypeError('Verified subject ID is required')
  }

  const evaluatedAt = new Date(now).toISOString()
  if (!grant || !Array.isArray(grant.scopes)) {
    return Object.freeze({
      decision: 'deny',
      requestId: request.requestId,
      subjectId,
      projectId: request.projectId,
      action: request.action,
      resourceType: request.resourceType,
      resourceId: request.resourceId,
      requestedScopes: [...request.requestedScopes],
      policyRef: 'default-deny',
      reasonCode: 'DEFAULT_DENY',
      evaluatedAt,
      expiresAt: new Date(now + 10_000).toISOString()
    })
  }

  const grantExpiry = grant.expires_at == null ? Number.POSITIVE_INFINITY : Date.parse(grant.expires_at)
  const active = grant.status === 'ACTIVE' &&
    (grant.expires_at == null || Number.isFinite(grantExpiry) && grantExpiry > now)
  const scopeMatch = request.requestedScopes.every((scope) => grant.scopes.includes(scope))

  if (!active || !scopeMatch) {
    return Object.freeze({
      decision: 'deny',
      requestId: request.requestId,
      subjectId,
      projectId: request.projectId,
      action: request.action,
      resourceType: request.resourceType,
      resourceId: request.resourceId,
      requestedScopes: [...request.requestedScopes],
      policyRef: 'default-deny',
      reasonCode: 'DEFAULT_DENY',
      evaluatedAt,
      expiresAt: new Date(now + 10_000).toISOString()
    })
  }

  const expiresAt = Math.min(
    now + 30_000,
    Number.isFinite(grantExpiry) ? grantExpiry : Number.POSITIVE_INFINITY
  )
  return Object.freeze({
    decision: 'allow',
    requestId: request.requestId,
    subjectId,
    projectId: request.projectId,
    action: request.action,
    resourceType: request.resourceType,
    resourceId: request.resourceId,
    requestedScopes: [...request.requestedScopes],
    policyRef: `aios-resource-grant:${grant.policy_version}:v${grant.version}:${grant.grant_id}`,
    reasonCode: 'EXPLICIT_ALLOW',
    evaluatedAt,
    expiresAt: new Date(expiresAt).toISOString()
  })
}
