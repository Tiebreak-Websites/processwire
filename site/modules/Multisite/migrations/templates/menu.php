<?php

namespace ProcessWire;

/**
 * Template: menu
 *
 * A menu of a website (e.g. main, footer). Its items are menu_item pages.
 */
return [
	'label' => 'Menu',
	'icon' => 'bars',
	'fields' => ['title'],
	'parentTemplates' => ['website_menus'],
	'childTemplates' => ['menu_item'],
	'noChangeTemplate' => 1,
];
