import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { TokenCipher } from './token-cipher';

const key = () => randomBytes(32).toString('base64');
// Only these values: ConfigService would also read process.env
const cipherWith = (env: Record<string, string>) =>
  new TokenCipher({
    get: (key: string) => env[key],
  } as unknown as ConfigService);

describe('TokenCipher', () => {
  const KEY = key();

  it('decrypts what it encrypted', () => {
    const cipher = cipherWith({ TOKEN_ENC_KEY: KEY });
    expect(cipher.decrypt(cipher.encrypt('gho_secret-token'))).toBe(
      'gho_secret-token',
    );
  });

  it('never stores the token in clear, and never twice the same way', () => {
    const cipher = cipherWith({ TOKEN_ENC_KEY: KEY });
    const a = cipher.encrypt('gho_secret-token');
    const b = cipher.encrypt('gho_secret-token');
    expect(a).not.toContain('gho_secret-token');
    expect(a).not.toBe(b); // random IV
    expect(a.startsWith('k1:')).toBe(true);
  });

  it('fails with the wrong key', () => {
    const stored = cipherWith({ TOKEN_ENC_KEY: KEY }).encrypt('token');
    expect(() =>
      cipherWith({ TOKEN_ENC_KEY: key() }).decrypt(stored),
    ).toThrow();
  });

  it('detects a modified ciphertext', () => {
    const cipher = cipherWith({ TOKEN_ENC_KEY: KEY });
    const [id, iv, tag, data] = cipher.encrypt('token').split(':');
    const flipped = Buffer.from(data, 'base64');
    flipped[0] ^= 1;
    expect(() =>
      cipher.decrypt([id, iv, tag, flipped.toString('base64')].join(':')),
    ).toThrow();
  });

  it('still decrypts values written before a key rotation', () => {
    const old = cipherWith({ TOKEN_ENC_KEY: KEY }).encrypt('token');
    const rotated = cipherWith({
      TOKEN_ENC_KEY: key(),
      TOKEN_ENC_KEY_ID: 'k2',
      TOKEN_ENC_OLD_KEYS: `k1:${KEY}`,
    });
    expect(rotated.decrypt(old)).toBe('token');
    expect(rotated.isStale(old)).toBe(true);
    expect(rotated.isStale(rotated.encrypt('token'))).toBe(false);
  });

  it('refuses a key that is not 256 bits of base64', () => {
    expect(() => cipherWith({ TOKEN_ENC_KEY: 'change-me' })).toThrow(
      /32 random bytes/,
    );
    expect(() => cipherWith({})).toThrow(/TOKEN_ENC_KEY/);
  });
});
