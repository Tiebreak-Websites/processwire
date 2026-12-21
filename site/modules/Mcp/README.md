# MCP

Lets the people who use the CMS (editors, clients) and AI agent accounts work on their websites
from an AI assistant such as Claude, ChatGPT, Claude Code or Cursor. Someone connects their
assistant once, and can then ask things like *"Find last week's news on the Acme website"* or
*"Add a page about the conference, with these notes"*. The assistant acts as that person, with
their permissions.

Only content is exposed. Templates, fields and code are not.

## One server for the whole network

There is one address for every website: `https://your-site/api/mcp/`. What the assistant can
reach depends on the user it acts as:

- **Websites**: only the websites in the user's **Websites** field (superusers: all of them).
  The assistant names a website in every request and can list the user's websites.
- **Role**: what the user's website role (website-admin, website-editor) allows, as in the CMS.

## What the assistant can do

- Read websites: their pages, templates, collections, menus, globals, documents, data tables
  and block types.
- Find, read, create and update pages (including blocks), collection items and menu items, and
  move them to the trash.
- Read, create and update documents and data tables, and update globals.
- Work with the tools of website modules, such as revisions (list, compare, restore) and sheet
  and costs tables. Superusers also get website snapshots.

Safety rules:

- New pages, documents and data tables are saved **hidden**: published, but only front ends in
  development (`?env=dev`) show them. They go public only when the assistant is asked to unhide
  them, and it is told to ask first.
- **Trash** moves pages to the trash, where an editor can restore them. Nothing is deleted
  permanently.
- Images and files can't be changed through the assistant: change them in the CMS.
- Every call is logged (Setup → Logs → mcp): user, tool, outcome and the connected app.

## Giving someone access

1. In **Access → Users**, edit the user and give them the role **ai-agent**, next to their
   website role and websites. Without it they can't connect.
2. Send them to the **AI & MCP** tab of their user (or **Account → AI apps** in the CMS), which
   shows the address, the websites the assistant reaches, and the steps for each app.

### Connecting an app

- **Sign in (OAuth)**, for Claude, ChatGPT and most apps: add the address
  `https://your-site/api/mcp/` as a connector. The app opens a sign-in window in the CMS, where
  the user approves it. Connected apps are listed on the user's **AI & MCP** tab, where an
  admin can disconnect them.
- **API key**, for scripts, agents on a server or apps without a sign-in: the user makes one in
  the CMS under **Account → API keys**, or an admin does in the user editor under **API keys**
  (name a **New key** and save). Make one key per app, so one can be revoked without breaking
  the others; a key can expire after 30 days, 90 days or a year. The key (`pwk_…`) is shown
  once, so copy it right away. The app sends it as the header `Authorization: Bearer pwk_…`.
  For example, in Claude Code:

  ```bash
  claude mcp add --transport http my-site https://your-site/api/mcp/ \
    --header "Authorization: Bearer pwk_…"
  ```

### AI agents

An agent that isn't a person (a translation agent, an assistant for a client) gets its own user:
the role **ai-agent**, a website role and only the websites it may touch. Its changes show under
its own name. To connect it by sign-in, log in as that user in the sign-in window (in a private
window), or give it an API key.

## Settings

**Modules → Configure → MCP**

- **Server title**: the name shown in the AI app. Default: the network's name.
- **Instructions for the model**: house rules, for example the tone or language of content.
- **Maximum file size** for files added by URL.

Developer documentation: `AGENTS.md`.
