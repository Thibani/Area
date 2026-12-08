import { join } from 'node:path';
import type { DataSourceOptions } from 'typeorm';

// Compiled code (dist/) loads .js files only: matching .ts there would also
// pick up the emitted .d.ts declaration files.
const ext = __filename.endsWith('.ts') ? 'ts' : 'js';

/**
 * Connection URL: DATABASE_URL when set (Docker Compose builds it),
 * otherwise built from the POSTGRES_* variables of .env for local work.
 */
export function databaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  const user = encodeURIComponent(process.env.POSTGRES_USER ?? 'area');
  const password = encodeURIComponent(
    process.env.POSTGRES_PASSWORD ?? 'change-me',
  );
  const host = process.env.POSTGRES_HOST ?? 'localhost';
  const port = process.env.POSTGRES_PORT ?? '5432';
  const db = process.env.POSTGRES_DB ?? 'area';
  return `postgres://${user}:${password}@${host}:${port}/${db}`;
}

/** Options shared by the NestJS app and the TypeORM CLI. */
export function databaseOptions(): DataSourceOptions {
  return {
    type: 'postgres',
    url: databaseUrl(),
    // The schema only changes through migrations, never auto-sync (data loss risk)
    synchronize: false,
    migrations: [join(__dirname, 'migrations', `*.${ext}`)],
    migrationsTableName: 'migrations',
    // UUIDs come from gen_random_uuid(), built into PostgreSQL 13+: no extension
    // to install, so the app never needs the right to create extensions
    uuidExtension: 'pgcrypto',
    installExtensions: false,
  };
}
