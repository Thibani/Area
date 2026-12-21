# SEC-CRYPTO: third-party tokens encrypted at rest

Security evidence for #20. Template: scenario, reproduction, evidence, protection, verification, limits.

## Scenario

An attacker obtains a copy of the database: a stolen backup from `backups/`, a leaked `pg_dump`, or read access to PostgreSQL.

The `subscriptions` table holds the OAuth tokens of the services users connected (GitHub, Discord…). With a usable token, the attacker acts as the user on that service (reads private repositories, posts messages…) until the token is revoked, and with no further access to AREA.

## Reproduction

Run on 2026-12-21 against the local PostgreSQL container, in a throwaway database (`sec_evidence`, dropped afterwards). The table is created with the real migration (`CreateSubscriptions`). The token is a fake that only *looks like* a GitHub token: `gho_EXAMPLEnotArealGitHubToken000000000`.

```sh
# Throwaway database with the real subscriptions table
psql -c 'CREATE DATABASE sec_evidence'
psql -d sec_evidence -f create-subscriptions.sql   # CREATE TABLE from the migration

# BEFORE: the token stored as the provider sent it
psql -d sec_evidence -c "INSERT INTO subscriptions (user_id, service, access_token)
  VALUES (gen_random_uuid(), 'github', 'gho_EXAMPLEnotArealGitHubToken000000000')"
pg_dump -d sec_evidence --data-only -t subscriptions | grep gho_

# AFTER: the token stored the way the server stores it (TokenCryptoService.encrypt)
psql -d sec_evidence -c "TRUNCATE subscriptions; INSERT INTO subscriptions (user_id, service, access_token)
  VALUES (gen_random_uuid(), 'github', '<output of encrypt()>')"
pg_dump -d sec_evidence --data-only -t subscriptions | grep -c gho_
psql -d sec_evidence -c 'SELECT service, access_token FROM subscriptions'

psql -c 'DROP DATABASE sec_evidence'
```

The encrypted value comes from the real `TokenCryptoService` (built `dist/`), with the development key of `docker-compose.yml`.

## Evidence

**Before**: the dump hands over the token, ready to use:

```
$ pg_dump ... | grep gho_
b50de00e-…	f9d91146-…	github	gho_EXAMPLEnotArealGitHubToken000000000	\N	\N	\N	active	2026-12-21 17:14:41…
```

**After**: the token does not appear anywhere in the dump; `psql` shows only ciphertext:

```
$ pg_dump ... | grep -c gho_
0

$ psql -c 'SELECT service, access_token FROM subscriptions'
 service |                                             access_token
---------+-------------------------------------------------------------------------------------------------------
 github  | de0fbabc.vPt4pmsU8PQqxX9f.p-HZPXpxA8x_ZoiXFBQr4A.2Z5TNpUZ-7lffQUyBt-5lr8TrMed25ppOciXJLgDfA7N9Lc0h6nb
```

The value reads `keyId.iv.authTag.ciphertext`: `de0fbabc` names the key without revealing it (first 8 hex characters of its SHA-256).

With that stored value:

| Attempt | Result |
|---|---|
| Decrypt with the right key | `gho_EXAMPLEnotArealGitHubToken000000000` |
| Decrypt with another key | refused: `Token encrypted with another key (de0fbabc), not the current TOKEN_ENC_KEY` |
| Change 2 characters of the ciphertext, decrypt with the right key | refused: `Unsupported state or unable to authenticate data` (the GCM tag no longer matches) |

## Protection

- **Cipher:** `TokenCryptoService` (`server/src/subscriptions/token-crypto.service.ts`) uses AES-256-GCM from `node:crypto`.
  - It draws a random 12-byte IV for every value, so the same token encrypted twice gives two different values.
  - It stores the authentication tag with the value, so any change to the stored value is detected instead of decrypting to garbage.
- **Every token goes through it** (`subscriptions.service.ts`):
  - Writes: connecting a service and refreshing a token both encrypt the access and refresh tokens before saving.
  - Reads: giving a token to the engine, refreshing and revoking all decrypt.
  - The token columns are `select: false`, so they are never loaded unless a query asks for them, and cannot leak into an API response.
- **The key never sits with the data:**
  - `TOKEN_ENC_KEY` (64 hex characters) is read from the server's environment, and the server refuses to start without it (`env.validation.ts`).
  - It is not in the source, the repository or the database.
  - In `docker-compose.yml`, only the `server` container receives it; the `db` and `backup` containers never do. So a backup in `backups/` holds ciphertext only.
- Setup: `.env.example` and the subscriptions README ([Token encryption](../../server/src/subscriptions/README.md#token-encryption)).

## Verification

Automated, run in CI:

- Unit tests (`server/src/subscriptions/token-crypto.service.spec.ts`) cover:
  - the round trip;
  - a new IV for every value;
  - refusal with a wrong key;
  - refusal of a value changed in the database;
  - refusal of a value that is not an encrypted token;
  - refusal of a missing or badly formed key.
- End-to-end test (`server/test/subscriptions.e2e-spec.ts`, *stores the tokens encrypted and sends the user back to the web client*) connects a service through the real OAuth flow (provider mocked), then reads the table with raw SQL. It checks that the stored token is not the one the provider sent and has the 4-part encrypted format.

By hand, on a running stack after connecting a service:

```sh
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT service, access_token, refresh_token FROM subscriptions"'
```

Every token must look like `xxxxxxxx.….….…`, never like the provider's token.

## Limits

- **The server holds the key.** Anyone who controls the running server, or can read its environment, can decrypt every token. This protects a stolen database or backup, not a compromised server.
- **The development key is public.** `docker-compose.yml` has a default key for local use. A real deployment must set its own `TOKEN_ENC_KEY` (`openssl rand -hex 32`); the default protects nothing.
- **No key rotation yet.** The key id only says *which* key encrypted a value. Changing `TOKEN_ENC_KEY` makes the stored tokens unreadable, and users must reconnect their services. Decrypting with old keys and re-encrypting is not built.
- **Only the tokens are encrypted.** Which user connected which service, the scopes and the expiry dates stay readable in a dump. Account passwords are protected separately (Argon2id hashes, not encryption).
- **Revocation stays manual.** If the key leaks together with a dump, the tokens must be revoked at each provider. Users can do it by disconnecting the service, which calls the provider's revoke endpoint where one exists.
