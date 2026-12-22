---
name: processwire-mcp
description: Workflows for the Mcp module (site/modules/Mcp), the network's MCP server at /api/mcp/ that lets CMS users (editors, clients) and agent accounts work on their websites from Claude, ChatGPT, Claude Code, Cursor or other MCP clients, through OAuth (Oauth module) or a personal API key, scoped to the websites in the user's Websites field. Use when giving someone AI access (role ai-agent), setting up a user for an AI agent, connecting an AI app, adding or changing an MCP tool (site/abilities with 'mcp'), exposing a template's content tools, supporting a custom fieldtype in content tools, or when an MCP client can't connect, doesn't see a tool, reaches the wrong website or a tool call fails.
---

# ProcessWire MCP workflows

## Source of truth

- `site/modules/Mcp/AGENTS.md`: protocol, access layers, content tools, field input schemas, file downloads.
- `site/modules/Abilities/AGENTS.md`: abilities (custom tools are abilities with `'mcp' => true`).
- `site/modules/Auth/AGENTS.md` → "API keys": personal keys (`pwk_…`).
- `site/modules/Oauth/AGENTS.md`: OAuth (connectors), the consent screen in the CMS app.
- Website tools: `site/modules/Multisite/abilities/pages/` (`_pages.php`: website scope, blocks format),
  `site/modules/Multisite/abilities/websites/`, `site/modules/Multisite/abilities/blocks/`, documents, globals, data tables, sheet and costs.

This skill covers workflows only. If it disagrees with those docs, the docs win; update this skill.

The MCP server is for the **people who use the finished site**: content only. Never expose
schema, code or settings through it. For developer tooling, use AgentTools (`--at-mcp`).

## 0. One server, scoped by user

`/api/mcp/` serves the whole network. Scope comes from the **user** the request runs as: their
**Websites** field and website role (website-admin / website-editor), checked by every tool
(`Websites::hasWebsite()`, JsonApi and `site/modules/Multisite/hooks/access/`). Never scope by server or by a tool
argument alone: a website name in the input is only a choice among the user's websites.

AI access is one opt-in role, **`ai-agent`** (`site/modules/Mcp/migrations/roles/ai-agent.php`,
`mcp-use`):

| Who | Setup |
|---|---|
| A person using their own AI app | add `ai-agent` to their user (keep their website role and Websites) |
| An AI agent that isn't a person | a new user (name like `agent-acme`, an email it can receive, a strong password) with `ai-agent` + `website-editor` (or `website-admin`), Websites = only what it may touch. Nothing else marks it: its changes show under its name |

Give `ai-agent` in the admin (Access → Users), or in a site role migration for whole groups. The user's **AI & MCP**
tab shows whether they can connect and the steps; the CMS app shows the same under Account →
AI apps. OAuth itself: **`processwire-oauth`**.

## 1. Expose a content type (content tools)

**Not for website content.** Template content tools (`find_article`…) list every page of the
template, across websites; website content goes through the website tools (`find_pages`,
`get_page`, … in `site/modules/Multisite/abilities/`), which are scoped per website. `ContentAbilities` already
skips `website*` templates; don't give `blocks-page`, `basic-page`, `document`, collection item
templates or menu templates an `mcp` setting. Use this workflow only for content outside the
websites.

1. **Decide with the user**: which templates, which operations (`find`, `get`, `create`,
   `update`, `trash`), and which fields. Leave out internal fields (SEO JSON, import IDs,
   settings) with `mcpFields`. Trash is for content that editors may remove; it only ever
   moves pages to the trash.
2. **Edit the template's migration file** (never the admin):

   ```php
   // site/RockMigrations/templates/article.php
   'mcp' => ['find', 'get', 'create', 'update'],
   'mcpFields' => ['title', 'summary', 'body', 'images', 'category'], // optional
   'mcpDescription' => 'News articles shown on the website',          // optional, helps the model
   ```

   For a template that a module owns, edit the file in the module's `migrations/templates/` (or `RockMigrations/templates/`).
   To stop exposing a template, set `'mcp' => []`. Removing the key changes nothing, because
   migrations are additive.
3. **Run the migration** (`processwire-migrations`, workflow 8). Check the saved setting:
   `echo 'echo json_encode($templates->get("article")->get("mcp"));' | php index.php --at-stdin --readonly`,
   or the full picture (tools, roles per tool, field access, warnings):
   `echo 'echo json_encode($modules->get("Mcp")->content()->describe($templates->get("article")));' | php index.php --at-stdin --readonly`.
   People can see the same in the admin: the read-only **MCP** tab of the template editor.
   Don't make the tab editable; the settings stay in migration files.
4. **Make creation work without a parent**: with `parentTemplates` set and exactly one page that
   can hold the template, `create_` needs no `parent`. Otherwise the model must pass one, and the
   tool description lists the options.
5. **Check access** (workflow 2), then **test** (workflow 4) with a user of the target role.

## 2. Give someone AI access

- **A person:** add the role `ai-agent` to the user (keep their website role and Websites).
  They follow Account → AI apps in the CMS, or you send them the steps from their AI & MCP tab.
- **A user for an AI agent:** workflow 0's table. Connect it with OAuth (an admin logs in **as
  that user** on the consent screen, in a private window) or an API key (workflow 3). Check its
  reach: `list_websites` as that user must return only its websites.
- **Take access away:** remove the role (connections stop working at once: `mcp-use` is checked
  on every request), disconnect apps on the AI & MCP tab, or revoke the API key.

For content tools (workflow 1) the template access below also applies. Use migration files only
(`processwire-migrations`, workflow 3):

```php
// site/RockMigrations/roles/editor.php
return ['page-view', 'page-edit', 'page-delete', 'mcp-use'];

// site/RockMigrations/afterData.php
$rm->setTemplateAccess('article', 'editor', 'view, edit, create');
$rm->setTemplateAccess('articles', 'editor', 'view, edit, add');
```

Which tool appears for whom:

| Tool | Needs, in the template's context |
|---|---|
| `find_`, `get_` | `page-view` |
| `create_` | `page-edit` + create access on the template (+ add on the parent's template) |
| `update_` | `page-edit` |
| `trash_` | `page-delete` |

A permission only counts in a template's context when it comes from a role that has access to
that template. Publishing (`"published": true`) also needs `page-publish`, if that permission is
installed.

## 3. Connect a client

**OAuth (normal):** paste `https://site/api/mcp/` into the app (Claude: Settings → Connectors →
Add custom connector; ChatGPT: Developer mode → Create, OAuth; Claude Code: `claude mcp add
--transport http name https://site/api/mcp/`, then `/mcp` → Authenticate). The app opens the
CMS app's consent screen; the user logs in and clicks Allow.

**API key** (scripts, agents on a server, clients without OAuth):

1. The user: CMS app → **Account → API keys → New key**. Or an admin: **Access → Users → (user) →
   API keys → New key** (a name, optional expiry) **→ Save**. Copy the `pwk_…` key; it is shown
   once. One key per app. Or in PHP: `$modules->get('Auth')->createApiKey($user, 'Claude Code')['key']`.
2. Client config: URL `https://site/api/mcp/`, header `Authorization: Bearer pwk_…`. Claude Code:

   ```bash
   claude mcp add --transport http mysite https://site/api/mcp/ --header "Authorization: Bearer pwk_…"
   ```

3. A lost or leaked key: **Replace** or **Revoke** it in the same place. The old key stops working
   immediately.


## 4. Test

Automated, read-only, with a temporary user, role and key (cleaned up afterwards):

```bash
.agents/skills/processwire-mcp/scripts/mcp-smoke-test.sh https://pw.ddev.site editor
```

It checks auth failures, initialize, 202/405, tools/list, `isError` on bad input, and 403 without
`mcp-use`. It also prints the tool names the role sees, so compare them with what you expect.

Website isolation and OAuth, automated (temporary websites and users, deleted afterwards; about 30 s).
Run it after changing an MCP tool, Oauth, Auth, the access hooks or `websites`:

```bash
python3 .agents/skills/processwire-mcp/scripts/mcp-isolation-test.py https://pw.ddev.site
```

It tries every tool on a website the user doesn't have, and fails for a tool it doesn't know: add a
new tool to its `attacks()`.

By hand: make two `zz-` users on different websites (one `ai-agent`,
both `ai-agent`), and check that each one's `list_websites`, `find_pages` and `get_page` (by ID
of the other website's page) only reach its own. For OAuth, run the flow by hand (register,
authorize, approve as a logged-in user via `/api/oauth/requests/{id}/`, token with the PKCE
verifier, MCP call with the token): see `processwire-oauth`.

To test writes, call the tool by hand with a `zz-` test user's key and clean up the pages:

```bash
curl -sk -X POST https://pw.ddev.site/api/mcp/ -H 'Content-Type: application/json' \
  -H 'MCP-Protocol-Version: 2025-06-18' -H "Authorization: Bearer $KEY" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_article","arguments":{"title":"zz test"}}}'
```

Also try the result in a real client (Claude Code: `/mcp` shows the server and its tools). Check
that tool descriptions and field labels make sense to a model; they come from template and field
labels and descriptions, so improve those in the migration files.

## 5. Add a tool

Write an ability with `'mcp' => ['name' => 'verb_noun', 'title' => '…']` (`processwire-abilities`,
workflow 1). For website content, take a `website` input and resolve it with the shared helper
(`$pages = require __DIR__ . '/../pages/_pages.php'; $pages->website($input['website'])`), which
refuses websites the user doesn't have; reach pages through `$pages->page($website, $id)` and
write through JsonApi (`$pages->write(fn(JsonApi $api) => …)`), so the access hooks apply. Say in
the description when the model should ask the user first (publishing, restoring, trashing), and
mark it `'annotations' => ['destructive' => true]` or `readOnly`. Add it to `attacks()` in
`scripts/mcp-isolation-test.py`. Then mention it in
`Mcp::getInstructions()` if the model needs to know when to use it.

## 6. Support a custom fieldtype in content tools

Fields whose JsonApi kind isn't built in are left out of create/update. First make JsonApi
read and write the field (`processwire-json-api`, workflow 2). Then hook the input schema:

```php
$wire->addHookAfter('Mcp::fieldInputSchema', function (HookEvent $e) {
	[$field, $context] = $e->arguments();
	if ($e->wire()->modules->get('JsonApi')->fieldKind($field) !== 'mapMarker') return;
	$e->return = ['type' => 'object', 'description' => $context->getLabel(),
		'properties' => ['lat' => ['type' => 'number'], 'lng' => ['type' => 'number']]];
});
```

Return `null` to leave a field out.

## 7. Debug

| Symptom | Check |
|---|---|
| 401 `Authentication required` | No `Authorization` header reached PHP. Behind Apache, see `.htaccess` in `Auth/README.md` |
| 401 `Invalid API key` | Wrong, revoked or expired key (Account → API keys shows it), or the user is unpublished |
| 403 `may not use the MCP server` | No `ai-agent` role (no `mcp-use`) |
| `list_websites` empty, or `forbidden` for a website | The user's Websites field, or no website role (website-editor / website-admin) |
| OAuth app can't find the sign-in | `/.well-known/oauth-*` blocked (403 from Apache: `.htaccess` section 5A, nginx/Caddy rules): `processwire-oauth` |
| Tool missing | Template has no `mcp` value (check the saved setting, workflow 1.3); operation not listed; the user lacks the permission in the template's context (workflow 2); tool name clash (`errors` log: `Mcp: skipped ability`) |
| Field missing from create/update | Not in `mcpFields`; field access (`useRoles`) denies edit; read-only kind; custom kind (workflow 6) |
| `isError` with `invalid_input` | Read `errors`: unknown property (typo), required field, enum, or a download error under `{field}.add.{i}.url` |
| `isError` with `forbidden` | Page/field access, or publishing without `page-publish` |
| `Choose a parent` | Several or no possible parents: pass `parent`, or fix `parentTemplates`/access |
| Image URL refused | Private/local address, non-standard port, wrong extension, too large (`maxDownloadMb`) |
| What happened? | Setup → Logs → `mcp` (every call: user, tool, outcome, website/page, OAuth app), `abilities` and `auth-api-keys` |
