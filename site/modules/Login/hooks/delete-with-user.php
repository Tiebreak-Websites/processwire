<?php

namespace ProcessWire;

/**
 * Hook: login/delete-with-user
 *
 * Deleting a user deletes their passkeys and login links.
 */

return [
	'hook' => 'Pages::deleted',
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		if (!$page instanceof User) return;
		/** @var Login $login */
		$login = $event->wire()->modules->get('Login');
		$login->passkeys()->deleteAll($page->id);
		$login->links()->deleteAll($page->id);
	},
];
