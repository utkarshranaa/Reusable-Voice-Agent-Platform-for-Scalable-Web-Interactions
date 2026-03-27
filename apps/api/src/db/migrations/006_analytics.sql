-- Intent tracking table (aggregated stats)
CREATE TABLE IF NOT EXISTS intent_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  intent VARCHAR(100) NOT NULL,
  date DATE NOT NULL,
  count INTEGER DEFAULT 0,
  avg_confidence FLOAT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, intent, date)
);

-- Indexes
CREATE INDEX idx_intent_stats_tenant_date ON intent_stats(tenant_id, date DESC);
CREATE INDEX idx_intent_stats_intent ON intent_stats(intent);

-- Daily analytics table
CREATE TABLE IF NOT EXISTS daily_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  total_sessions INTEGER DEFAULT 0,
  voice_sessions INTEGER DEFAULT 0,
  text_sessions INTEGER DEFAULT 0,
  resolved_sessions INTEGER DEFAULT 0,
  escalated_sessions INTEGER DEFAULT 0,
  total_messages INTEGER DEFAULT 0,
  avg_session_duration_seconds INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(tenant_id, date)
);

-- Indexes
CREATE INDEX idx_daily_analytics_tenant_date ON daily_analytics(tenant_id, date DESC);
