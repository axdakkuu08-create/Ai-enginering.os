-- Prepared for isolated AIOS staging validation only.
-- Do not apply to the default Neon branch or production without explicit approval.
-- Migration history is written in the same transaction as the schema change.
BEGIN;

CREATE SCHEMA IF NOT EXISTS app;

CREATE TABLE IF NOT EXISTS app.aios_schema_migrations (
  migration_id text PRIMARY KEY,
  description text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE app.aios_schema_migrations FROM PUBLIC;

CREATE OR REPLACE FUNCTION app.aios_valid_resource_scopes(scopes_value text[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT scopes_value IS NOT NULL
    AND cardinality(scopes_value) BETWEEN 1 AND 20
    AND array_position(scopes_value, NULL) IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(scopes_value) AS item(scope)
      WHERE item.scope !~ '^[A-Za-z0-9._:-]{1,128}$'
    )
    AND cardinality(scopes_value) = (
      SELECT count(DISTINCT item.scope)
      FROM unnest(scopes_value) AS item(scope)
    )
$$;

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
  CONSTRAINT aios_resource_grants_expiry CHECK (expires_at IS NULL OR expires_at > granted_at),
  CONSTRAINT aios_resource_grants_revocation CHECK (
    (status = 'ACTIVE' AND revoked_at IS NULL) OR
    (status = 'REVOKED' AND revoked_at IS NOT NULL)
  )
);

-- Replace the original count-only check as well as hardening an existing
-- pre-ledger installation. Invalid pre-existing rows make this migration fail.
ALTER TABLE app.aios_resource_grants
  DROP CONSTRAINT IF EXISTS aios_resource_grants_scopes_count;
ALTER TABLE app.aios_resource_grants
  DROP CONSTRAINT IF EXISTS aios_resource_grants_scopes_valid;
ALTER TABLE app.aios_resource_grants
  ADD CONSTRAINT aios_resource_grants_scopes_valid
  CHECK (app.aios_valid_resource_scopes(scopes));

CREATE INDEX IF NOT EXISTS aios_resource_grants_lookup_idx
  ON app.aios_resource_grants
    (subject_id, project_id, resource_type, resource_id, action, granted_at DESC, grant_id DESC)
  WHERE status = 'ACTIVE';

REVOKE ALL ON TABLE app.aios_resource_grants FROM PUBLIC;
REVOKE ALL ON TABLE app.aios_resource_grants FROM ai_engineering_os_app;
GRANT SELECT ON TABLE app.aios_resource_grants TO ai_engineering_os_app;

INSERT INTO app.aios_audit_heads(stream_id, sequence, last_hash)
VALUES ('policy-decisions', 0, repeat('0', 64))
ON CONFLICT (stream_id) DO NOTHING;

INSERT INTO app.aios_schema_migrations (migration_id, description)
VALUES (
  '003-retro-resource-grants',
  'RETRO scoped resource grants, scope validation, deterministic lookup, and policy audit stream'
)
ON CONFLICT (migration_id) DO NOTHING;

COMMIT;
