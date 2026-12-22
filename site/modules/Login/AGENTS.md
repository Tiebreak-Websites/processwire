# Login

Ways to log in to the **ProcessWire admin** and the **CMS app** besides a password, and a
second factor for passwords. One module; each part is on or off in its settings
(Modules → Configure → Login). Installed everywhere by `site/RockMigrations/afterData.php`.
PHP API: [API.md](API.md).

| Way | What | 2FA code after it? |
|---|---|---|
| Password | Admin: ProcessLogin. CMS app: Auth's `POST /api/auth/login/` | Yes, when the user has 2FA |
| Passkey | WebAuthn, discoverable (no user name needed) | No: a passkey is both factors |
| Login link | One-time link by email, only to existing users who may log in | Yes, when the user has 2FA |

Every way ends in a normal ProcessWire session (`$session->forceLogin()`, so
`Session::allowLogin` applies: unpublished users and login-disabled roles can't log in), the
same for the admin and the CMS app.

## Structure

```
site/modules/Login/
├── Login.module.php           settings, finish() / finishAdmin(), forceLogin(), install (tables)
├── LoginPasskeys.php          relying party, registration, verify(), list, rename, remove
├── LoginLinks.php             send(), peek(), redeem(), limits
├── LoginTwoFactor.php         required(), API 2FA step (challenge, verify, resend), user's 2FA settings
├── LoginAccount.php          a user changes their own password and email: changePassword(), startEmail(), confirmEmail(), currentRequired()
├── LoginTfa.php               trait of the Tfa modules: apiStart(), apiVerify(), adminStart()
├── TfaAuthenticator.module.php   2FA: authenticator app (TOTP), recovery codes
├── TfaEmailCode.module.php       2FA: a code by email
├── Login.admin.js             WebAuthn in the admin (login form, Profile)
├── api/                       /api/login/…
├── hooks/                     admin login form, login link pages, Profile, user edit, Auth 2FA, cleanup
├── composer.json, vendor/     lbuchs/webauthn, spomky-labs/otphp, chillerlan/php-qrcode (vendor committed)
```

Tables: `login_passkeys` (one row per passkey: user, credential ID, public key PEM, signature
counter, AAGUID, transports, name, dates) and `login_links` (token SHA-256 hash, user, app,
redirect, IP, expiry, used). Logs: `login`.

## Two-factor authentication

ProcessWire's own Tfa system, with two methods installed with this module:

- **TfaAuthenticator**: codes from an authenticator app (RFC 6238, 6 digits, 30 s, one step
  of drift). Turning it on gives 10 recovery codes (shown once, stored as HMACs); each logs in
  once instead of a code.
- **TfaEmailCode**: a 6-digit code by email, valid 10 minutes. Weaker: whoever reads the
  user's email also gets login links. Can be forced for roles.

The user's method is the core `tfa_type` field (settings in its `settings` column), so:

- **Admin**: core does everything: the code step after the password (ProcessLogin, with
  "remember this computer"), and the setup in the Profile (choose a method, save, then the QR
  code or the email checkbox). Login links in the admin go to the same core code step
  (`LoginTfa::adminStart()`).
- **CMS app / API**: the same modules, settings and codes through `/api/login/two-factor/…`.
- **Who needs a code** (`LoginTwoFactor::required()`): the user's own method, or ProcessLogin's
  "Force two-factor authentication" for their roles (then email codes are turned on for them,
  as the admin does). Auth asks it through the hookable `Auth::requiresTwoFactor()` and hands
  the login over with `Auth::twoFactorLogin()` (hooks/auth-*.php): a right password answers
  `{ success: true, authenticated: false, user: null, access: null, twoFactor: {…} }`, not logged in.
- A Tfa method of another module works in the admin only; the API refuses those users (403).
- The 2FA step of an API login is kept in the session: 10 minutes, 5 codes, a code is never
  accepted twice (`last_code`).

## Endpoints (`/api/login/`)

Public (no login): the login ways. The rest need a logged-in session (and `X-CSRF-Token` on
writes, as every API). Errors: `{ success: false, message }` with the status below.

| Method | Path | What |
|---|---|---|
| GET | `/api/login/` | `{ passkeys: bool, links: bool }`: which ways are on |
| POST | `/api/login/passkey/options/` | Request options for `navigator.credentials.get()` (JSON form) |
| POST | `/api/login/passkey/` | `{ credential }` (`PublicKeyCredential.toJSON()`): log in. 404 unknown passkey |
| POST | `/api/login/link/send/` | `{ email, app: cms\|admin, redirect? }`: email a link. Same answer whether the account exists |
| POST | `/api/login/link/` | `{ token, app }`: log in with a link (+ `redirect`), or the 2FA step. 401 expired/used |
| POST | `/api/login/two-factor/` | `{ code }`: finish the 2FA step. 401 wrong, 400 expired, 429 too many |
| POST | `/api/login/two-factor/resend/` | New email code for the 2FA step (every 30 s) |
| GET | `/api/login/passkeys/` | My passkeys `{ rpId, userId, items }` (for the Signal API too) |
| POST | `/api/login/passkeys/options/` | Creation options for `navigator.credentials.create()` |
| POST | `/api/login/passkeys/` | `{ credential, name? }`: add a passkey (201) |
| PATCH | `/api/login/passkeys/{id}/` | `{ name }`: rename |
| DELETE | `/api/login/passkeys/{id}/` | Remove |
| GET | `/api/login/password/` | `{ currentRequired }`: whether changing my password or email needs the current password |
| POST | `/api/login/password/` | `{ password, current? }`: change my password. 422 by field, 429 after 5 wrong ones |
| POST | `/api/login/email/` | `{ email, current? }`: send a code to my new address (every 30 s, 5 per 15 minutes). The same errors |
| POST | `/api/login/email/confirm/` | `{ code }`: save the new address. 422 wrong, 400 expired (10 minutes), 429 too many |
| GET | `/api/login/two-factor/settings/` | My 2FA: `enabled` (authenticator\|email\|null), `other`, `methods`, `recoveryCodesLeft` |
| POST | `/api/login/two-factor/authenticator/` | Setup: `{ secret, uri, qrCode }` (SVG data URI) |
| POST | `/api/login/two-factor/authenticator/enable/` | `{ code }`: turn on; returns `recoveryCodes` once |
| POST | `/api/login/two-factor/email/` | Setup: email a confirmation code |
| POST | `/api/login/two-factor/email/enable/` | `{ code }`: turn on email codes |
| POST | `/api/login/two-factor/code/` | Email me a code (email users, to confirm turning off) |
| POST | `/api/login/two-factor/disable/` | `{ code }`: turn 2FA off (current code or recovery code) |
| POST | `/api/login/two-factor/recovery-codes/` | `{ code }`: new recovery codes |

Successful logins answer as `POST /api/auth/login/` (`Auth::loginResponse()`: user, access, new
CSRF token). If **Require Login** is on for ApiRouter (Auth settings), add `/api/login/` to
Auth's **Public paths**, or nobody can log in.

## Passkeys

- **Relying party ID** (setting, default: the domain the admin's `$config->httpHosts` and the
  CMS app's `$config->cmsUrl` share, e.g. `example.com` for `admin.example.com` +
  `cms.example.com`; DDEV: `ddev.site`). One passkey works on both. Changing it makes every
  saved passkey stop working. Without a shared domain, passkeys work only on the admin's host.
- **Origins**: the page that asked must be one of `LoginPasskeys::origins()` (admin hosts,
  `cmsUrl`, the "Other addresses" setting), https only (http://localhost allowed). Checked on
  top of the library's own (looser) check.
- Attestation `none`; the AAGUID only names the passkey ("iCloud Keychain"), never trusted.
- Signature counters are checked (a cloned authenticator is refused); synced passkeys send 0.
- User verification: "preferred" (setting: "required").
- The user handle inside a passkey is an HMAC of the user ID (no personal data).
- Removing a passkey: the user (Profile / CMS Account), or a superuser on the user's edit
  screen. Deleting a user deletes their passkeys and links.

## Login links

- Only to an existing, published user who may log in, found by email (exactly one match).
- The link opens a page with a **Log in** button (admin: `/admin/login/?login_link={token}`,
  CMS: `/login/link?token=…`); opening it doesn't use it, so mail scanners can't.
- A link works once, in the app it was asked for, for `linkMinutes` (15).
- Limits: 3 links per user per 15 minutes, 20 requests per IP per hour; more are dropped
  quietly (logged). Rows older than a day are removed.

## Changing the password and email address

- The user's own, in the CMS app's Account (the admin has it in the Profile). Requirements: the
  `pass` field's. The user's other sessions end and their connected AI apps are disconnected (Oauth module); API keys keep working.
- The current password is required, except for 15 minutes after a passkey or login link login, so
  users invited by email (no known password) and those who forgot theirs can set one. The email
  address asks for the same, because login links go to it, and is saved only after a code sent to it. Links sent to the old address stop working.
- Not with an API key or app token (403), like the user's passkeys and 2FA settings (`$apiRouter->requireSession()`):
  an app must not be able to keep access after it is disconnected.

## Rules

- Never log tokens, codes or secrets. Logs name the user and what happened.
- Keep the admin and the CMS app in step: a new way to log in or a new 2FA method needs both
  (admin hooks + `/api/login/…` + the CMS app's login screen and Account screen).
- A new Tfa method for the API uses the `LoginTfa` trait (`apiType()`), and is added to
  `Login::tfaModules`.
- Update `vendor/` with `ddev exec -d /var/www/html/site/modules/Login composer update` and
  commit it.

## Testing

No browser needed for the server side: a software authenticator (an ES256 key in PHP that
builds attestation and assertion responses) can register and log in through the endpoints;
read emails (links, codes) from Mailpit (`http://localhost:8025/api/v1/messages` inside the web
container). Test users are named `zz-*` and deleted afterwards. The rate limit counts your
test links: empty `login_links` between runs.
