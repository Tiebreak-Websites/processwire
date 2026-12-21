<?php

namespace ProcessWire;

/**
 * Ability: multisite/documents-create
 */
$documents = require __DIR__ . '/_documents.php';
return [
	'label' => 'Create a document',
	'description' => 'Create a document in a website (terms, privacy policy, price list): title, name (its API path, from the title when left out), summary and body (rich text HTML). It starts hidden: published, but left out of the public website, so front ends in development (?env=dev) show it for review; set hidden false to make it public (ask the user first). Its PDF versions (one per language) are uploaded in the CMS. Returns the document.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'create_document', 'title' => 'Create a document'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'title'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'title' => $documents->textSchema('Title'),
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Page name, its API path documents/{name}/ (default: from the title)'],
			'summary' => $documents->textSchema('Short plain-text introduction, shown in the list of documents'),
			'body' => $documents->textSchema('Text as HTML (h2, h3, p, ul, ol, table, a, strong, em…)'),
			'published' => ['type' => 'boolean', 'default' => true, 'description' => 'Published. Default true (with hidden, so it shows only in development); false: unpublished, nowhere'],
			'hidden' => ['type' => 'boolean', 'default' => true, 'description' => 'Hidden: published but left out of the public website; front ends in development (?env=dev) show it. Default true: set false to make it public (ask the user first)'],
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
			'hidden' => $input['hidden'],
			'fields' => $documents->fields($input),
		], fn($v) => $v !== null)));
		return $documents->data(wire()->pages->getFresh($page->id));
	},
];
