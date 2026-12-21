import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const env = {
    JWT_SECRET: 'a',
    JWT_EMAIL_SECRET: 'b',
    WEB_URL: 'http://web',
    TOKEN_ENC_KEY: 'c'.repeat(64),
  };

  it('accepts a complete environment', () => {
    expect(validateEnv(env)).toBe(env);
  });

  it('names every missing or empty variable', () => {
    expect(() =>
      validateEnv({ ...env, JWT_SECRET: '', WEB_URL: undefined }),
    ).toThrow('Missing environment variables: JWT_SECRET, WEB_URL');
  });

  describe('Google sign-in (optional)', () => {
    const google = {
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:8080/auth/google/callback',
    };

    it('starts without any Google setting', () => {
      expect(validateEnv(env)).toBe(env);
    });

    it('accepts all Google settings', () => {
      const full = { ...env, ...google };
      expect(validateEnv(full)).toBe(full);
    });

    it('refuses a partial Google configuration and names what is missing', () => {
      expect(() =>
        validateEnv({ ...env, ...google, GOOGLE_CLIENT_SECRET: ' ' }),
      ).toThrow(
        'Google sign-in is partly configured, missing: GOOGLE_CLIENT_SECRET',
      );
    });
  });
});
