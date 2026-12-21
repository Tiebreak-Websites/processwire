<?php

namespace ProcessWire;

/**
 * OpenAPI details for /api/{website}/blueprint/…, keyed by file path relative to this folder.
 * Grouped with the website API (tag Websites). `settings` is typed per website in the website's
 * own spec (/api/{website}/openapi/, Multisite's WebsiteOpenApi) from the module's settings.
 */
$tags = ['tags' => ['Websites']];
$query = ['lang' => 'string'];
// BlueprintItemPage::toApi(); in a list also `api`, the item's endpoint
$item = fn(bool $list) => [
	'type' => 'object',
	'required' => array_merge(['id', 'name', 'title', 'summary', 'body', 'image'], $list ? ['api'] : []),
	'properties' => [
		'id' => ['type' => 'integer'],
		'name' => ['type' => 'string'],
		'title' => ['type' => 'string'],
		'summary' => ['type' => 'string'],
		'body' => ['type' => 'string', 'contentMediaType' => 'text/html'],
		'image' => ['oneOf' => [['$ref' => '#/components/schemas/Image'], ['type' => 'null']]],
	] + ($list ? ['api' => ['type' => 'string', 'format' => 'uri']] : []),
];
$json = fn(array $schema) => ['content' => ['application/json' => ['schema' => $schema]]];
return [
	'index' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['settings' => 'object', 'items' => 'array'], 404 => ['message' => 'string']],
		'operation' => ['responses' => ['200' => $json([
			'type' => 'object',
			'required' => ['settings', 'items'],
			'properties' => [
				'settings' => ['type' => 'object', 'description' => 'The website\'s Blueprint settings (typed in the website\'s own spec)'],
				'items' => ['type' => 'array', 'items' => $item(true)],
			],
		])]],
	],
	'items/[name]' => $tags + [
		'parameters' => $query,
		'responses' => [404 => ['message' => 'string']],
		'operation' => ['responses' => ['200' => ['description' => 'Response 200'] + $json($item(false))]],
	],
];
