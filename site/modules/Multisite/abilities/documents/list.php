<?php

namespace ProcessWire;

/**
 * Ability: multisite/documents-list
 */
$documents = require __DIR__ . '/_documents.php';
return [
	'label' => 'List documents',
	'description' => 'The documents of a website of the CMS (terms, privacy policy, price lists: rich text with an optional PDF version), in their order: name, title, published, hidden and their PDF per language { language: { basename, url, filesize } or null } (null in a language: the PDF of the default language is used there). Read one with multisite/documents-get.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'list_documents', 'title' => 'List documents'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($documents) {
		$container = $documents->container($documents->website($input['website']));
		$items = [];
		foreach ($container->children('template=document, include=all') as $document) {
			if ($document->viewable(false)) $items[] = $documents->summary($document);
		}
		return ['items' => $items];
	},
];
