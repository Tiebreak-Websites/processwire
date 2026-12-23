<?php

namespace ProcessWire;

/**
 * OpenAPI details for /api/{website}/documents/…, keyed by file path relative to this folder.
 * Grouped with the website API (tag Websites). A website's own spec (/api/{website}/openapi/) has
 * them typed with its documents' names: hooks/website-openapi.php.
 */
$tags = ['tags' => ['Websites']];
$query = ['lang' => 'string'];
return [
	'index' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[document]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'summary' => 'string', 'body' => 'string', 'pdf' => 'object', 'seo' => 'object', 'published' => 'string', 'modified' => 'string'], 404 => ['message' => 'string']],
	],
];
