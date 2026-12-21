<?php namespace ProcessWire;

/**
 * Data tables of the website
 *
 * `items` [ { name, title, api } ], `api` being the table's endpoint (its columns and rows).
 * Empty when the website's data tables are turned off (its data-tables page is unpublished).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->dataTableList()]);
