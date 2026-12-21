<?php namespace ProcessWire;

/**
 * OpenAPI spec of the website
 *
 * The website API (every endpoint below /api/{website}/ and the contact form) for this website,
 * typed from its own content: its page templates, block types (a union on `type`),
 * collections, globals, data tables and the website modules that are on for it. Only what the
 * public sees (hidden content with ?env=dev in development). For generating front-end types:
 * `npx openapi-typescript https://cms.example.com/api/{website}/openapi/ -o src/api.d.ts`.
 * Docs: /api/{website}/openapi/ui/.
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => $api->wire(new WebsiteOpenApi($api))->build(), WebsiteOpenApi::cacheVariant());
