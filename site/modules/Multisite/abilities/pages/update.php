<?php

namespace ProcessWire;

/**
 * Ability: multisite/pages-update
 */
$pages = require __DIR__ . '/_pages.php';
return [
	'label' => 'Update a page',
	'description' => 'Change a page, collection item or menu item of a website: field values (only those given change; a blocks page\'s json_data blocks are written as the whole list, see the schema of get_page), title, name, published, hidden or parent (move it within the website). Read it with get_page first. Ask the user before publishing or unpublishing. Returns the page as get_page does.',
	'permission' => fn(User $user) => $pages->allowed($user),
	'annotations' => ['idempotent' => true],
	'mcp' => ['name' => 'update_page', 'title' => 'Update a page'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'page'],
		'properties' => [
			'website' => $pages->websiteSchema(),
			'page' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Page ID'],
			'title' => ['description' => 'Title: a string (default language) or { language: text }'],
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'New page name: its URL changes'],
			'fields' => $pages->fieldsSchema(),
			'published' => ['type' => 'boolean', 'description' => 'Published (public on the website) or not'],
			'hidden' => ['type' => 'boolean', 'description' => 'Hidden: left out of the public website'],
			'parent' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Move under this page, collection or menu of the same website'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($pages) {
		$website = $pages->website($input['website']);
		$page = $pages->page($website, (int) $input['page']);
		$fields = $pages->fieldsIn($website, (array) ($input['fields'] ?? []), $page);
		if (array_key_exists('title', $input)) $fields['title'] = $input['title'];
		$body = array_filter([
			'name' => $input['name'] ?? null,
			'published' => $input['published'] ?? null,
			'hidden' => $input['hidden'] ?? null,
			'parent' => isset($input['parent']) ? $pages->parent($website, (int) $input['parent'])->id : null,
			'fields' => $fields ?: null,
		], fn($v) => $v !== null);
		if ($body) $pages->write(fn(JsonApi $api) => $api->updatePage($page, $body));
		return $pages->data(wire()->pages->getFresh($page->id));
	},
];
