import { Client } from 'pg';
import { databaseUrl } from '../src/database/database.options';
import { applyTestEnv } from './test-env';

/**
 * Runs once before the e2e tests: checks PostgreSQL is reachable and creates
 * the test database if it does not exist yet, so no manual step is needed.
 */
export default async function globalSetup(): Promise<void> {
  applyTestEnv(process.env);
  const url = new URL(databaseUrl());
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run: database "${name}" is not a test database (*_test)`,
    );
  }

  // CREATE DATABASE cannot target the database we are connected to
  url.pathname = '/postgres';
  const client = new Client({ connectionString: url.toString() });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Cannot reach PostgreSQL at ${url.hostname}:${url.port || 5432} ` +
        `(${connectionErrorReason(error)}). Is it running? ` +
        '(docker compose up -d db, and the port/credentials in the root .env)',
      { cause: error },
    );
  }
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (!rowCount) {
      // Identifiers cannot be query parameters; the name was checked above
      await client.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
    }
  } finally {
    await client.end();
  }
}

/**
 * A readable reason for a connection error. On Windows, "localhost" tries
 * both IPv6 and IPv4 and fails with an AggregateError whose message is empty.
 */
function connectionErrorReason(error: unknown): string {
  const errors =
    error instanceof AggregateError ? (error.errors as unknown[]) : [error];
  return errors
    .map((e) => {
      const { code, message } = e as { code?: string; message?: string };
      return code ?? message ?? String(e);
    })
    .join(', ');
}
