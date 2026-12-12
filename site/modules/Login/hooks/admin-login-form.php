<?php

namespace ProcessWire;

/**
 * Hook: login/admin-login-form
 *
 * "Log in with a passkey" under the admin login form, and passkeys offered in the user name
 * field's autofill (Login.admin.js). Shown only in browsers with passkeys.
 */

return [
	'hook' => 'ProcessLogin::renderLoginForm',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$out = (string) $event->return;
		if ($out === '' || $wire->user->isLoggedin() || $wire->page->template->name !== 'admin') return;
		/** @var Login $login */
		$login = $wire->modules->get('Login');
		if (!$login->get('passkeys')) return;

		$config = $wire->config;
		$e = fn(string $s) => $wire->sanitizer->entities($s);
		$api = $config->urls->root . 'api/login/';
		/** @var InputfieldButton $button */
		$button = $wire->modules->get('InputfieldButton');
		$button->attr('id', 'LoginPasskeyButton');
		$button->attr('type', 'button');
		$button->val(__('Log in with a passkey'));
		$button->icon = 'key';
		$button->setSecondary(true);

		$markup = "<div id='LoginPasskey' hidden data-api='" . $e($api) . "' data-failed='" . $e(__('Couldn\'t log in with the passkey. Try again or use your password.')) . "'>" .
			'<p>' . $button->render() . "</p><p class='LoginPasskeyError ui-state-error-text' role='alert'></p></div>";

		$links = "<p class='pw-login-links'>";
		$event->return = str_contains($out, $links) ? str_replace($links, $markup . $links, $out) : $out . $markup;
		$config->scripts->add($config->urls('Login') . 'Login.admin.js?v=100');
	},
];
