<?php

namespace ProcessWire;

/**
 * Field: pdf
 *
 * One PDF file (e.g. the downloadable version of a document).
 */
return [
	'type' => 'file',
	'label' => 'PDF',
	'description' => 'A single PDF file.',
	'extensions' => 'pdf',
	'maxFiles' => 1,
	'outputFormat' => 2,
	'descriptionRows' => 1,
];
