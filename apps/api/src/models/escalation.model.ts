/**
 * Escalation Event Model
 * Represents escalation events triggered during sessions
 */

export type EscalationTrigger = 'low_confidence' | 'user_request' | 'frustration_signal' | 'manual';
export type EscalationDestination = 'webhook' | 'email' | 'zendesk';

export interface EscalationEvent {
  id: string;
  session_id: string;
  trigger: EscalationTrigger;
  destination: EscalationDestination;
  payload_sent: Record<string, any>;
  response_received?: Record<string, any>;
  created_at: Date;
  resolved_at?: Date;
  success?: boolean;
  error_message?: string;
}

export interface CreateEscalationInput {
  session_id: string;
  trigger: EscalationTrigger;
  destination: EscalationDestination;
  payload_sent: Record<string, any>;
}

export interface EscalationRule {
  id: string;
  tenant_id: string;
  trigger: EscalationTrigger;
  confidence_threshold?: number;
  destination: EscalationDestination;
  webhook_url?: string;
  email_to?: string;
  enabled: boolean;
  created_at: Date;
}

export interface EscalationConfig {
  confidence_threshold: number;
  destination: EscalationDestination;
  webhook_url?: string;
  email_to?: string;
}
