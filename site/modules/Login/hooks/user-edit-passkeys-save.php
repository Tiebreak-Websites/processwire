<?php

namespace ProcessWire;

/**
 * Hook: login/user-edit-passkeys-save
 *
 * Remove the passkeys a superuser checked on the user's edit screen (login/user-edit-passkeys).
 */

return [
	'hook' => 'ProcessPageEdit::processInput',
	'handler' => function (HookEvent $event) {
		if ((int) $event->arguments(1) > 0) return; // nested wrappers
		$wire = $event->wire();
		$page = $event->object->getPage();
		if (!$page instanceof User || !$wire->user->isSuperuser()) return;
		$ids = $wire->input->post('_login_passkeys_remove');
		if (!is_array($ids) || !count($ids)) return;
		/** @var Login $login */
		$login = $wire->modules->get('Login');
		foreach ($ids as $id) {
			try {
				$login->passkeys()->delete($page, (int) $id);
			} catch (LoginException $e) {
				continue; // removed already
			}
		}
		$event->object->message(sprintf(_n('Removed %d passkey', 'Removed %d passkeys', count($ids)), count($ids)));
	},
];
