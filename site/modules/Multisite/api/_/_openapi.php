<?php

namespace ProcessWire;

/**
 * OpenAPI details for the Multisite endpoints, keyed by file path relative to this
 * folder (without .php and method suffix). Summary and description come from each file's
 * docblock. See site/modules/ApiRouter/README.md → "Metadata reference".
 */

// Shared shapes of the website API (site/modules/Multisite/classes/WebsiteApi.php)
// Query parameters of every website endpoint: the language, and ?schema=1 for `schema` (the
// field definitions of `data`) in responses that have values
$query = ['lang' => 'string', 'schema' => 'integer'];
$website = [
	'name' => 'string', 'title' => 'string', 'url' => 'string', 'language' => 'string',
	'languages' => 'array', 'settings' => 'object',
];
$route = [
	'id' => 'integer', 'name' => 'string', 'template' => 'string', 'title' => 'string',
	'path' => 'string', 'paths' => 'object', 'parentId' => 'integer', 'depth' => 'integer',
	'published' => 'string', 'modified' => 'string', 'link' => 'string', 'api' => 'string',
];
$page = $route + ['seo' => ['title' => 'string', 'description' => 'string', 'image' => 'object'], 'data' => 'object', 'blocks' => 'array', 'schema' => 'object'];
$item = ['id' => 'integer', 'name' => 'string', 'template' => 'string', 'title' => 'string', 'published' => 'string', 'modified' => 'string', 'data' => 'object', 'schema' => 'object'];
$tags = ['tags' => ['Websites']];

return [
	'me/websites' => [
		'auth' => true,
		'tags' => ['CMS'],
		'responses' => [200 => ['items' => 'array', 'adminUrl' => 'string', 'docsUrl' => 'string', 'astroUrl' => 'string']],
	],
	'me/api-keys' => [
		'auth' => true,
		'tags' => ['CMS'],
		'get' => [],
		'post' => ['requestBody' => ['name' => 'string', 'expiresInDays' => 'integer'], 'responses' => [201 => 'object']],
	],
	'me/api-keys/[id]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'pathParameters' => ['id' => 'integer'],
		'patch' => ['requestBody' => ['name' => 'string']],
		'delete' => [],
	],
	'cms/settings' => [
		'tags' => ['CMS'],
		'responses' => [200 => ['name' => 'string', 'theme' => 'string', 'accentColor' => 'string', 'sidebarColor' => 'string']],
	],
	'me/websites/[website]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'responses' => [200 => [
			'id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'hidden' => 'boolean', 'role' => 'string',
			'url' => 'string', 'stagingUrl' => 'string', 'dashboardHidden' => 'array', 'languages' => 'array', 'pageTemplates' => 'array',
			'collections' => 'array', 'menus' => 'array', 'dataTables' => 'array', 'globals' => 'array', 'blocks' => 'array',
		], 404 => ['message' => 'string']],
	],
	'me/websites/[website]/custom-pages' => [
		'auth' => true,
		'tags' => ['CMS'],
		'post' => [
			'requestBody' => ['from' => 'integer', 'title' => 'string', 'name' => 'string', 'parent' => 'integer'],
			'responses' => [
				201 => ['id' => 'integer', 'name' => 'string', 'title' => 'string'],
				403 => ['message' => 'string'], 404 => ['message' => 'string'], 422 => ['message' => 'string', 'errors' => 'object'],
			],
		],
	],
	'[website]/index' => $tags + [
		'parameters' => $query,
		'responses' => [200 => $website + ['pages' => 'string', 'documents' => 'string', 'menus' => 'string', 'collections' => 'string', 'globals' => 'string', 'blocks' => 'string', 'data-tables' => 'string', 'static-paths' => 'string', 'openapi' => 'string']],
	],
	'[website]/menus' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/documents' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/documents/[document]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'summary' => 'string', 'body' => 'string', 'pdf' => 'object', 'seo' => 'object', 'published' => 'string', 'modified' => 'string'], 404 => ['message' => 'string']],
	],
	'[website]/data-tables' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/data-tables/[table]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['name' => 'string', 'title' => 'string', 'columns' => 'array', 'rows' => 'array']],
	],
	'[website]/collections' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/globals' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/globals/[name]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['name' => 'string', 'title' => 'string', 'data' => 'object', 'schema' => 'object'], 404 => ['message' => 'string']],
	],
	'[website]/common' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['website' => $website, 'static-paths' => 'string']],
	],
	'[website]/static-paths' => $tags + [
		'parameters' => $query,
		'responses' => [200 => 'array'],
	],
	'[website]/pages' => $tags + [
		'parameters' => ['path' => 'string'] + $query,
		'responses' => [200 => ['total' => 'integer', 'items' => 'array']],
	],
	'[website]/pages/[id]' => $tags + [
		'parameters' => $query,
		'pathParameters' => ['id' => 'integer'],
		'responses' => [200 => $page],
	],
	'[website]/route' => $tags + [
		'parameters' => ['path' => 'string'] + $query,
		'responses' => [200 => $page, 422 => ['message' => 'string', 'errors' => 'object']],
	],
	'[website]/menus/[menu]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['name' => 'string', 'items' => 'array']],
	],
	'[website]/collections/[collection]' => $tags + [
		'parameters' => ['start' => 'integer', 'limit' => 'integer'] + $query,
		'responses' => [
			200 => ['collection' => ['name' => 'string', 'title' => 'string', 'itemTemplate' => 'string'], 'total' => 'integer', 'start' => 'integer', 'limit' => 'integer', 'items' => 'array', 'schema' => 'object'],
			422 => ['message' => 'string', 'errors' => 'object'],
		],
	],
	'[website]/collections/[collection]/[item]' => $tags + [
		'parameters' => $query,
		'responses' => [200 => $item],
	],
	'[website]/blocks' => $tags + [
		'parameters' => $query,
		'responses' => [200 => ['items' => 'array']],
	],
	'[website]/openapi' => $tags + [
		'parameters' => ['lang' => 'string'],
		'responses' => [200 => 'object'],
	],
	'[website]/openapi/ui' => $tags + [
		'operation' => ['responses' => ['200' => ['description' => 'HTML page', 'content' => ['text/html' => ['schema' => ['type' => 'string']]]]]],
	],
	// Form data, not JSON (a .form endpoint): described as raw OpenAPI. In the website spec too
	// (OpenApi::getWebsiteSpec()): front ends post it
	'network/page-templates' => [
		'auth' => true,
		'tags' => ['CMS'],
		'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string']],
	],
	'network/websites' => [
		'auth' => true,
		'tags' => ['CMS'],
		'post' => [
			'requestBody' => ['title' => 'string', 'name' => 'string', 'languages' => 'array', 'templates' => 'array'],
			'responses' => [201 => ['id' => 'integer', 'name' => 'string', 'title' => 'string'], 403 => ['message' => 'string'], 422 => ['message' => 'string', 'errors' => 'object']],
		],
	],
	'network/websites/[website]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'patch' => [
			'requestBody' => ['languages' => 'array', 'templates' => 'array'],
			'responses' => [200 => ['languages' => 'array', 'templates' => 'array'], 403 => ['message' => 'string'], 404 => ['message' => 'string'], 422 => ['message' => 'string', 'errors' => 'object']],
		],
	],
	'network/users' => [
		'auth' => true,
		'tags' => ['CMS'],
		'get' => ['responses' => [200 => ['items' => 'array', 'roles' => 'array', 'aiAgents' => 'boolean'], 403 => ['message' => 'string']]],
		'post' => [
			'requestBody' => ['email' => 'string', 'name' => 'string', 'role' => 'string', 'websites' => 'array', 'aiAgent' => 'boolean', 'password' => 'string', 'invite' => 'boolean'],
			'responses' => [201 => 'object', 403 => ['message' => 'string'], 422 => ['message' => 'string', 'errors' => 'object']],
		],
	],
	'network/users/[id]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'pathParameters' => ['id' => 'integer'],
		'patch' => [
			'requestBody' => ['email' => 'string', 'name' => 'string', 'role' => 'string', 'websites' => 'array', 'aiAgent' => 'boolean', 'active' => 'boolean'],
			'responses' => [200 => 'object', 403 => ['message' => 'string'], 404 => ['message' => 'string'], 422 => ['message' => 'string', 'errors' => 'object']],
		],
		'get' => ['responses' => [200 => 'object', 403 => ['message' => 'string'], 404 => ['message' => 'string']]],
		'delete' => [],
	],
	'network/users/[id]/password' => [
		'auth' => true,
		'tags' => ['CMS'],
		'pathParameters' => ['id' => 'integer'],
		'post' => ['requestBody' => ['password' => 'string']],
	],
	'network/users/[id]/passkeys/[passkey]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'pathParameters' => ['id' => 'integer', 'passkey' => 'integer'],
	],
	'network/users/[id]/api-keys/[key]' => [
		'auth' => true,
		'tags' => ['CMS'],
		'pathParameters' => ['id' => 'integer', 'key' => 'integer'],
	],
	'network/users/[id]/invite' => [
		'auth' => true,
		'tags' => ['CMS'],
		'pathParameters' => ['id' => 'integer'],
	],
	'network/submit-contact-form' => [
		'audience' => ['website'],
		'tags' => ['Network'],
		'responses' => [200 => ['success' => 'boolean'], 404 => ['message' => 'string'], 422 => ['message' => 'string', 'errors' => 'object'], 429 => ['message' => 'string'], 503 => ['message' => 'string']],
		'operation' => ['requestBody' => ['required' => true, 'content' => array_fill_keys(['application/x-www-form-urlencoded', 'multipart/form-data'], ['schema' => [
			'type' => 'object',
			'required' => ['website', 'name', 'email', 'message'],
			'properties' => [
				'website' => ['type' => 'string', 'description' => 'Name of the website (as in /api/{website}/)'],
				'name' => ['type' => 'string', 'maxLength' => 200],
				'email' => ['type' => 'string', 'format' => 'email', 'description' => 'The visitor\'s address: Reply-To of the email'],
				'phone' => ['type' => 'string', 'maxLength' => 50],
				'company' => ['type' => 'string', 'maxLength' => 200],
				'subject' => ['type' => 'string', 'maxLength' => 200],
				'message' => ['type' => 'string', 'maxLength' => 10000],
				'page' => ['type' => 'string', 'description' => 'URL of the page the form was sent from'],
				'form' => ['type' => 'string', 'maxLength' => 100, 'description' => 'Which form of the website it is, shown in the inbox (default: contact)'],
				'homepage' => ['type' => 'string', 'description' => 'Honeypot: keep it hidden and empty'],
			],
			'additionalProperties' => ['description' => 'Fields of the form\'s own (budget, date…): kept in the inbox'],
		]])]],
	],
];
