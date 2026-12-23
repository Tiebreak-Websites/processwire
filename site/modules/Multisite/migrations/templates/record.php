<?php

namespace ProcessWire;

/**
 * Template: record
 *
 * A generic collection item: title, key and value. For simple lists such as options and types
 * (a collection "Account types" with a record per type), shared by any number of collections, so
 * they need no item template of their own. Tagged as an item template (Websites::itemTemplateTag);
 * the collection builder never deletes it (Websites::coreItemTemplates).
 */
return [
	'label' => 'Record',
	'icon' => 'tag',
	'tags' => 'collections',
	'fields' => [
		'title',
		'default_inactive',
		'key',
		'value',
	],
	'parentTemplates' => ['collection'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
