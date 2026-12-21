<?php

namespace ProcessWire;

/**
 * Field: button
 *
 * A button or call to action: label, link (a page of the website or an address) and whether
 * it opens in a new tab. A field group (FieldsetPage) reusing title, link_page, link_url and
 * new_tab: on page templates as a normal field, in block types as a field group (kind
 * "group", see site/modules/Multisite/classes/BlockSchema.php).
 */
return [
	'type' => 'FieldsetPage',
	'label' => 'Button',
	'fields' => [
		'title' => [
			'label' => 'Label',
			'required' => 0,
		],
		'link_page' => ['columnWidth' => 50],
		'link_url' => ['label' => 'Or link to address', 'columnWidth' => 50],
		'new_tab',
	],
];
