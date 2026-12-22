<?php

namespace ProcessWire;

/**
 * Hook: oauth/disconnect-on-new-password
 *
 * A new password (Account, Network → Users, the ProcessWire admin) disconnects the user's AI
 * apps: whoever connected one with the old password loses it. They connect again by signing in.
 */

return [
	'hook' => 'Pages::savedPageOrField',
	'handler' => function (HookEvent $event) {
		$user = $event->arguments(0);
		if (!$user instanceof User || !in_array('pass', (array) $event->arguments(1), true)) return;
		/** @var Oauth $oauth */
		$oauth = $event->wire()->modules->get('Oauth');
		$n = $oauth->disconnectAll($user);
		if ($n) $event->wire()->log->save('mcp', "Disconnected $n app(s) of $user->name: new password");
	},
];
