/** Settings the server cannot run without (see .env.example). */
const REQUIRED = [
  'JWT_SECRET',
  'JWT_EMAIL_SECRET',
  'WEB_URL',
  // Encrypts the OAuth tokens stored in the database (SEC-CRYPTO)
  'TOKEN_ENC_KEY',
];

/**
 * Checks the environment at startup (ConfigModule `validate`): a missing secret stops the server
 * right away with a clear message, instead of failing at the first sign-up.
 */
export function validateEnv(env: Record<string, unknown>) {
  const missing = REQUIRED.filter(
    (key) => typeof env[key] !== 'string' || !env[key].trim(),
  );
  if (missing.length)
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Copy them from .env.example into .env`,
    );
  return env;
}
