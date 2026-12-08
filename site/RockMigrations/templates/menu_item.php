<?php

namespace ProcessWire;

/**
 * Template: menu_item
 *
 * A menu item: links to a page of the same website or to another address, optionally in a
 * new tab. Children are its submenu.
 */
return [
	'label' => 'Menu item',
	'icon' => 'link',
	'fields' => [
		'title' => ['label' => 'Label'],
		'link_page' => ['columnWidth' => 50],
		'link_url' => ['label' => 'Or link to address', 'columnWidth' => 50],
		'new_tab',
	],
	'parentTemplates' => ['menu', 'menu_item'],
	'childTemplates' => ['menu_item'],
	'noChangeTemplate' => 1,
];
