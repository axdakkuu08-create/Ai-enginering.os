-- Prepared for isolated AIOS staging validation only.
-- Do not apply to the default Neon branch or production without explicit approval.
BEGIN;

CREATE TABLE IF NOT EXISTS app.aios_resource_grants (
  grant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id text NOT NULL,
  project_id text NOT NULL,
  resource_type text NOT NULL CHECK (
    resource_type IN ('project', 'repository', 'analysis_job', 'capability', 'artifact')
  ),
  resource_id text NOT NULL,
  action text NOT NULL CHECK (
    action IN (
      'project.read',
      'repository.read',
      'repository.connect',
      'analysis.submit',
      'analysis.read',
      'capability.invoke',
      'artifact.read'
    )
  ),
  scopes text[] NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  policy_version text NOT NULL,
  granted_by text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
  CONSTRAINT aios_resource_grants_subject_nonempty CHECK (length(trim(subject_id)) > 0),
  CONSTRAINT aios_resource_grants_project_nonempty CHECK (length(trim(project_id)) > 0),
  CONSTRAINT aios_resource_grants_resource_nonempty CHECK (length(trim(resource_id)) > 0),
  CONSTRAINT aios_resource_grants_policy_nonempty CHECK (length(trim(policy_version)) > 0),
  CONSTRAINT aios_resource_grants_granted_by_nonempty CHECK (length(trim(granted_by)) > 0),
  CONSTRAINT aios_resource_grants_scopes_count CHECK (cardinality(scopes) BETWEEN 1 AND 20),
  CONSTRAINT aios_resource_grants_expiry CHECK (expires_at IS NULL OR expires_at > granted_at),
  CONSTRAINT aios_resource_grants_revocation CHECK (
    (status = 'ACTIVE' AND revoked_at IS NULL) OR
    (status = 'REVOKED' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS aios_resource_grants_lookup_idx
  ON app.aios_resource_grants
    (subject_id, project_id, resource_type, resource_id, action, granted_at DESC)
  WHERE status = 'ACTIVE';

REVOKE ALL ON TABLE app.aios_resource_grants FROM PUBLIC;
REVOKE ALL ON TABLE app.aios_resource_grants FROM ai_engineering_os_app;
GRANT SELECT ON TABLE app.aios_resource_grants TO ai_engineering_os_app;

INSERT INTO app.aios_audit_heads(stream_id, sequence, last_hash)
VALUES ('policy-decisions', 0, repeat('0', 64))
ON CONFLICT (stream_id) DO NOTHING;

COMMIT;
