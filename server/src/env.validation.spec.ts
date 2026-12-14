import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const env = { JWT_SECRET: 'a', JWT_EMAIL_SECRET: 'b', WEB_URL: 'http://web' };

  it('accepts a complete environment', () => {
    expect(validateEnv(env)).toBe(env);
  });

  it('names every missing or empty variable', () => {
    expect(() =>
      validateEnv({ ...env, JWT_SECRET: '', WEB_URL: undefined }),
    ).toThrow('Missing environment variables: JWT_SECRET, WEB_URL');
  });
});
