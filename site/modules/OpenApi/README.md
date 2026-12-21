# OpenApi

One OpenAPI 3.1 spec for your whole ProcessWire API, with interactive docs.

- **Spec:** `https://your-site/api/openapi/`
- **Docs:** `https://your-site/api/openapi/ui/` ([Scalar](https://github.com/scalar/scalar) by default, or Swagger UI)
- **Website spec** (front-end developers, public): `https://your-site/api/openapi/website/`, docs at
  `https://your-site/api/openapi/website/ui/`

The spec combines everything the installed API modules describe:

- **Auth:** login, logout, current user (`/api/auth/*`), the session, API key and CSRF security
  schemes.
- **JsonApi:** every page, file and schema endpoint, and a **typed schema for each template**
  generated from its fields. `ArticlePage.fields.category` is typed as the referenced page,
  `gallery` as a list of repeater items, and so on.
- **ApiRouter:** your custom endpoints, from the `_openapi.php` files in `site/api/` and modules' `api/` folders.

Use it to browse and try the API, or to generate a typed front-end client:

```bash
npx openapi-typescript ./openapi.json -o src/api/schema.d.ts
```

## The website spec

With the Multisite module, front ends read content from the public website API
(`/api/{website}/…`). The website spec documents only that: every route whose first segment is
`[website]` (Multisite's endpoints and those of website modules, e.g. `/api/{website}/blueprint/`)
plus endpoints that opt in with `'audience' => ['website']` in their `_openapi.php` entry (the
contact form). No abilities, JsonApi, Auth or CMS endpoints. New website endpoints appear on
their own.

It is public, as the endpoints it describes: installing (or upgrading) OpenApi adds
`/api/openapi/website/` to Auth's **Public paths**. The full spec keeps requiring login.

Each website also has its own spec with **real types** (its collections, globals, data tables,
block types as a union on `type`, website module settings) at `/api/{website}/openapi/`, served
by Multisite:

```bash
npx openapi-typescript https://cms.example.com/api/acme/openapi/ -o src/api/schema.d.ts
```

## Installation

1. Install **Auth** first (required).
2. Copy `OpenApi/` into `site/modules/`, then Admin → Modules → Refresh → install **OpenApi**.

Installing it makes the spec require login (Modules → Auth → **Require Login** → OpenAPI),
because it describes your whole content model, and makes the website spec a public path. Log in to the admin, then open the docs page.
In the docs, "Try it out" uses your admin session and sends the CSRF token for you.

## Settings

Modules → OpenApi:

- **Docs UI:** Scalar (default) or Swagger UI. Scalar shows the per-template page unions and
  nullable fields more clearly and includes code samples (curl, fetch, PHP, …). Both load from
  cdn.jsdelivr.net at pinned versions; Scalar's telemetry and proxy are turned off.
- **API title** and **description** shown in the docs.

The docs page templates are in `views/` if you want to customize them.

## Adding your own endpoints

Give any autoload module a public `getOpenApi(): array` method that returns OpenAPI `paths`,
`components` and `tags`. OpenApi finds and merges it automatically, and your module keeps
working when OpenApi isn't installed. See [AGENTS.md](AGENTS.md) for the details.
