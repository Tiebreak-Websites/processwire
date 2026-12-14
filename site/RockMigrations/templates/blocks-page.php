<?php

namespace ProcessWire;

/**
 * Template: blocks-page
 *
 * A page of a website built from blocks: title and blocks (Content tab: the fields outside
 * tabs), then the SEO tab (seo field group).
 */
return [
	'label' => 'Blocks page',
	'icon' => 'cubes',
	'fields' => [
		'title',
		'default_inactive',
		'blocks',
		'tab_seo',
		'seo',
		'tab_seo_END',
	],
];
