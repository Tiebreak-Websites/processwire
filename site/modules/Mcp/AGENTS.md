# Mcp

The network's **MCP server** for the people who use the CMS (editors, clients) and for **agent
accounts**. They connect Claude, ChatGPT, Claude Code, Cursor or another MCP client and work on
the websites they are assigned to, as themselves. It is not a developer tool: templates, fields
and code are never exposed (for that, use AgentTools' local stdio server, `php index.php --at-mcp`).
Installed everywhere by `site/RockMigrations/afterData.php`.

Workflows (giving someone AI access, agent accounts, adding a tool, testing): `processwire-mcp` skill.

## One server for the whole network

`POST /api/mcp/` serves every website. **Scope comes from the user, not the server**: every tool
takes a `website` name and goes through `Websites::hasWebsite()` and JsonApi (the access hooks in
`site/modules/Multisite/hooks/access/`), so a user reaches only the websites in their **Websites** field and does
only what their website role (website-admin, website-editor) allows. Superusers reach every
website. `list_websites` returns the user's websites; the `initialize` instructions list them too.

**AI access is one opt-in role, `ai-agent`** (`migrations/roles/ai-agent.php`, permission
`mcp-use`), given by a superuser. Website users without it get 403. The app acts as the user who
allowed it (OAuth, on the CMS app's consent screen) or whose API key it sends.

**AI agents** that aren't a person (a translation agent, an assistant for a client) get their own
user: `ai-agent` + a website role + only the websites it may touch. Nothing else marks it: it is a
user like any other, and its changes show under its own name. To connect it with OAuth, an admin
logs in **as that user** on the consent screen (in a private window, or the app acts as the admin).

Every tool call is
in the **`mcp`** log (Setup → Logs): user, tool, outcome, the page/website it named and the OAuth
app (`via=Claude`).

**Where people see how to connect:** the **AI & MCP** tab of the user editor
(`hooks/user-connectors-tab.php`, for user admins: address, websites reached, steps for Claude,
ChatGPT, Claude Code and Cursor, API keys, connected apps with Disconnect on save) and the CMS
app's **Account → AI apps** tab (`cms/src/components/account/ai-apps.tsx`, the same guide for the
user, from `GET /api/mcp/connect/`, `Mcp::connectInfo()`).

The handler can also serve other modules' servers (`Mcp::handleHttp($message, $server)`,
`classes/Server.php`): an ability joins one with `'mcp' => ['server' => 'name', …]`; without
`server` it is a tool of `/api/mcp/`.

`ContentAbilities::savePage($template, $page, $input)` and `fieldInputSchemas($template)` are
public so other servers write pages like the content tools do (typed values, files by URL).

## Endpoint

`POST /api/mcp/` (the system server; other servers answer the same way): MCP over Streamable
HTTP, **stateless**, JSON responses only (no SSE, no sessions). One JSON-RPC 2.0 message per
request.

| Method | Result |
|---|---|
| `initialize` | Negotiates `2025-11-25`, `2025-06-18` or `2025-03-26`; capabilities `tools`; `instructions` (user, content types, rules, plus the configured text) |
| `ping` | `{}` |
| `tools/list` | Tools the current user may run (not paginated) |
| `tools/call` | `content` (JSON text) + `structuredContent` (2025-06-18+). Ability errors come back as `isError: true` with `{error, message, errors}` so the model can fix its input |
| notifications, responses | `202`, no body |
| other methods | JSON-RPC `-32601` |

GET returns 405 (no SSE stream). An unsupported `MCP-Protocol-Version` header returns 400.

## Access

1. **Authentication**: an OAuth access token (`pwo_…`, Oauth module) or a personal API key
   (`Authorization: Bearer pwk_…`, Auth module, the user's `api_keys`; made in the CMS app's
   Account → API keys or the admin user editor). The request runs as that user, with no session and no CSRF. Without a token:
   401 with `WWW-Authenticate: Bearer resource_metadata="…"`, so OAuth clients find the sign-in.
2. **Permission `mcp-use`** (role `ai-agent`): needed to connect at all (403).
3. **Per tool**: each ability's permission. Content tools check template access:
   find/get need `page-view`, create needs `page-edit` + the template's create role, update
   needs `page-edit`, trash needs `page-delete`, all in the template's context (a permission only
   counts from roles that have access to the template). Tools a user can't run are not listed.
4. **Per page and field**: every read and write goes through JsonApi's service methods, so page
   access, field access (`useRoles`), publish permission and validation apply like on `/api/pw/`.

## Tools

| Tool | Ability | What |
|---|---|---|
| `list_websites` | `multisite/websites-list` | The user's websites, a summary of each: name, title, role, published, hidden |
| `get_website` | `multisite/websites-get` | One website: role, URL, languages, page templates, collections, menus, globals, data tables, block types, modules that are on (documents, sheet and costs…) |
| `find_pages`, `get_page`, `create_page`, `update_page`, `trash_page` | `multisite/pages-*` | Pages, collection items and menu items of a website (JsonApi): values in every language, blocks with `json_data` as objects and the block type by name, field schema, child templates. New pages are **hidden** (published, left out of the public website, shown by front ends in development with `?env=dev`) unless `hidden: false` |
| `list_block_types` | `multisite/blocks-types` | Block types with their schemas (`BlockSchema`) |
| `list_documents`, `get_document`, `create_document`, `update_document` | `documents/*` (Documents module) | Documents |
| `list_globals`, `get_global`, `update_global` | `multisite/globals-*` | Globals (header, footer…) |
| `list_data_tables`, `get_data_table`, `create_data_table`, `update_data_table` | `multisite/data-tables-*` | Data tables |
| `list_sheet_and_costs_tables`, `get_sheet_and_costs_table`, `create_sheet_and_costs_table`, `update_sheet_and_costs_table` | `sheet-and-costs/*` (SheetAndCosts module) | Sheet and costs (a trading website's product sheet: one table per tab, its CSV per language; update sends the whole CSV) |
| `list_page_revisions`, `compare_page_revision`, `restore_page_revision` | WebsiteRevisions | Revisions |
| `list_website_snapshots`, `take_website_snapshot`, `restore_website_snapshot` | WebsiteSnapshots | Superusers only |

Files and images can't be uploaded through these tools (`fields` leave them out; change them in
the CMS). Trashing never deletes. The tools' descriptions tell the model to ask before
publishing, restoring or trashing.

1. **Abilities** with `'mcp' => true` (see `site/modules/Abilities/AGENTS.md`). Tool name:
   `mcp['name']`, or the ability name with `/` → `_` (`blueprint/find-items` → `blueprint_find-items`).
   Names must match `[A-Za-z0-9_-]{1,64}`; duplicates and invalid names are skipped and logged.
2. **Content tools** for templates that opt in, in the template's migration file:

```php
// site/RockMigrations/templates/article.php
return [
	'label' => 'Article',
	'fields' => ['title', 'summary', 'body', 'images', 'category'],
	'mcp' => ['find', 'get', 'create', 'update', 'trash'], // any subset
	'mcpFields' => ['title', 'summary', 'body', 'images', 'category'], // optional: only these
	'mcpDescription' => 'News articles shown on the website', // optional: helps the model
];
```

| Operation | Ability | Tool | Notes |
|---|---|---|---|
| `find` | `content/article-find` | `find_article` | `q`, `filter` (validated selector), `parent`, `status`, `sort`, `limit` (≤100), `start`, `fields` |
| `get` | `content/article-get` | `get_article` | `id`; all (or `mcpFields`) values |
| `create` | `content/article-create` | `create_article` | Typed field properties; `title` and required fields required; `parent` optional when only one page can hold the template (from `parentTemplates`); **unpublished unless `published: true`** |
| `update` | `content/article-update` | `update_article` | `id` + any field; only given values change |
| `trash` | `content/article-trash` | `trash_article` | Moves to trash (never deletes). `destructiveHint` |

Template names with `-` or `_` become `_` in tool names (`basic-page` → `find_basic_page`).

### MCP tab in the template editor

Setup → Templates → Edit has a read-only **MCP** tab (`hooks/template-editor-tab.php`,
`classes/TemplateTab.php`; not on system templates). It shows the template's settings with
explanations, the tools they create (tool, ability, permission), which roles can run each
tool (and whether they have `mcp-use`), how each field is seen (read/write, read-only, not in
`mcpFields`), warnings (unknown operations or fields, no `mcpDescription`, no migration file
found), and the migration code to paste. Data comes from `ContentAbilities::describe()`, which
uses the same checks as the tools (`allows()`, field kinds, `Mcp::fieldInputSchema()`).

The tab is read-only on purpose: `mcp`, `mcpFields` and `mcpDescription` decide what outside
clients can read and write, so they belong in the migration file (reviewed in git, deployed
with the schema). An admin edit would be overwritten by the next migration, or never reach
other environments. To stop exposing a template, set `'mcp' => []` (removing the key leaves
the saved value).
Every tool only reaches pages of its own template (other IDs → `not_found`).

Input schemas are typed per field (`Mcp::fieldInputSchema()`, hookable, by JsonApi kind):

| Kind | Input |
|---|---|
| text, textarea, richtext (HTML), email, url | string (`maxLength` from the field) |
| integer / float / decimal | number (min/max from the field) / string or number |
| checkbox / toggle | boolean / `true`, `false`, `null` |
| datetime | ISO 8601 string |
| options | option titles (`enum` when ≤100 options), list when multiple |
| page reference | page ID, or list of IDs (replaces the value); the description names the target templates and their `find_` tool |
| file, image | `{add: [{url, description?}], remove: [basename]}`: files are downloaded from public URLs |
| repeater | full list of `{id?, fields}` (with id: update, without: add, left out: removed); 2 levels deep |
| FieldsetPage | `{fields: {…}}` (partial) |
| comments, PageTable, layout, password, unknown kinds | left out (read-only) |

Fields the current user can't edit are left out of create/update schemas.

### Files added by URL (`classes/RemoteFile.php`)

All downloads finish before anything is saved, so a bad URL fails the whole call. Only
http/https on ports 80/443/8080/8443. URLs with credentials are rejected. Hosts must resolve
to public IPs only, and the connection is pinned to the checked IP (no DNS rebinding).
Redirects (max 3) are checked again. Size is capped by the `maxDownloadMb` setting (default
10). The extension (from the URL, or from Content-Type) must be in the field's `extensions`.
A field with `maxFiles = 1` replaces its file.

## Settings (`Mcp.config.php`)

| Key | Default | Description |
|---|---|---|
| `serverTitle` | `$config->cmsName` (`VITE_CMS_NAME`), else the host name | Shown in clients (`serverInfo.title`) |
| `instructions` | empty | Appended to the generated `initialize` instructions |
| `maxDownloadMb` | `10` | Max size of a file added by URL |

## Files

| File | Purpose |
|---|---|
| `Mcp.module.php` | JSON-RPC, tool list, hook after `Abilities::discover` that adds content abilities |
| `classes/ContentAbilities.php` | Content tool definitions, input schemas, file handling |
| `classes/RemoteFile.php` | Safe downloads |
| `hooks/user-connectors-tab.php` | **AI & MCP** tab in the user editor (user admins): what MCP is, whether this user may connect, the address, the websites the AI reaches, steps for Claude, ChatGPT, Claude Code and Cursor, the API key route, connected apps (checkboxes to disconnect) |
| `hooks/user-connectors-disconnect.php` | Disconnects the apps checked on that tab when the user is saved |
| `api/connect.get.php` | `GET /api/mcp/connect/`: `connectInfo()` for the CMS app's Account → AI apps tab |
| `classes/Server.php` | One MCP server: id, permission, title, instructions, which abilities |
| `migrations/roles/ai-agent.php` | May connect an AI app (`mcp-use`): people and accounts made for an AI agent |
| `classes/TemplateTab.php` | Read-only MCP tab in the template editor |
| `hooks/template-editor-tab.php` | `ProcessTemplate::buildEditForm`: adds the tab (AutoloadHooks) |
| `api/index.post.php` | `POST /api/mcp/` (thin: calls `handleHttp()`) |
| `migrations/permissions/mcp-use.php` | `mcp-use` |

Hookable: `Mcp::getTools()`, `Mcp::fieldInputSchema()`. Requires Auth, ApiRouter, JsonApi, Abilities,
RockMigrations. `autoload: true` (one hook in `init()`).

## Not supported (yet)

Resources, prompts, SSE streams, sessions, file uploads. OAuth 2.1 comes from the **Oauth**
module (`site/modules/Oauth/AGENTS.md`): clients that only support OAuth (Claude.ai, ChatGPT
connectors) connect as the approving person; without it, clients send an API key in the
`Authorization` header (Claude Code, Cursor, most MCP SDKs). `Mcp::serverAt($path)` (hookable)
tells OAuth which MCP server is at a path.
