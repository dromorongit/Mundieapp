-- Recreate sessions table to store hashed session tokens instead of plain IDs.
DROP TABLE IF EXISTS sessions CASCADE;

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Rate limiting stored in Postgres (no Redis at this stage).
CREATE TABLE rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL,
  action TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX rate_limits_key_action_idx ON rate_limits(key, action);

-- Verification fields (email_verified, phone_verified) are behind feature flags
-- (ENABLE_EMAIL_VERIFICATION / ENABLE_PHONE_VERIFICATION) and are OFF by default.
-- No verification flow is built yet; see CLAUDE.md auth requirements.
