BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username varchar(30) NOT NULL UNIQUE,
  email varchar(254) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name varchar(50) NOT NULL,
  bio text,
  birth_date date NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'unverified',
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (char_length(username) BETWEEN 3 AND 30),
  CHECK (username ~ '^[a-z0-9_]+$'),
  CHECK (birth_date <= current_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin ON users ((true)) WHERE is_admin;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme varchar(30) NOT NULL DEFAULT 'malam_mimpi',
  locale varchar(2) NOT NULL DEFAULT 'id',
  font_size integer NOT NULL DEFAULT 16,
  CHECK (locale IN ('id', 'en')),
  CHECK (font_size BETWEEN 14 AND 24)
);

CREATE TABLE IF NOT EXISTS guardian_consents (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  guardian_name varchar(100) NOT NULL,
  guardian_email varchar(254) NOT NULL,
  verified_at timestamptz
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash bytea PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  CHECK (expires_at > created_at)
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash bytea PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose varchar(30) NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE IF NOT EXISTS user_totp (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret_enc bytea NOT NULL,
  enabled_at timestamptz
);

CREATE TABLE IF NOT EXISTS recovery_codes (
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash bytea NOT NULL,
  used_at timestamptz,
  PRIMARY KEY (user_id, code_hash)
);

CREATE TABLE IF NOT EXISTS user_keys (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  wrapped_key bytea NOT NULL,
  recovery_wrapped_key bytea NOT NULL
);

CREATE TABLE IF NOT EXISTS reserved_usernames (
  username varchar(30) PRIMARY KEY,
  release_at timestamptz
);

CREATE TABLE IF NOT EXISTS permissions (
  code varchar(10) PRIMARY KEY,
  module varchar(30) NOT NULL,
  name_id text NOT NULL,
  name_en text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  lock_state varchar(20) NOT NULL DEFAULT 'editable',
  CHECK (lock_state IN ('editable', 'always_on', 'always_off'))
);

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code varchar(10) NOT NULL REFERENCES permissions(code),
  PRIMARY KEY (user_id, code)
);

CREATE TABLE IF NOT EXISTS role_templates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS role_template_permissions (
  role_id bigint NOT NULL REFERENCES role_templates(id) ON DELETE CASCADE,
  code varchar(10) NOT NULL REFERENCES permissions(code),
  PRIMARY KEY (role_id, code)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id bigint NOT NULL REFERENCES role_templates(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS actor_identities (
  actor_ref uuid PRIMARY KEY,
  user_id bigint UNIQUE REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS deleted_actors (
  actor_ref uuid PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS actions (
  code varchar(20) PRIMARY KEY,
  category varchar(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_chain (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entry_hash bytea NOT NULL UNIQUE,
  prev_hash bytea
);

CREATE TABLE IF NOT EXISTS audit_entries (
  seq bigint PRIMARY KEY REFERENCES audit_chain(seq) ON DELETE RESTRICT,
  at timestamptz NOT NULL DEFAULT now(),
  actor_ref uuid NOT NULL,
  action_code varchar(20) NOT NULL REFERENCES actions(code),
  target_type varchar(40) NOT NULL,
  target_id text,
  success boolean NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_contexts (
  seq bigint PRIMARY KEY REFERENCES audit_entries(seq) ON DELETE RESTRICT,
  ip inet,
  device text
);

CREATE TABLE IF NOT EXISTS policies (
  code varchar(30),
  version integer,
  locale varchar(2),
  body text NOT NULL,
  published_at timestamptz,
  PRIMARY KEY (code, version, locale),
  CHECK (locale IN ('id', 'en'))
);

CREATE TABLE IF NOT EXISTS policy_acceptances (
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code varchar(30) NOT NULL,
  version integer NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, code, version)
);

CREATE OR REPLACE FUNCTION enforce_locked_permissions() RETURNS trigger AS $$
DECLARE
  permission_lock text;
BEGIN
  SELECT lock_state INTO permission_lock
  FROM permissions
  WHERE code = COALESCE(NEW.code, OLD.code);

  IF TG_OP = 'INSERT' THEN
    IF permission_lock = 'always_off' THEN
      RAISE EXCEPTION 'locked permission cannot be enabled';
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF permission_lock = 'always_on' THEN
      RAISE EXCEPTION 'locked permission cannot be disabled';
    END IF;
  ELSE
    IF permission_lock <> 'editable' THEN
      RAISE EXCEPTION 'locked permission cannot be changed';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_locked_permission_insert ON user_permissions;
CREATE TRIGGER enforce_locked_permission_insert
BEFORE INSERT OR DELETE OR UPDATE ON user_permissions
FOR EACH ROW EXECUTE FUNCTION enforce_locked_permissions();

COMMIT;
