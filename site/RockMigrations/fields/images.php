<?php

namespace ProcessWire;

/**
 * Field: images
 *
 * Several images. On a block (blocks repeater) it holds the media the block's json_data
 * references by file name.
 */
return [
	'type' => 'image',
	'label' => 'Images',
	'extensions' => 'jpg jpeg png gif webp',
	'maxFiles' => 0,
	'outputFormat' => 1,
	'descriptionRows' => 1,
];
