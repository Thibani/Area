import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Points the e2e tests at a dedicated database whose name ends with "_test":
 * they wipe the tables they use. CI provides DATABASE_URL for it. Locally,
 * the root .env gives the credentials and the database name gets a "_test"
 * suffix, so development data is never touched.
 */
export function applyTestEnv(env: NodeJS.ProcessEnv): void {
  // Tests encrypt throwaway tokens: any valid key will do
  env.TOKEN_ENC_KEY ??= '0'.repeat(64);
  if (env.DATABASE_URL) {
    return;
  }
  const rootEnv = join(__dirname, '..', '..', '.env');
  if (existsSync(rootEnv)) {
    // Not process.loadEnvFile(): inside Jest it writes to the real process
    // environment, which the test files (sandboxed copy) do not see
    const values = parseEnv(readFileSync(rootEnv, 'utf8'));
    for (const [key, value] of Object.entries(values)) {
      env[key] ??= value;
    }
  }
  const db = env.POSTGRES_DB ?? 'area';
  env.POSTGRES_DB = db.endsWith('_test') ? db : `${db}_test`;
}
