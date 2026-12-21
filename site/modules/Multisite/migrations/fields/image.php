<?php

namespace ProcessWire;

/**
 * Field: image
 *
 * One image (e.g. the social sharing image of a page).
 */
return [
	'type' => 'image',
	'label' => 'Image',
	'description' => 'A single image.',
	'extensions' => 'jpg jpeg png gif webp',
	'maxFiles' => 1,
	'outputFormat' => 2,
	'descriptionRows' => 1,
];
