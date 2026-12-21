<?php

namespace ProcessWire;

/**
 * Ability: multisite/documents-update
 */
$documents = require __DIR__ . '/_documents.php';
return [
	'label' => 'Update a document',
	'description' => 'Change a document of a website: its title, summary, body (rich text HTML), name, published or hidden. Text uses the format of multisite/documents-get; a language left out of { language: text } keeps its text; leave out what stays. Its PDF versions (one per language) are changed in the CMS. Returns the document.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'update_document', 'title' => 'Update a document'],
	'annotations' => ['idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'document'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'document' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Document name (its API path documents/{name}/, e.g. "terms")'],
			'title' => $documents->textSchema('Title'),
			'summary' => $documents->textSchema('Short plain-text introduction, shown in the list of documents'),
			'body' => $documents->textSchema('Text as HTML (h2, h3, p, ul, ol, table, a, strong, em…)'),
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'New page name: its API path changes'],
			'published' => ['type' => 'boolean', 'description' => 'Published (public on the website) or not'],
			'hidden' => ['type' => 'boolean', 'description' => 'Hidden: only front ends in development mode get it'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($documents) {
		$document = $documents->document($documents->website($input['website']), $input['document']);
		$body = array_filter([
			'name' => $input['name'] ?? null,
			'published' => $input['published'] ?? null,
			'hidden' => $input['hidden'] ?? null,
			'fields' => $documents->fields($input) ?: null,
		], fn($v) => $v !== null);
		if (!$body) return $documents->data($document);
		$documents->write(fn(JsonApi $api) => $api->updatePage($document, $body));
		return $documents->data(wire()->pages->getFresh($document->id));
	},
];
