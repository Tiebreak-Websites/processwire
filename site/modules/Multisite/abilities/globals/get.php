<?php

namespace ProcessWire;

/**
 * Ability: multisite/globals-get
 */
$globals = require __DIR__ . '/_globals.php';
return [
	'label' => 'Get a global',
	'description' => 'One global of a website in its stored form, every language: name, title, published, hidden, schema { fields: [ { name, kind, label, required, multilanguage, … } ] }, values { field name: value } and the names of its uploaded images and files. Translatable text is { language: text } (e.g. { "default": "Hello", "es": "Hola" }); pages are IDs; images and files are file names. Change it with multisite/globals-update.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'get_global', 'title' => 'Get a global'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'global'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'global' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Global name (its API path globals/{name}/, e.g. "footer")'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $globals->data($globals->global($globals->website($input['website']), $input['global'])),
];
