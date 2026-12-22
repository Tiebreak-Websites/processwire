# Oauth (title: OAuth)

OAuth 2.1 authorization server for the network's **MCP server** (`/api/mcp/`), following the
MCP authorization spec. Lets clients that only speak OAuth (Claude.ai and ChatGPT connectors)
and those that prefer it (Claude Code, Cursor) connect as the person who approves it.
**Optional:** without it, Auth works with API keys only. The class is `Oauth` so routes are
`/api/oauth/…`. Installed everywhere by `site/RockMigrations/afterData.php`. Workflows: the
`processwire-oauth` skill (the module) and `processwire-mcp` (connecting AI apps, agent
accounts).

## How a client connects

1. The client calls the MCP server without a token → `401` with
   `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource/{path}"`
   (Auth's header, extended by `hooks/www-authenticate.php`).
2. It reads that **protected resource metadata** (RFC 9728) and the **authorization server
   metadata** at `/.well-known/oauth-authorization-server` (RFC 8414). Fallbacks for clients
   that look elsewhere: `/.well-known/oauth-protected-resource` (no path: the `/api/mcp/`
   server), `/.well-known/oauth-authorization-server/{path}` and
   `/.well-known/openid-configuration` (the same server metadata).
3. It **registers** (`POST /api/oauth/register/`, RFC 7591; public client, no secret).
4. It sends the person to **`/api/oauth/authorize/`** (code flow, PKCE S256 required,
   `resource` = the MCP server URL; a client that leaves `resource` out gets `/api/mcp/`). Core
   keeps the request and redirects to the **consent screen in the CMS app**
   (`$config->cmsUrl` + `/oauth/consent?request=…`, `cms/src/routes/oauth.consent.tsx`). Core
   stays headless.
5. The person logs in there (password, passkey, login link, 2FA: the Login module), sees
   "Connect Claude? … On these websites: …" and allows or denies (`GET`/`POST
   /api/oauth/requests/{id}/`; the GET returns the client, the server, the user, the websites the
   app will reach and whether the user may allow). Only users with the role `ai-agent`
   (`mcp-use`) can allow. For an account made for an AI agent, an admin logs in as that user on
   the consent screen (a private window, so the app doesn't act as the admin).
6. The client exchanges the code at **`/api/oauth/token/`** (form data, PKCE verifier) for an
   access token (`pwo_…`, 1 hour) and a refresh token (`pwr_…`, 30 days, rotates on use).
7. It calls the MCP server with `Authorization: Bearer pwo_…`; Auth's `authenticateBearer`
   hook (`hooks/authenticate-bearer.php`) makes the request run as that person.

## Rules

- **Tokens are bound to one MCP server** (resource indicator, RFC 8707): a token works only on
  the exact path it was issued for (`/api/mcp/`). On `/api/pw/` or any other API it is
  `401 invalid_token`. Which websites a token reaches is its user's (Websites field, role).
- Only SHA-256 hashes of codes, requests and tokens are stored. Codes and requests live 10
  minutes and are single use; a wrong PKCE verifier burns the code.
- **A connection** is every token pair since the user allowed the app: `connection` (its id in the
  connections list) and `connected` stay the same when the app refreshes. Disconnecting ends all of it.
- A replaced refresh token used again ends its connection (a stolen copy), except within 60 seconds of
  the refresh (a client's retry).
- A new password disconnects all of the user's apps (`hooks/disconnect-on-new-password.php`).
- Auth refuses tokens on requests with their own `it` query variable (`?%69t=…`), which ProcessWire
  would route to another endpoint than the path the token is for.
- Times are written and compared with PHP's clock only (`sqlTime()`), never SQL `NOW()`.
- The MCP log shows OAuth calls with `via={client name}`; Auth's `getApiClient()` is
  `oauth:{client name}`.
- Expired grants, dead tokens and clients nothing uses after 30 days are removed on authorize
  and token requests (`cleanup()`).
- **Which servers exist** comes from `Mcp::serverAt($path)` (hookable). A new MCP server
  elsewhere becomes an OAuth resource by hooking it.

## Endpoints

| Method | Path | |
|---|---|---|
| GET | `/.well-known/oauth-authorization-server` | Server metadata (path hook) |
| GET | `/.well-known/oauth-protected-resource/{mcp path}` | Resource metadata; 404 for other paths |
| POST | `/api/oauth/register/` | Register a client (JSON) → `201 {client_id, …}` |
| GET | `/api/oauth/authorize/` | Start; `302` to the consent screen or back to the client with `error` |
| GET / POST | `/api/oauth/requests/{id}/` | Consent screen data / `{approve: bool}` → `{redirect}` (login, CSRF) |
| POST | `/api/oauth/token/` | Form: `authorization_code` or `refresh_token` → tokens; errors `{error, error_description}` |
| POST | `/api/oauth/revoke/` | Form: `token` (RFC 7009) |
| GET | `/api/oauth/connections/` | The user's connected apps (`?all=1` for superusers) |
| DELETE | `/api/oauth/connections/{id}/` | Disconnect (UserAdmin disconnects another user's app with `Oauth::disconnect($id, $user)`, `/api/user-admin/users/{id}/connections/`) |

The CMS app shows them under **Account → AI apps** (`components/account/ai-apps.tsx`); the
admin's user editor on the user's **AI & MCP** tab (Mcp module), where an admin can
disconnect them.

`/api/oauth/` is added to Auth's **Public paths** on install (the endpoints check login
themselves where needed).

## Requirements

- **`.htaccess` exception for `/.well-known`**: section 5A's dotfile `FilesMatch` excludes
  `.well-known` (Apache sees `.well-known` as the file name of a path that doesn't exist, and
  denied it with 403), and the rewrite rule that blocks dot paths skips it. On nginx/Caddy allow
  `/.well-known/oauth-*` and `/.well-known/openid-configuration` to reach `index.php`.
- `CMS_URL` (`$config->cmsUrl`) for the consent screen, `cms/src/routes/oauth.consent.tsx`.
- HTTPS in production (OAuth 2.1). Redirect URIs must be https or http on localhost.
- AutoloadHooks passes handler return values on (path hooks answer with them).

## Files

| Path | What |
|---|---|
| `Oauth.module.php` | Clients, requests, codes, tokens, metadata, tables (`oauth_clients`, `oauth_grants`, `oauth_tokens`), `OAuthException` |
| `api/` | Endpoints above; `token.form.php` and `revoke.form.php` take form data |
| `hooks/authenticate-bearer.php` | `Auth::authenticateBearer`: access tokens → user |
| `hooks/www-authenticate.php` | `Auth::wwwAuthenticate`: `resource_metadata` on MCP paths |
| `hooks/disconnect-on-new-password.php` | `Pages::savedPageOrField`: a user's new password disconnects their apps |
| `hooks/well-known-*.php` | Discovery documents (URL hooks), with the fallbacks above |
