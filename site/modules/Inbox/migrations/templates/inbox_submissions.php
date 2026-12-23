<?php

namespace ProcessWire;

/**
 * Template: inbox_submissions
 *
 * The submissions of a website ({website}/inbox/submissions/), newest first.
 */
return [
	'label' => 'Submissions',
	'icon' => 'envelope',
	'fields' => ['title'],
	'parentTemplates' => ['inbox'],
	'childTemplates' => ['inbox_submission'],
	'sortfield' => '-created',
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
