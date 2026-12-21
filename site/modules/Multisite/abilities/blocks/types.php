<?php

namespace ProcessWire;

/**
 * Ability: multisite/blocks-types
 */
$pages = require dirname(__DIR__) . '/pages/_pages.php';
return [
	'label' => 'List block types',
	'description' => 'The block types of a website with their schemas: what a block\'s data holds (a blocks page\'s json_data blocks name their type by name). Each field: name, kind (text, textarea, richtext (HTML), integer, decimal, checkbox, toggle, options (one of options[].value, or a list when multiple), datetime (ISO 8601), email, url, page (page ID), datatable (data table ID), image/file (basenames of uploaded files: change them in the CMS), repeater (a list of objects with its fields), group (an object with its fields)), label, required, multilanguage (text values as { language: text }). Use the type\'s name as block in a page\'s blocks.',
	'permission' => fn(User $user) => $pages->allowed($user),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'list_block_types', 'title' => 'List block types'],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => ['website' => $pages->websiteSchema()],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($pages) {
		$website = $pages->website($input['website']);
		$items = [];
		foreach ($website->container('blocks')->children('template=block, include=all') as $type) {
			$schema = json_decode((string) $type->getUnformatted('json_schema'), true);
			$fields = array_values(array_filter((array) ($schema['fields'] ?? []), fn($f) => ($f['kind'] ?? '') !== 'tab'));
			$items[] = ['name' => $type->name, 'title' => (string) $type->getUnformatted('title'), 'fields' => $fields];
		}
		return ['items' => $items];
	},
];
