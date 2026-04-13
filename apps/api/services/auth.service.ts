/**
 * Authentication Service
 * Handles tenant creation, API key management, and token generation
 */

import { query, transaction } from '../db/connection.js';
import { hashApiKey, generateApiKey, generateAccessToken } from '../utils/auth.js';
import { NotFoundError } from '../utils/errors.js';
import type { CreateTenantInput, TenantWithApiKey } from '../models/tenant.model.js';

/**
 * Create a new tenant with API key
 */
export async function createTenant(input: CreateTenantInput): Promise<TenantWithApiKey> {
  const apiKey = generateApiKey();
  const apiKeyHash = hashApiKey(apiKey);

  const result = await query(
    `INSERT INTO tenants (name, api_key_hash)
     VALUES ($1, $2)
     RETURNING id, name, created_at, updated_at`,
    [input.name, apiKeyHash]
  );

  const tenant = result.rows[0];

  return {
    ...tenant,
    api_key: apiKey,
  };
}

/**
 * Get tenant by ID
 */
export async function getTenantById(tenantId: string) {
  const result = await query(
    `SELECT id, name, created_at, updated_at
     FROM tenants
     WHERE id = $1`,
    [tenantId]
  );

  if (result.rows.length === 0) {
    throw new NotFoundError('Tenant', tenantId);
  }

  return result.rows[0];
}

/**
 * Get tenant by API key
 */
export async function getTenantByApiKey(apiKey: string) {
  const apiKeyHash = hashApiKey(apiKey);

  const result = await query(
    `SELECT id, name, created_at, updated_at
     FROM tenants
     WHERE api_key_hash = $1`,
    [apiKeyHash]
  );

  if (result.rows.length === 0) {
    throw new NotFoundError('Tenant');
  }

  return result.rows[0];
}

/**
 * Regenerate API key for a tenant
 */
export async function regenerateApiKey(tenantId: string): Promise<string> {
  const newApiKey = generateApiKey();
  const newApiKeyHash = hashApiKey(newApiKey);

  const result = await query(
    `UPDATE tenants
     SET api_key_hash = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id`,
    [newApiKeyHash, tenantId]
  );

  if (result.rows.length === 0) {
    throw new NotFoundError('Tenant', tenantId);
  }

  return newApiKey;
}

/**
 * Delete a tenant
 */
export async function deleteTenant(tenantId: string): Promise<void> {
  const result = await query(
    `DELETE FROM tenants WHERE id = $1 RETURNING id`,
    [tenantId]
  );

  if (result.rows.length === 0) {
    throw new NotFoundError('Tenant', tenantId);
  }
}

/**
 * List all tenants
 */
export async function listTenants(limit = 50, offset = 0) {
  const result = await query(
    `SELECT id, name, created_at, updated_at
     FROM tenants
     ORDER BY created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );

  return result.rows;
}

/**
 * Validate tenant credentials and generate access token
 */
export async function exchangeApiKeyForToken(apiKey: string): Promise<{
  accessToken: string;
  tenant: any;
}> {
  const tenant = await getTenantByApiKey(apiKey);

  const accessToken = generateAccessToken({
    tenantId: tenant.id,
    type: 'tenant',
  });

  return {
    accessToken,
    tenant,
  };
}
