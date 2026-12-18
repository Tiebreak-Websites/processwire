<?php

namespace ProcessWire;

/**
 * OpenAPI details for /api/{website}/sheet-and-costs/…, keyed by file path relative to this
 * folder (a scoped source of ApiRouter: apiScopes). Grouped with the website API (tag Websites).
 */
$tags = ['tags' => ['Websites']];
$query = ['lang' => 'string'];
return [
	'index' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[table]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['name' => 'string', 'title' => 'string', 'columns' => 'array', 'rows' => 'array'], 404 => ['message' => 'string']],
	],
];
