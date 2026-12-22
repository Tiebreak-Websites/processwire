# Login: PHP API

```php
/** @var Login $login */
$login = $modules->get('Login');
```

## Finishing a login

```php
$login->finish(User $user, string $method): array;     // API: log in, or the 2FA step (method: passkey | link | password)
$login->finishAdmin(User $user, string $method): void;  // Admin: log in and redirect, or redirect to core's 2FA code step
$login->forceLogin(User $user, string $method): User;   // Start the session (LoginException 403 when not allowed)
$login->methods(): array;                               // ['passkeys' => bool, 'links' => bool]
```

`finish()` returns `Auth::loginResponse()` (user, access, new CSRF token) or
`['success' => true, 'authenticated' => false, 'user' => null, 'access' => null, 'twoFactor' => [...]]`.

## Password and email

```php
$login->account()->changePassword(User $user, string $current, string $password): void; // the logged-in user's own; LoginException 422 with $errors by field
$login->account()->startEmail(User $user, string $current, string $email): void; // sends a code to the new address
$login->account()->confirmEmail(User $user, string $code): string;  // saves it; links sent to the old address stop working
$login->account()->currentRequired(User $user): bool;  // false for 15 minutes after a passkey or link login
$login->account()->problem(User $user, string $password): string; // what the pass field's requirements refuse, or ''
```

## Passkeys

```php
$passkeys = $login->passkeys();
$passkeys->rpId(): string;                       // relying party ID (setting or derived)
$passkeys->origins(): array;                     // origins allowed to use passkeys
$passkeys->loginOptions(): array;                // PublicKeyCredentialRequestOptionsJSON (challenge kept in the session)
$passkeys->verify(array $credential): User;      // check an assertion; doesn't log in
$passkeys->registrationOptions(User $u): array;  // PublicKeyCredentialCreationOptionsJSON
$passkeys->register(User $u, array $credential, string $name = ''): array;
$passkeys->all(User $u): array;                  // [{id, credentialId, name, provider, backedUp, created, lastUsed}]
$passkeys->rename(User $u, int $id, string $name): array;
$passkeys->delete(User $u, int $id): void;
$passkeys->userId(User $u): string;              // user handle (base64url), for the Signal API
```

## Login links

```php
$links = $login->links();
$links->apps(): array;                                   // ['admin' => [...], 'cms' => [...]]
$links->send(string $email, string $app, string $redirect = ''): void;   // silent when no such user
$links->peek(string $token): ?array;                     // ['user', 'app', 'redirect'] without using it
$links->redeem(string $token, string $app): array;       // use it once (LoginException 401)
```

## Two-factor authentication

```php
$tfa = $login->twoFactor();
$tfa->required(User $u): ?Tfa;           // the user's Tfa module when a code is needed (own choice or forced for roles)
$tfa->challenge(User $u, string $method): array;   // start the API 2FA step
$tfa->verify(string $code): array;       // finish it (Auth::loginResponse())
$tfa->resend(): array;                   // new email code
$tfa->status(User $u): array;            // enabled, other, methods, email, recoveryCodesLeft
$tfa->setupAuthenticator(User $u): array;          // secret, uri, qrCode
$tfa->enableAuthenticator(User $u, string $code): array;  // + recoveryCodes
$tfa->setupEmail(User $u): array;
$tfa->enableEmail(User $u, string $code): array;
$tfa->sendCode(User $u): array;
$tfa->disable(User $u, string $code): array;
$tfa->regenerateRecoveryCodes(User $u, string $code): array;
```

The Tfa modules (`TfaAuthenticator`, `TfaEmailCode`) are core Tfa modules plus the `LoginTfa`
trait: `apiType()`, `apiStart(User)`, `apiVerify(User, $code)` (true, false, or 0 for an expired or
reused code), `adminStart(User, $loginUrl)`.

Errors are `LoginException` with the HTTP status as code (the endpoints turn them into
`{ success: false, message }`).

## Auth hooks

Auth's password login (`/api/auth/login/`) asks `Auth::requiresTwoFactor($user)` and, after a
right password, `Auth::twoFactorLogin($user)`; this module hooks both
(`hooks/auth-requires-two-factor.php`, `hooks/auth-two-factor-login.php`).
