<?php

namespace ProcessWire;

/**
 * Ability: site/documents-create
 */
$documents = require __DIR__ . '/_documents.php';
return [
	'label' => 'Create a document',
	'description' => 'Create a document in a website (terms, privacy policy, price list): title, name (its API path, from the title when left out), summary and body (rich text HTML). It starts unpublished unless published is true. Its PDF versions (one per language) are uploaded in the CMS. Returns the document.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'input' => [
		'type' => 'object',
		'required' => ['website', 'title'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'title' => $documents->textSchema('Title'),
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Page name, its API path documents/{name}/ (default: from the title)'],
			'summary' => $documents->textSchema('Short plain-text introduction, shown in the list of documents'),
			'body' => $documents->textSchema('Text as HTML (h2, h3, p, ul, ol, table, a, strong, em…)'),
			'published' => ['type' => 'boolean', 'default' => false, 'description' => 'Publish it at once (default: unpublished)'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($documents) {
		$container = $documents->container($documents->website($input['website']));
		$page = $documents->write(fn(JsonApi $api) => $api->createPage(array_filter([
			'template' => 'document',
			'parent' => $container->id,
			'name' => $input['name'] ?? null,
			'published' => $input['published'],
			'fields' => $documents->fields($input),
		], fn($v) => $v !== null)));
		return $documents->data(wire()->pages->getFresh($page->id));
	},
];
