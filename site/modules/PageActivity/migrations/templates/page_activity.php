<?php

namespace ProcessWire;

/**
 * Template: page_activity
 *
 * One activity of its parent page (PageActivity module): when and by whom are the page's own
 * created date and user. A template has activities when it lists page_activity in its
 * childTemplates. Access is the parent page's.
 */
return [
	'label' => 'Activity',
	'icon' => 'list-ul',
	'pageLabelField' => 'message',
	'fields' => [
		'message' => ['label' => 'Activity', 'collapsed' => Inputfield::collapsedNoLocked],
		'activity_type' => ['collapsed' => Inputfield::collapsedNoLocked],
	],
	'noChildren' => 1,
	// Not added by hand: PageActivity::add() makes them
	'noParents' => 1,
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
