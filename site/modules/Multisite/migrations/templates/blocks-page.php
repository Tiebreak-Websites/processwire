<?php

namespace ProcessWire;

/**
 * Template: blocks-page
 *
 * A page of a website built from blocks: title and blocks (Content tab: the fields outside
 * tabs), then the SEO tab (seo field group). Its blocks are its json_data, their files its
 * images and files (PageBlocks, site/modules/Multisite/classes/PageBlocks.php).
 */
return [
	'label' => 'Blocks page',
	'icon' => 'cubes',
	'fields' => [
		'title',
		'default_inactive',
		// The format is site/modules/Multisite/classes/PageBlocks.php. No description: the CMS shows it to editors
		'json_data' => ['label' => 'Blocks', 'description' => ''],
		'images' => ['label' => 'Block images', 'description' => 'Files the blocks\' values name.'],
		'files' => ['label' => 'Block files', 'description' => 'Files the blocks\' values name.'],
		'tab_seo',
		'seo',
		'tab_seo_END',
	],
];
