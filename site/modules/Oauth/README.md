# OAuth

OAuth 2.1 sign-in for the MCP server (`/api/mcp/`), so AI apps that only speak OAuth (Claude,
ChatGPT connectors) and apps that prefer it (Claude Code, Cursor) connect as the person who
allows them. Optional: without it, connections use personal API keys.

## Install

Installed everywhere by `site/RockMigrations/afterData.php`. It needs the Auth, ApiRouter,
AutoloadHooks and Mcp modules, `CMS_URL` in `.env` (the consent screen is the CMS app's
`/oauth/consent`) and HTTPS. `/.well-known/` must reach `index.php` (the `.htaccess` allows it;
on nginx/Caddy allow `/.well-known/oauth-*` and `/.well-known/openid-configuration`).

## Use

A user with the role `ai-agent` adds the MCP server's
address (`https://core.example.com/api/mcp/`) to their AI app. The app opens a browser window:
log in to the CMS, check which websites it will reach, and click **Allow**. Connected apps are
under Account → AI apps in the CMS and on the user's "AI & MCP" tab in the admin, where they
can be disconnected. Everything the app does is in Setup → Logs → mcp.

Details: [AGENTS.md](AGENTS.md).
