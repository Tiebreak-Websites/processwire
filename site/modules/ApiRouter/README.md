# ApiRouter

File-based API routes for ProcessWire. Drop a PHP file in `site/api/` or in a module's `api/`
folder and it becomes an endpoint under `/api/`, protected by the **Auth** module and listed in
the **OpenApi** spec. The full reference is in [AGENTS.md](AGENTS.md).

```
site/api/contact.post.php                                → POST /api/contact/
site/api/products/[id].get.php                           → GET  /api/products/123/
site/modules/ProjectTracking/api/index.php               → /api/project-tracking/
site/modules/ProjectTracking/api/new.php                 → /api/project-tracking/new/
site/modules/ProjectTracking/api/[website]/tasks.get.php → GET  /api/acme/project-tracking/tasks/
site/modules/ProjectTracking/api/_/status.get.php        → GET  /api/status/
```

## Installation

1. Install **Auth** first (required).
2. Copy `ApiRouter/` into `site/modules/`, then Modules → Refresh → install **API Router**.
   It creates `site/api/` with an `.htaccess` that blocks direct access to the PHP files.

Login, API keys, CORS and CSRF are configured in **Modules → Auth** (Require Login → API Router).

## Writing endpoints

An endpoint file returns an array (sent as JSON), returns a string, or echoes. It has all
ProcessWire API variables plus `$params`, `$body`, `$files`, `$method`, `$apiRouter`,
`$apiModule` and `$apiClient`.

**JSON for data, multipart for uploads.** Send data as `application/json`: `$body` keeps
its types (numbers, booleans, `null`). File uploads use `multipart/form-data` with POST: files
in `$files`, text fields in `$body` (as strings). `application/x-www-form-urlencoded` gets
`415`, except in `name.form.php` endpoints, which take form data only (for webhooks and plain
HTML forms; fields arrive as strings, and the endpoint must verify its sender).

```php
<?php namespace ProcessWire;
// site/api/contact.post.php → POST /api/contact/

/**
 * Send a contact message
 */
$email   = $sanitizer->email($body['email'] ?? '');
$message = $sanitizer->textarea($body['message'] ?? '');
if (!$email || !$message) {
    throw new ApiRouterException('Validation failed', 422, array_filter([
        'email'   => $email ? null : 'A valid email is required',
        'message' => $message ? null : 'Required',
    ]));
}
$mail->new()->to('team@example.com')->from($email)->subject('Contact form')->body($message)->send();
$apiRouter->json(['success' => true], 201);
```

| Convention | Meaning |
|---|---|
| `name.php` | Any method |
| `name.get.php`, `name.post.php`, `.put`, `.patch`, `.delete` | Only that method; others get `405` |
| `name.form.php` | POST with form data only (urlencoded or multipart), e.g. webhooks; JSON gets `415`. Verify the sender |
| `folder/index.php` | The folder's own URL |
| `[id].php`, `[slug]/…` | URL parameters in `$params` |
| `_anything` | Never routed: helpers, `_openapi.php` |

Errors are JSON: throw `ApiRouterException($message, $status, $errors)`, or use
`$apiRouter->fail()`, `$apiRouter->requireLogin()`, `$apiRouter->requirePermission()`.
Unexpected exceptions return a generic `500`; details go to the `errors` log.

## Site and module endpoints

| In a module's `api/` | URL |
|---|---|
| `orders.get.php` | `/api/{module-name}/orders/` |
| `[website]/orders.get.php` | `/api/{website}/{module-name}/orders/` |
| `_/custom.get.php` | `/api/custom/` |
| `_/[website]/pages.get.php` | `/api/{website}/pages/` |
| `site/api/…` | `/api/…` (overrides a module file with the same URL and method) |

- **Module endpoints** live in `site/modules/{Module}/api/`, under the module's namespace:
  `{module-name}` is its class name in kebab-case (`ProjectTracking` → `project-tracking`).
  Only installed modules are routed.
- **Website endpoints:** a module's top-level `[website]/` folder is served at
  `/api/{website}/{module-name}/`. That name is reserved for it: for a parameter in the
  module's own namespace, use another one (`[site]/`).
- **The root:** a module's top-level folder named exactly `_` is served at `/api/` itself
  (`_/[website]/` at `/api/{website}/`). Every other name starting with `_` stays private.
- **Site endpoints** live in `site/api/` and take priority: `site/api/project-tracking/new.php`
  replaces the ProjectTracking module's `api/new.php` without touching the module.
- When two modules claim the same route and method, the first by class name keeps it and the
  other file is skipped (listed on Modules → API Router).

## Route discovery

Routes are found automatically and cached. After adding, renaming or removing files, run
**Modules → Refresh**. While `$config->debug` is on, routes are found again on every request.
**Modules → API Router** shows every route, which file serves it, overridden module files and
skipped files (invalid names, reserved paths, conflicts between modules).

## OpenAPI

With the **OpenApi** module installed, every route is in the spec at `/api/openapi/` and in
the docs at `/api/openapi/ui/`, without running any endpoint:

- the first docblock of the file becomes the summary and description
- methods come from the file name; plain files are documented as GET
- `[param]` segments become path parameters

Add request and response details in `_openapi.php` next to the endpoints (`site/api/_openapi.php`,
a module's `api/_openapi.php`, `api/[website]/_openapi.php` or `api/_/_openapi.php`), keyed by
path relative to that folder (without the module's namespace):

```php
<?php namespace ProcessWire;
// site/api/_openapi.php: metadata only, no side effects

return [
    'contact' => [
        'method'      => 'post',
        'summary'     => 'Send a contact message',
        'requestBody' => ['email' => 'string', 'message' => 'string'],
        'responses'   => [201 => ['success' => 'boolean'], 422 => ['message' => 'string', 'errors' => 'object']],
    ],
    'products/[id]' => [
        'get'            => ['responses' => [200 => ['id' => 'integer', 'title' => 'string', 'price' => 'number']]],
        'pathParameters' => ['id' => 'integer'],
    ],
];
```

### Metadata reference

An entry is one operation, a list of operations, or a map keyed by method (`get`, `post`, …;
other keys in the map apply to every method).

| Key | Type | Description |
|-----|------|-------------|
| `method` | string | HTTP method. Default `get` |
| `summary`, `description` | string | Override the docblock |
| `tags` | string[] | Default: the module name, or `Site`. Every tag operations use is declared in the spec |
| `auth` | bool | The endpoint requires login itself. Security always follows Auth's settings |
| `parameters` | array | Query parameters, `name => type` |
| `pathParameters` | array | Types of `[param]` segments, `name => type` (default `string`) |
| `requestBody` | array | JSON body fields, `name => type` |
| `responses` | array | Status code => field map (or a type) |
| `operation` | array | Raw OpenAPI operation, merged last |
| `audience` | string[] | Other specs it belongs to: `['website']` puts an endpoint outside `/api/{website}/` (a public form) in the website spec (`/api/openapi/website/`). `/api/{website}/…` routes are in it anyway |

Types: `string`/`text`, `int`/`integer`, `float`/`number`, `bool`/`boolean`, `array`,
`object`, `file`, `files`, or a nested array for an object. Request bodies are documented as
JSON, or as multipart when there's a `file`/`files` field. `404`, `500` (and `401`, `403`, `400` when they
apply) are added automatically.

## Response format

| Status | When | Body |
|---|---|---|
| 200 | Endpoint returned an array | the array as JSON |
| 400 | Invalid JSON body, or unknown `?lang` | `{"success": false, "message": "…"}` |
| 401 / 403 | Auth rejected the request, or `requireLogin()` / `requirePermission()` | `{"success": false, "message": "…"}` |
| 404 | No route | `{"success": false, "message": "Not found"}` |
| 405 | Route exists, method doesn't | `{"success": false, "message": "Method not allowed"}` + `Allow` header |
| 4xx | `ApiRouterException` | `{"success": false, "message": "…", "errors"?: {…}}` |
| 500 | Uncaught exception | `{"success": false, "message": "Server error"}` (details in the `errors` log) |

## Upgrading from 4.x

- Module endpoints are namespaced again: move `api/{module-name}/…` back to `api/…` and
  `api/[website]/{module-name}/…` to `api/[website]/…` (URLs stay the same), with their
  `_openapi.php` files (keys stay the same).
- Endpoints at `/api/` itself go in the module's `api/_/` folder.
- A module's top-level `[website]/` folder is always website endpoints: rename a parameter
  folder in the module's own namespace (`api/{module-name}/[website]/` → `api/[site]/`).
- `folderName()` is `routeName()` again; handlers have a `base` again.
- Files straight in a module's `api/` folder are routed again (under its namespace).

## Upgrading from 3.x

- `apiScopes` is gone: a module's top-level `[website]/` folder is always served at
  `/api/{website}/{module-name}/`. Rename a parameter folder of that name in the module's own
  namespace (`[website]/` → `[site]/`).
- New: `api/_/` for endpoints at `/api/` itself.
- Modules sharing one folder (e.g. a module and its Process module) no longer serve the same
  files twice under each module's name.
- `_openapi.php` may sit in any folder, keyed relative to it.

## Upgrading from 2.x

- `site/api/{route}/{endpoint}.php` overrides still work the same way.
- Module routes now come from the module **class** name and only for **installed** modules.
- Endpoint files now get all API variables, `$params`, `$body` and `$method`, and run in
  their own scope (no `$this`).
- `getRouteRegistry()` is replaced by `getRoutes()`; hook `getSources()` or `discoverRoutes()`
  instead of the old registry hook.
- `$apiRouter->notFound()` / `serverError()` are replaced by `$apiRouter->fail($message, $status)`.
- `_meta` in endpoint responses is no longer read; use `_openapi.php`.
- The module's own `api/example.php` demo endpoint was removed.
