import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12; // the size GCM is designed for
const KEY_BYTES = 32;
const KEY_ID = /^[a-z0-9]{1,16}$/;

/** Reads a base64 key and checks it is exactly 256 bits. */
export function parseKey(name: string, value: string): Buffer {
  const key = Buffer.from(value, 'base64');
  if (key.length !== KEY_BYTES || key.toString('base64') !== value.trim())
    throw new Error(
      `${name} must be ${KEY_BYTES} random bytes in base64 (openssl rand -base64 32)`,
    );
  return key;
}

/**
 * Encrypts the third-party tokens stored in the database (SEC-CRYPTO, #20), with
 * AES-256-GCM: a random IV per value, and an authentication tag so any change of
 * the ciphertext is detected instead of decrypting to garbage.
 *
 * Stored format: `<key id>:<iv>:<tag>:<ciphertext>` (base64 parts). The key id lets
 * the key rotate: new values use the current key, older ones still decrypt with the
 * previous keys listed in TOKEN_ENC_OLD_KEYS.
 *
 * The key only comes from the environment (TOKEN_ENC_KEY): never in the code, the
 * repository or the database, so a database dump alone reveals no usable token.
 */
@Injectable()
export class TokenCipher {
  private readonly currentId: string;
  private readonly keys = new Map<string, Buffer>();

  constructor(config: ConfigService) {
    this.currentId = config.get<string>('TOKEN_ENC_KEY_ID') ?? 'k1';
    if (!KEY_ID.test(this.currentId))
      throw new Error(
        'TOKEN_ENC_KEY_ID must be 1 to 16 lowercase letters or digits',
      );
    this.keys.set(
      this.currentId,
      parseKey('TOKEN_ENC_KEY', config.get<string>('TOKEN_ENC_KEY') ?? ''),
    );
    // "k0:<base64>,k-old:<base64>": keys kept only to decrypt values written before a rotation
    for (const entry of (config.get<string>('TOKEN_ENC_OLD_KEYS') ?? '')
      .split(',')
      .filter(Boolean)) {
      const [id, value] = entry.split(':');
      if (!KEY_ID.test(id ?? '') || this.keys.has(id))
        throw new Error(
          `Invalid or duplicate key id "${id}" in TOKEN_ENC_OLD_KEYS`,
        );
      this.keys.set(id, parseKey(`TOKEN_ENC_OLD_KEYS (${id})`, value ?? ''));
    }
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key(this.currentId), iv);
    const data = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return [this.currentId, iv, cipher.getAuthTag(), data]
      .map((part) =>
        typeof part === 'string' ? part : part.toString('base64'),
      )
      .join(':');
  }

  /** Throws if the value was changed, or was encrypted with a key we no longer have. */
  decrypt(stored: string): string {
    const parts = stored.split(':');
    if (parts.length !== 4) throw new Error('Not an encrypted token');
    const [id, iv, tag, data] = parts;
    const decipher = createDecipheriv(
      ALGORITHM,
      this.key(id),
      Buffer.from(iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** True when the value was written with an older key and should be re-encrypted. */
  isStale(stored: string): boolean {
    return stored.split(':', 1)[0] !== this.currentId;
  }

  private key(id: string): Buffer {
    const key = this.keys.get(id);
    if (!key) throw new Error(`Unknown encryption key "${id}"`);
    return key;
  }
}
