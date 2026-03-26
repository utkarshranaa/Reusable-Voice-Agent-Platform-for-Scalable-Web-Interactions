/**
 * Tenant Model
 * Represents a tenant/organization in the multi-tenant system
 */

export interface Tenant {
  id: string;
  name: string;
  api_key_hash: string;
  created_at: Date;
  updated_at: Date;
}

export interface CreateTenantInput {
  name: string;
  api_key: string;
}

export interface UpdateTenantInput {
  name?: string;
}

export interface TenantWithApiKey extends Tenant {
  api_key: string;
}
