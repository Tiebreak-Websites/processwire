<?php namespace ProcessWire;

/**
 * A sheet and costs table
 *
 * { name, title, columns: [ { name, label } ], rows: [ { column name: text } ] }: its CSV in the
 * request language as JSON. Labels are the CSV's headers, names made from them
 * ("spread_retail_clients"). Every row has every column.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$table = $api->findSheetAndCostsTable($params['table']);
	if (!$table) throw new ApiRouterException('Table not found', 404);
	return $api->sheetAndCostsTable($table);
});
