<?php

namespace ProcessWire;

/**
 * Template: basic-page
 *
 * A simple page of a website: title and rich text (Content tab), then the SEO tab (seo field
 * group). ProcessWire's own template (its 404 page uses it too).
 */
return [
	'label' => 'Basic page',
	'icon' => 'file-text-o',
	'fields' => [
		'title',
		'default_inactive',
		'body' => ['label' => 'Text'],
		'tab_seo',
		'seo',
		'tab_seo_END',
	],
];
