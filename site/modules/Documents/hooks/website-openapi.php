<?php

namespace ProcessWire;

/**
 * Hook: documents/website-openapi
 *
 * The website's own OpenAPI spec (Multisite's WebsiteOpenApi::moduleResponse()): the documents
 * endpoints typed, with the names of the website's public documents.
 */

return [
	'hook' => 'WebsiteOpenApi::moduleResponse',
	'handler' => function (HookEvent $event) {
		$rel = (string) $event->arguments(0);
		if ($rel !== 'documents' && $rel !== 'documents/{document}') return;
		/** @var WebsiteOpenApi $spec */
		$spec = $event->object;
		$names = array_column((new DocumentsApi($spec->api()))->documents(), 'name');
		$one = $rel !== 'documents';
		$properties = [
			'id' => ['type' => 'integer'],
			'name' => $spec->enum($names),
			'title' => ['type' => 'string'],
			'summary' => ['type' => 'string'],
		];
		if ($one) $properties['body'] = ['type' => 'string', 'contentMediaType' => 'text/html'];
		$properties['pdf'] = $spec->nullable($spec->ref('File'));
		if ($one) $properties['seo'] = $spec->ref($spec->seo());
		$properties['published'] = ['type' => 'string', 'format' => 'date-time'];
		$properties['modified'] = ['type' => 'string', 'format' => 'date-time'];
		if (!$one) $properties['api'] = ['type' => 'string', 'format' => 'uri'];
		$document = $spec->object($properties);
		$event->return = $one ? [$document, ['document' => $names]] : [$spec->listOf($document), []];
	},
];
