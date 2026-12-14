<?php namespace ProcessWire;

/**
 * Block types of the website
 *
 * [ { name, title } ]: what a page's `blocks[].type` can be. With `?schema=1` each has its
 * `schema`, the shape of `blocks[].data`, e.g. to generate front-end types or check that a
 * component exists for every block type.
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->blockTypes()]);
