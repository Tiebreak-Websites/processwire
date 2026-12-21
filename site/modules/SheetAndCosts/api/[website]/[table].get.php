<?php namespace ProcessWire;

/**
 * A sheet and costs table
 *
 * { name, title, columns: [ { name, label } ], rows: [ { column name: text } ] }: its CSV in the
 * request language as JSON. Labels are the CSV's headers, names made from them
 * ("spread_retail_clients"). Every row has every column.
 */
$sheets = new SheetAndCostsApi(WebsiteApi::forRequest($params['website']));
return $sheets->api->cached(function () use ($sheets, $params) {
	$table = $sheets->find($params['table']);
	if (!$table) throw new ApiRouterException('Table not found', 404);
	return $sheets->table($table);
});
