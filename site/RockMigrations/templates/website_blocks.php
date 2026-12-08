<?php

namespace ProcessWire;

/**
 * Template: website_blocks
 *
 * Blocks container of a website ({website}/blocks/), created by a hook.
 */
return [
	'label' => 'Blocks',
	'icon' => 'cubes',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['block'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
	'noUnpublish' => 1,
];
