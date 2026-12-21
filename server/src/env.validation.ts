/** Settings the server cannot run without (see .env.example). */
const REQUIRED = ['JWT_SECRET', 'JWT_EMAIL_SECRET', 'WEB_URL', 'TOKEN_ENC_KEY'];

/**
 * Optional features: each one is off when none of its settings are given, but a feature
 * configured by half is a mistake, refused at startup like a missing secret.
 */
const ALL_OR_NONE: Record<string, string[]> = {
  'Google sign-in': [
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_REDIRECT_URI',
  ],
};

const isSet = (value: unknown) => typeof value === 'string' && !!value.trim();

/**
 * Checks the environment at startup (ConfigModule `validate`): a missing secret stops the server
 * right away with a clear message, instead of failing at the first sign-up.
 */
export function validateEnv(env: Record<string, unknown>) {
  const missing = REQUIRED.filter((key) => !isSet(env[key]));
  if (missing.length)
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Copy them from .env.example into .env`,
    );

  for (const [feature, keys] of Object.entries(ALL_OR_NONE)) {
    const unset = keys.filter((key) => !isSet(env[key]));
    if (unset.length && unset.length < keys.length)
      throw new Error(
        `${feature} is partly configured, missing: ${unset.join(', ')}. Set all of ${keys.join(', ')} or none`,
      );
  }
  return env;
}
