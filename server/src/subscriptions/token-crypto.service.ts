import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12; // the size GCM is designed for
const TAG_BYTES = 16;

/**
 * Encrypts the third-party tokens stored in `subscriptions` (SEC-CRYPTO, #20),
 * so a stolen database reveals no usable token.
 *
 * AES-256-GCM is authenticated: a value changed in the database fails to
 * decrypt instead of giving a wrong token. Every value gets a fresh random IV,
 * so the same token encrypted twice gives two different values.
 *
 * Stored format: `<key id>.<iv>.<auth tag>.<ciphertext>` (base64url). The key
 * id says which key encrypted the value, so a key can be rotated later.
 */
@Injectable()
export class TokenCryptoService {
  private readonly key: Buffer;
  private readonly keyId: string;

  constructor(config: ConfigService) {
    this.key = parseKey(config.get<string>('TOKEN_ENC_KEY'));
    // Derived from the key, so there is nothing else to configure; it does not
    // reveal the key (one-way hash, 8 hex characters)
    this.keyId = createHash('sha256')
      .update(this.key)
      .digest('hex')
      .slice(0, 8);
  }

  encrypt(plain: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [this.keyId, iv, cipher.getAuthTag(), data]
      .map((part) =>
        typeof part === 'string' ? part : part.toString('base64url'),
      )
      .join('.');
  }

  decrypt(stored: string): string {
    const [keyId, iv, tag, data] = stored.split('.');
    if (data === undefined) {
      throw new Error('Not an encrypted token');
    }
    if (keyId !== this.keyId) {
      throw new Error(
        `Token encrypted with another key (${keyId}), not the current TOKEN_ENC_KEY`,
      );
    }
    const decipher = createDecipheriv(
      ALGORITHM,
      this.key,
      Buffer.from(iv, 'base64url'),
      { authTagLength: TAG_BYTES },
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    // final() throws if the value or the tag was changed
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}

/** The key is 32 random bytes written as 64 hex characters (openssl rand -hex 32). */
function parseKey(hex: string | undefined): Buffer {
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      'TOKEN_ENC_KEY must be 64 hex characters (32 bytes): generate one with `openssl rand -hex 32`',
    );
  }
  return Buffer.from(hex, 'hex');
}
