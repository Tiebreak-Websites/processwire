<?php

namespace ProcessWire;

/**
 * Hook: inbox/check-settings
 *
 * Before an inbox's settings are saved: notifications need valid recipients
 * (Inbox::checkSettings()). After the values are checked against their schema.
 */

return [
	'hook' => 'Pages::saveReady(template=' . Inbox::template . ')',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$container = $event->arguments(0);
		if($container->isChanged('json_data')) $event->wire()->modules->get('Inbox')->checkSettings($container);
	},
];
