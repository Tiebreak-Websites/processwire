<?php

namespace ProcessWire;

/**
 * Hook: login/auth-requires-two-factor
 *
 * Password logins through Auth (/api/auth/login/) need a 2FA code by ProcessWire's own rule:
 * the user's 2FA method, or ProcessLogin's "Force two-factor authentication" for their roles.
 */

return [
	'hook' => 'Auth::requiresTwoFactor',
	'handler' => function (HookEvent $event) {
		/** @var Login $login */
		$login = $event->wire()->modules->get('Login');
		$event->return = $login->twoFactor()->required($event->arguments(0)) !== null;
	},
];
