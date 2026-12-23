<?php

namespace ProcessWire;

/**
 * Ability: multisite/pages-create
 */
$pages = require __DIR__ . '/_pages.php';
return [
	'label' => 'Create a page',
	'description' => 'Create a page, collection item or menu item in a website. parent: a page, collection or menu ID (default: the top of the page tree). template: one the parent allows (get_page of the parent lists childTemplates; for the page tree, pageTemplates in get_website). A collection item: parent the collection, template collection_item, its values in fields.json_data by the collection\'s fields (get_page of the collection: json_schema). Only developers create a custom-page; other users copy an existing one in the CMS (New page → Copy of). New pages are hidden: published, but left out of the public website, so front ends in development (?env=dev) show them for review. Ask the user before making one public (hidden false). Returns the page as get_page does.',
	'permission' => fn(User $user) => $pages->allowed($user),
	'mcp' => ['name' => 'create_page', 'title' => 'Create a page'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'template', 'title'],
		'properties' => [
			'website' => $pages->websiteSchema(),
			'parent' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Parent page, collection or menu ID. Default: the top of the page tree'],
			'template' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Template name'],
			'title' => ['description' => 'Title: a string (default language) or { language: text }'],
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Page name in the URL. Default: from the title'],
			'fields' => $pages->fieldsSchema(),
			'published' => ['type' => 'boolean', 'description' => 'Published. Default true (with hidden, so it shows only in development); false: unpublished, nowhere'],
			'hidden' => ['type' => 'boolean', 'description' => 'Hidden: published but left out of the public website; front ends in development (?env=dev) show it. Default true: set false to make it public (ask the user first)'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($pages) {
		$website = $pages->website($input['website']);
		$parent = $pages->parent($website, isset($input['parent']) ? (int) $input['parent'] : null);
		$fields = $pages->fieldsIn($website, (array) ($input['fields'] ?? []));
		$fields['title'] = $input['title'];
		$body = array_filter([
			'template' => wire()->sanitizer->name($input['template']),
			'parent' => $parent->id,
			'name' => $input['name'] ?? null,
			// New pages: published and hidden, so only development front ends show them
			'published' => (bool) ($input['published'] ?? true),
			'hidden' => (bool) ($input['hidden'] ?? true),
			'fields' => $fields,
		], fn($v) => $v !== null);
		$page = $pages->write(fn(JsonApi $api) => $api->createPage($body));
		return $pages->data(wire()->pages->getFresh($page->id));
	},
];
