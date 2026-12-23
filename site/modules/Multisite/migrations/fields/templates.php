<?php

namespace ProcessWire;

/**
 * Field: templates
 *
 * Template names, space separated: the page templates a website offers. The selectable templates are set by a hook (site/hooks/).
 */
return [
	'type' => 'text',
	'label' => 'Templates',
	'inputfieldClass' => 'InputfieldTextTags',
	'allowUserTags' => 0,
	'maxlength' => 2048,
];
