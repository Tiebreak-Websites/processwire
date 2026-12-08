# CMS

The editor app of the headless multisite CMS: edit the pages, collections, menus and block
types of every website the ProcessWire core manages (see `../site/AGENTS.md`).

- **Websites:** switch between them in the top-left menu. You see the websites in your user's
  Websites field (roles website-admin or website-editor); superusers see all of them.
- **Pages:** the website's page tree. A page is built from **blocks**: add, reorder (drag or
  the Move menu) and edit them, each in its own dialog. The page named "home" is the home page.
- **Collections:** one table per collection, with the columns and order set on the collection.
- **Menus:** menu items that link to a page or another address; items can have submenus.
- **Blocks** (website admins): the block builder: the website's block types and their fields.
- **Website settings** (website admins): name, address and settings fields. Languages and page
  templates are set in the ProcessWire admin (superusers).

Forms show the template's fields as set up in ProcessWire, including repeaters, images, files,
field groups and translations.

## Development

Node runs in DDEV. The dev server starts with `ddev start` at https://cms.ddev.site and sends
`/api/` to ProcessWire (`CMS_API_PROXY` in the project's `.env`).

```bash
ddev cms typecheck
ddev cms lint
ddev cms build        # production build in dist/, with VITE_API_URL from .env
ddev cms install      # npm install
```

Test users of the Example website (`ddev exec php site/seeds/example.php`): `example-admin`
and `example-editor`, password `example-password-1`.

See `AGENTS.md` for the structure and conventions.
