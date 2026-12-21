<?php namespace ProcessWire;

/**
 * A data table
 *
 * { name, title, columns: [ { name, label, type } ], rows: [ { column name: value } ] }. Types:
 * text and textarea (in the request language), number, checkbox, url. Every row has every column.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$table = $api->findDataTable($params['table']);
	if (!$table) throw new ApiRouterException('Data table not found', 404);
	return $api->dataTable($table);
});
