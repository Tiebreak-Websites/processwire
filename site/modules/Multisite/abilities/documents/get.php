<?php

namespace ProcessWire;

/**
 * Ability: multisite/documents-get
 */
$documents = require __DIR__ . '/_documents.php';
return [
	'label' => 'Get a document',
	'description' => 'One document of a website in its stored form, every language: name, title, summary, body (rich text HTML), published, hidden, pdf per language { language: { basename, url, filesize } or null; null in a language: the PDF of the default language is used there } and modified. Translatable text is { language: text } (e.g. { "default": "Terms", "es": "Términos" }). Change it with multisite/documents-update.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'get_document', 'title' => 'Get a document'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'document'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'document' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Document name (its API path documents/{name}/, e.g. "terms")'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $documents->data($documents->document($documents->website($input['website']), $input['document'])),
];
