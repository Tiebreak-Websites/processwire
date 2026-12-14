<?php

namespace ProcessWire;

/**
 * OpenAPI details for site endpoints in site/api/, keyed by file path relative to this
 * folder (without .php and method suffix). Summary and description come from each file's
 * docblock. See site/modules/ApiRouter/README.md → "Metadata reference".
 */

// Shared shapes of the website API (site/classes/WebsiteApi.php)
$lang = ['lang' => 'string'];
$website = [
	'name' => 'string', 'title' => 'string', 'url' => 'string', 'language' => 'string',
	'languages' => 'array', 'settings' => 'object',
];
$route = [
	'id' => 'integer', 'name' => 'string', 'template' => 'string', 'title' => 'string',
	'path' => 'string', 'paths' => 'object', 'parentId' => 'integer', 'depth' => 'integer',
	'modified' => 'string', 'link' => 'string', 'api' => 'string',
];
$page = $route + ['seo' => ['title' => 'string', 'description' => 'string', 'image' => 'object'], 'fields' => 'object', 'blocks' => 'array'];
$item = ['id' => 'integer', 'name' => 'string', 'template' => 'string', 'title' => 'string', 'modified' => 'string', 'fields' => 'object'];
$tags = ['tags' => ['Websites']];

return [
	'me/websites' => [
		'auth' => true,
		'tags' => ['CMS'],
		'responses' => [200 => ['items' => 'array', 'adminUrl' => 'string', 'docsUrl' => 'string']],
	],
	'me/websites/[website]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'responses' => [200 => [
			'id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'hidden' => 'boolean', 'role' => 'string',
			'url' => 'string', 'accentColor' => 'string', 'dashboardHidden' => 'array', 'languages' => 'array', 'pageTemplates' => 'array',
			'collections' => 'array', 'menus' => 'array', 'dataTables' => 'array', 'globals' => 'array', 'blocks' => 'array',
		], 404 => ['message' => 'string']],
	],
	'[website]/index' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => $website + ['pages' => 'string', 'documents' => 'string', 'menus' => 'string', 'collections' => 'string', 'globals' => 'string', 'blocks' => 'string', 'data-tables' => 'string', 'static-paths' => 'string']],
	],
	'[website]/menus' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/documents' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/documents/[document]' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'summary' => 'string', 'body' => 'string', 'pdf' => 'object', 'seo' => 'object', 'modified' => 'string'], 404 => ['message' => 'string']],
	],
	'[website]/data-tables' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/data-tables/[table]' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['name' => 'string', 'title' => 'string', 'columns' => 'array', 'rows' => 'array']],
	],
	'[website]/collections' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/globals' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/globals/[name]' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['name' => 'string', 'title' => 'string', 'schema' => 'object', 'data' => 'object'], 404 => ['message' => 'string']],
	],
	'[website]/common' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['website' => $website, 'static-paths' => 'string']],
	],
	'[website]/static-paths' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => 'array'],
	],
	'[website]/pages' => $tags + [
		'parameters' => ['path' => 'string'] + $lang,
		'responses' => [200 => ['total' => 'integer', 'items' => 'array']],
	],
	'[website]/pages/[id]' => $tags + [
		'parameters' => $lang,
		'pathParameters' => ['id' => 'integer'],
		'responses' => [200 => $page],
	],
	'[website]/route' => $tags + [
		'parameters' => ['path' => 'string'] + $lang,
		'responses' => [200 => $page, 422 => ['message' => 'string', 'errors' => 'object']],
	],
	'[website]/menus/[menu]' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['name' => 'string', 'items' => 'array']],
	],
	'[website]/collections/[collection]' => $tags + [
		'parameters' => ['start' => 'integer', 'limit' => 'integer'] + $lang,
		'responses' => [
			200 => ['collection' => ['name' => 'string', 'title' => 'string', 'itemTemplate' => 'string'], 'total' => 'integer', 'start' => 'integer', 'limit' => 'integer', 'items' => 'array'],
			422 => ['message' => 'string', 'errors' => 'object'],
		],
	],
	'[website]/collections/[collection]/[item]' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => $item],
	],
	'[website]/blocks' => $tags + [
		'parameters' => $lang,
		'responses' => [200 => ['items' => 'array']],
	],
];
