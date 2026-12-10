# Users module

Accounts of the product and the external identities (OIDC providers) linked to them.

The rest of the server goes through `UsersService` and never touches the `users` or `user_identities` tables directly: `UsersModule` exports the service, not the repositories.

```
users/
├── entities/
│   ├── user.entity.ts            → table users
│   └── user-identity.entity.ts   → table user_identities
├── users.module.ts
├── users.service.ts
└── README.md
```

## Using it from another module

```ts
// auth.module.ts
@Module({
  imports: [UsersModule],
  providers: [AuthService],
})
export class AuthModule {}

// auth.service.ts
@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}
}
```

## Data model

```
users                                    user_identities
─────────────────────────────            ───────────────────────────────
id                  uuid  PK   ◄──┐      id         uuid  PK
email               varchar   UQ   │      provider   varchar ┐ UQ together
password_hash       varchar   NULL │      subject    varchar ┘
email_confirmed_at  timestamptz NULL└───── user_id    uuid  FK, indexed, ON DELETE CASCADE
created_at          timestamptz          created_at timestamptz
updated_at          timestamptz
```

- A user signs in with a **local password**, with one or more **external identities**, or both. `password_hash` is `NULL` for accounts created through a provider only.
- An identity is the pair `(provider, subject)`: `subject` is the `sub` claim of the provider's ID token, the stable id of that person at that provider. It is unique: one external account belongs to a single user.
- Deleting a user deletes their identities (enforced by the database).

> `user_identities` only answers "who is this person?" at sign-in. It holds **no tokens**. The OAuth tokens that let workflows act on a user's services (Gmail, Discord…) belong to another table.

## Rules every method follows

| Rule                                                                                                                       | Why                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Emails are trimmed and lowercased before being stored or looked up (`UsersService.normalizeEmail`)                         | `Pierre@Epitech.eu` and `pierre@epitech.eu` are the same account; the unique constraint is case-sensitive |
| Passwords are hashed with **Argon2id** (`@node-rs/argon2`, OWASP default parameters) and never stored as is                | A stolen database does not reveal passwords                                                               |
| The password hash **never leaves the service**: every returned `User` is loaded without it (`select: false` on the column) | It cannot leak into an API response, even if a controller returns the entity as is                        |
| Errors are NestJS HTTP exceptions: `ConflictException` (409), `NotFoundException` (404)                                    | A controller calling the service gets the right status code for free                                      |
| Unique constraint violations from the database (PostgreSQL code `23505`) are turned into `ConflictException`               | Two simultaneous sign-ups with the same email get a clear 409, not a 500                                  |

## Methods

### `create(email, password): Promise<User>`

Creates a **local account** (email + password).

|         |                                                  |
| ------- | ------------------------------------------------ |
| Returns | The created user, without hash                   |
| Throws  | `ConflictException` if the email is already used |

```ts
const user = await this.users.create('Pierre@Epitech.eu', 'S3cret-pass');
user.email; // 'pierre@epitech.eu'
```

Validating the password (length, strength) is the caller's job, in the request DTO: the service hashes whatever it receives.

---

### `createWithIdentity(email, provider, subject): Promise<User>`

Creates an account for someone signing in **through an external provider for the first time**: the user (with no password) and their identity are created in a single transaction, so both exist or neither does.

|         |                                                                                        |
| ------- | -------------------------------------------------------------------------------------- |
| Returns | The created user                                                                       |
| Throws  | `ConflictException` if the email is already used, or if the identity is already linked |

```ts
const user = await this.users.createWithIdentity(
  'pierre@gmail.com',
  'google',
  idToken.sub,
);
```

---

### `findById(id): Promise<User | null>`

The user with this id, or `null`.

---

### `findByEmail(email): Promise<User | null>`

The user with this email, whatever its case, or `null`.

---

### `verifyCredentials(email, password): Promise<User | null>`

Checks an email and password pair, for **local sign-in**.

|         |                                                           |
| ------- | --------------------------------------------------------- |
| Returns | The user (without hash) when they match; `null` otherwise |

It returns `null` both for an unknown email and for a wrong password, and for an account that has no password (provider only). The caller must answer the same way in every case ("invalid email or password"), so nobody can find out which emails have an account.

```ts
const user = await this.users.verifyCredentials(dto.email, dto.password);
if (!user) {
  throw new UnauthorizedException('Invalid email or password');
}
```

---

### `findByIdentity(provider, subject): Promise<User | null>`

The user linked to an external account, for **OIDC sign-in**, or `null` if nobody is linked to it yet.

---

### `listIdentities(userId): Promise<UserIdentity[]>`

The external accounts linked to a user, oldest first. Empty array if none.

---

### `linkIdentity(userId, provider, subject): Promise<UserIdentity>`

Links an external account to an **existing** user (e.g. "Link my GitHub account" in the settings).

|         |                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| Returns | The identity. If it was already linked to this same user, returns it unchanged (calling twice is harmless)                |
| Throws  | `NotFoundException` if the user does not exist; `ConflictException` if the external account is linked to **another** user |

---

### `unlinkIdentity(userId, provider): Promise<void>`

Unlinks an external account from a user.

|        |                                                                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Throws | `NotFoundException` if the user has no identity for this provider; `ConflictException` if it is their **last way to sign in** (no password and no other identity) |

The second check keeps users from locking themselves out of their account.

---

### `confirmEmail(userId): Promise<User>`

Marks the user's email as confirmed (`emailConfirmedAt` gets the current date). Confirming again keeps the first date.

|         |                                                |
| ------- | ---------------------------------------------- |
| Returns | The updated user                               |
| Throws  | `NotFoundException` if the user does not exist |

Generating and checking the confirmation link (token, expiry) is the caller's job.

---

### `remove(userId): Promise<void>`

Deletes a user. Their identities are deleted with them by the database (`ON DELETE CASCADE`), and so will the other tables that reference users.

|        |                                                |
| ------ | ---------------------------------------------- |
| Throws | `NotFoundException` if the user does not exist |

---

### `UsersService.normalizeEmail(email): string`

Static helper: trims and lowercases an email. Every method already calls it; use it when you compare emails yourself.

## Typical flows

**Local sign-up**

```ts
const user = await this.users.create(dto.email, dto.password); // 409 if taken
// then: send the confirmation email, and call confirmEmail(user.id) when the link is opened
```

**Local sign-in**

```ts
const user = await this.users.verifyCredentials(dto.email, dto.password);
if (!user) throw new UnauthorizedException('Invalid email or password');
```

**OIDC sign-in** (after the provider's ID token has been verified)

```ts
let user = await this.users.findByIdentity('google', idToken.sub);
if (!user) {
  // First visit with this Google account: create the account.
  // If the email already belongs to a local account, createWithIdentity throws 409:
  // do NOT link automatically by email (that would let anyone take over an account
  // by creating a provider account with the same address). Ask the user to sign in
  // and link Google from their settings (linkIdentity) instead.
  user = await this.users.createWithIdentity(
    idToken.email,
    'google',
    idToken.sub,
  );
}
```

**Link a provider to the signed-in user**

```ts
await this.users.linkIdentity(currentUser.id, 'github', idToken.sub);
```

## Changing the schema

The schema only changes through migrations (see the root `README.md`, _Database migrations_):

1. edit the entity in `entities/`;
2. `npm run migration:generate -- src/database/migrations/<Name>`;
3. read the generated file, then `npm run migration:run`;
4. commit the entity and the migration together.
