<?php namespace ProcessWire;

/**
 * Sheet and costs of the website
 *
 * `items` [ { name, title, columns: [ { name, label } ], rows: [ { column name: text } ], api } ]:
 * its tables (one per tab: FX Spot, Shares…) in their order, in full, `api` being the table's
 * endpoint. Empty when the website's sheet and costs are turned off (its sheet-and-costs page
 * is deleted or unpublished).
 */
$sheets = new SheetAndCostsApi(WebsiteApi::forRequest($params['website']));
return $sheets->api->cached(fn() => ['items' => $sheets->tables()]);
