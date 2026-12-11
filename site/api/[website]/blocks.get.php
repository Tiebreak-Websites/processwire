<?php namespace ProcessWire;

/**
 * Block types of the website
 *
 * [ { name, title, schema } ]: what a page's `blocks[].type` can be and the shape of
 * `blocks[].data`, e.g. to generate front-end types or check that a component exists for
 * every block type.
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->blockTypes()]);
