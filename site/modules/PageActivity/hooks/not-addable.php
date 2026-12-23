<?php

namespace ProcessWire;

/**
 * Hook: page-activity/not-addable
 *
 * Nobody adds an activity as a page (admin, JsonApi, MCP): only PageActivity::add() makes
 * them, so an entry can't be forged. After the network's own access hooks (priority 200).
 */

return [
	'hook' => 'Page::addable',
	'priority' => 300,
	'handler' => function (HookEvent $event) {
		if(!$event->return) return;
		$child = $event->arguments(0);
		if($child instanceof Page) $child = $child->template;
		$name = $child instanceof Template ? $child->name : (is_string($child) ? $child : '');
		if($name === PageActivity::template) $event->return = false;
	},
];
