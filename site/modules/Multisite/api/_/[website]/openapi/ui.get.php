<?php namespace ProcessWire;

/**
 * API docs of the website
 *
 * Interactive docs (the OpenApi module's docs UI, Scalar by default) of the website's OpenAPI
 * spec (/api/{website}/openapi/). HTML.
 */
$api = WebsiteApi::forRequest($params['website']);
$openApi = $modules->isInstalled('OpenApi') ? $modules->get('OpenApi') : null;
if (!$openApi instanceof OpenApi) throw new ApiRouterException('Not found', 404);
$spec = $api->cached(fn(WebsiteApi $api) => $api->wire(new WebsiteOpenApi($api))->build(), WebsiteOpenApi::cacheVariant());
header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex');
return $openApi->docsPage($spec, ($api->titleOf($api->website()) ?: $api->website()->name) . ': website API');
