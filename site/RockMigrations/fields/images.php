<?php

namespace ProcessWire;

/**
 * Field: images
 *
 * Several images. On a block (blocks repeater) it holds the media the block's json_data
 * references by file name. SVG too (icons, logos): served as they are, never resized.
 */
return [
	'type' => 'image',
	'label' => 'Images',
	'extensions' => 'jpg jpeg png gif webp svg',
	'maxFiles' => 0,
	'outputFormat' => 1,
	'descriptionRows' => 1,
];
