import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Client } from 'pg';

export default async function globalSetup(): Promise<void> {
  const url =
    process.env.TEST_DATABASE_URL ??
    'postgresql://localhost:5433/fieldmap_test';
  const parsed = new URL(url);
  const database = decodeURIComponent(parsed.pathname.slice(1));
  const maintenanceUrl = new URL(url);
  maintenanceUrl.pathname = '/postgres';

  const maintenance = new Client({ connectionString: maintenanceUrl.toString() });
  await maintenance.connect();
  const existing = await maintenance.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [database],
  );
  if (existing.rowCount === 0) {
    await maintenance.query(`CREATE DATABASE "${database}"`);
  }
  await maintenance.end();

  const client = new Client({ connectionString: url });
  await client.connect();
  const root = resolve(process.cwd(), '../..');
  const migrationsDir = resolve(root, 'db/migrations');
  const migrations = readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();
  await client.query(readFileSync(resolve(root, 'db/reset.sql'), 'utf8'));
  for (const migration of migrations) {
    await client.query(readFileSync(resolve(migrationsDir, migration), 'utf8'));
  }
  await client.query(readFileSync(resolve(root, 'db/seed.sql'), 'utf8'));
  await client.end();
}
