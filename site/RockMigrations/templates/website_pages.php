<?php

namespace ProcessWire;

/**
 * Template: website_pages
 *
 * Pages container of a website ({website}/pages/), created by a hook.
 */
return [
	'label' => 'Pages',
	'icon' => 'files-o',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
	'noUnpublish' => 1,
];
