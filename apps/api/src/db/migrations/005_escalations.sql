-- Escalation events table
CREATE TABLE IF NOT EXISTS escalation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  trigger VARCHAR(30) NOT NULL CHECK (trigger IN ('low_confidence', 'user_request', 'frustration_signal', 'manual')),
  destination VARCHAR(20) NOT NULL CHECK (destination IN ('webhook', 'email', 'zendesk')),
  payload_sent JSONB NOT NULL,
  response_received JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  resolved_at TIMESTAMP WITH TIME ZONE,
  success BOOLEAN,
  error_message TEXT
);

-- Escalation rules table
CREATE TABLE IF NOT EXISTS escalation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trigger VARCHAR(30) NOT NULL CHECK (trigger IN ('low_confidence', 'user_request', 'frustration_signal', 'manual')),
  confidence_threshold FLOAT,
  destination VARCHAR(20) NOT NULL CHECK (destination IN ('webhook', 'email', 'zendesk')),
  webhook_url TEXT,
  email_to TEXT,
  enabled BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, trigger)
);

-- Indexes
CREATE INDEX idx_escalation_events_session_id ON escalation_events(session_id);
CREATE INDEX idx_escalation_events_trigger ON escalation_events(trigger);
CREATE INDEX idx_escalation_events_created_at ON escalation_events(created_at DESC);

CREATE INDEX idx_escalation_rules_tenant_id ON escalation_rules(tenant_id);
CREATE INDEX idx_escalation_rules_enabled ON escalation_rules(enabled);
