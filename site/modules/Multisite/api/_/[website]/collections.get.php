<?php namespace ProcessWire;

/**
 * Collections of the website
 *
 * `items` [ { name, title, itemTemplate, api } ], `api` being the collection's endpoint
 * (its items).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->collectionList()]);
