/**
 * Database Migration Runner
 */

import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { query, transaction } from './connection.js';

interface MigrationRecord {
  name: string;
  applied_at: Date;
}

const MIGRATIONS_TABLE = 'schema_migrations';

/**
 * Ensure the migrations tracking table exists
 */
async function ensureMigrationsTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `);
}

/**
 * Get list of applied migrations
 */
async function getAppliedMigrations(): Promise<Set<string>> {
  const result = await query<MigrationRecord>(
    `SELECT name FROM ${MIGRATIONS_TABLE} ORDER BY name`
  );
  return new Set(result.rows.map((row) => row.name));
}

/**
 * Get migration files from the migrations directory
 */
async function getMigrationFiles(): Promise<string[]> {
  const migrationsDir = join(process.cwd(), 'src', 'db', 'migrations');
  const files = await readdir(migrationsDir);
  return files
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

/**
 * Read migration file content
 */
async function readMigrationFile(filename: string): Promise<string> {
  const migrationsDir = join(process.cwd(), 'src', 'db', 'migrations');
  const content = await readFile(join(migrationsDir, filename), 'utf-8');
  return content;
}

/**
 * Apply a single migration
 */
async function applyMigration(
  filename: string,
  sql: string
): Promise<void> {
  await transaction(async (client) => {
    // Execute the migration SQL
    await client.query(sql);
    // Record the migration
    await client.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (name) VALUES ($1)`,
      [filename]
    );
  });
  console.log(`✓ Applied migration: ${filename}`);
}

/**
 * Run all pending migrations
 */
export async function runMigrations(): Promise<void> {
  console.log('Starting database migrations...');

  await ensureMigrationsTable();
  const applied = await getAppliedMigrations();
  const files = await getMigrationFiles();

  const pending = files.filter((f) => !applied.has(f));

  if (pending.length === 0) {
    console.log('No pending migrations. Database is up to date.');
    return;
  }

  console.log(`Found ${pending.length} pending migration(s)`);

  for (const file of pending) {
    const sql = await readMigrationFile(file);
    await applyMigration(file, sql);
  }

  console.log('Migrations completed successfully!');
}

/**
 * Get migration status
 */
export async function getMigrationStatus(): Promise<{
  applied: string[];
  pending: string[];
}> {
  await ensureMigrationsTable();
  const applied = await getAppliedMigrations();
  const files = await getMigrationFiles();

  const pending = files.filter((f) => !applied.has(f));

  return {
    applied: Array.from(applied).sort(),
    pending,
  };
}

/**
 * Run migrations CLI
 */
export async function runMigrationsCLI(): Promise<void> {
  const command = process.argv[2];

  switch (command) {
    case 'status':
      const status = await getMigrationStatus();
      console.log('Applied migrations:', status.applied.length);
      status.applied.forEach((m) => console.log(`  ✓ ${m}`));
      console.log('Pending migrations:', status.pending.length);
      status.pending.forEach((m) => console.log(`  ○ ${m}`));
      break;

    case 'migrate':
    default:
      await runMigrations();
      break;
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrationsCLI().catch((error) => {
    console.error('Migration error:', error);
    process.exit(1);
  });
}
