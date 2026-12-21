import { ConfigService } from '@nestjs/config';
import { TokenCryptoService } from './token-crypto.service';

const KEY = 'a'.repeat(64);
const OTHER_KEY = 'b'.repeat(64);

function service(key: string | undefined) {
  return new TokenCryptoService(new ConfigService({ TOKEN_ENC_KEY: key }));
}

describe('TokenCryptoService', () => {
  const crypto = service(KEY);

  it('decrypts what it encrypted', () => {
    const token = 'gho_16C7e42F292c6912E7710c838347Ae178B4a';
    expect(crypto.decrypt(crypto.encrypt(token))).toBe(token);
  });

  it('never stores the token in clear', () => {
    const token = 'gho_secret-token';
    const stored = crypto.encrypt(token);
    expect(stored).not.toContain(token);
    expect(stored.split('.')).toHaveLength(4);
  });

  it('gives a different value each time (random IV)', () => {
    expect(crypto.encrypt('same')).not.toBe(crypto.encrypt('same'));
  });

  it('refuses a value encrypted with another key', () => {
    const stored = service(OTHER_KEY).encrypt('token');
    expect(() => crypto.decrypt(stored)).toThrow('another key');
  });

  it('refuses a value changed in the database', () => {
    const [keyId, iv, tag, data] = crypto.encrypt('token').split('.');
    const flipped = Buffer.from(data, 'base64url');
    flipped[0] ^= 1;
    const tampered = [keyId, iv, tag, flipped.toString('base64url')].join('.');
    expect(() => crypto.decrypt(tampered)).toThrow();
  });

  it('refuses a value that is not an encrypted token', () => {
    expect(() => crypto.decrypt('plain-token')).toThrow(
      'Not an encrypted token',
    );
  });

  it.each([undefined, '', 'short', 'z'.repeat(64)])(
    'refuses a key that is not 64 hex characters (%p)',
    (key) => {
      expect(() => service(key)).toThrow('TOKEN_ENC_KEY');
    },
  );
});
