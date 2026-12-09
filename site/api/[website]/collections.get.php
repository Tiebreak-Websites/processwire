<?php namespace ProcessWire;

/**
 * Collections of the website
 *
 * `items` [ { name, title, itemTemplate, api } ], `api` being the collection's endpoint
 * (its items).
 */
return ['items' => WebsiteApi::forRequest($params['website'])->collectionList()];
