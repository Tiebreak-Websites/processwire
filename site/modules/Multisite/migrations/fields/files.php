<?php

namespace ProcessWire;

/**
 * Field: files
 *
 * Several files. On a block (blocks repeater) it holds the files the block's json_data
 * references by file name.
 */
return [
	'type' => 'file',
	'label' => 'Files',
	'extensions' => 'pdf doc docx xls xlsx ppt pptx odt ods txt csv zip',
	'maxFiles' => 0,
	'outputFormat' => 1,
	'descriptionRows' => 1,
];
