<?php

namespace ProcessWire;

/**
 * Hook: login/auth-two-factor-login
 *
 * After a right password at /api/auth/login/, start the 2FA step (send the email code) and
 * answer with { authenticated: false, twoFactor: {…} }. The client finishes with
 * POST /api/login/two-factor/.
 */

return [
	'hook' => 'Auth::twoFactorLogin',
	'handler' => function (HookEvent $event) {
		/** @var Login $login */
		$login = $event->wire()->modules->get('Login');
		try {
			$event->return = $login->twoFactor()->challenge($event->arguments(0), 'password');
		} catch (LoginException $e) {
			$event->return = ['success' => false, 'message' => $e->getMessage(), 'status' => $e->getCode() ?: 400];
		}
	},
];
