-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ended_at TIMESTAMP WITH TIME ZONE,
  mode VARCHAR(10) NOT NULL CHECK (mode IN ('voice', 'text')),
  resolved BOOLEAN DEFAULT FALSE,
  escalated BOOLEAN DEFAULT FALSE,
  metadata JSONB
);

-- Indexes
CREATE INDEX idx_sessions_tenant_id ON sessions(tenant_id);
CREATE INDEX idx_sessions_started_at ON sessions(started_at DESC);
CREATE INDEX idx_sessions_mode ON sessions(mode);
CREATE INDEX idx_sessions_resolved ON sessions(resolved);
CREATE INDEX idx_sessions_escalated ON sessions(escalated);
