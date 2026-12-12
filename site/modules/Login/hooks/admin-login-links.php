<?php

namespace ProcessWire;

/**
 * Hook: login/admin-login-links
 *
 * "Email me a login link" under the admin login form (when login links are on).
 */

return [
	'hook' => 'ProcessLogin::getLoginLinks',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		if ($wire->page->template->name !== 'admin') return;
		/** @var Login $login */
		$login = $wire->modules->get('Login');
		if (!$login->get('links')) return;
		$url = $wire->config->urls->admin . 'login/?login_link=1';
		$links = $event->return;
		$links = ['login_link' => "<a href='$url'>" . wireIconMarkup('envelope-o') . ' ' . $wire->sanitizer->entities(__('Email me a login link')) . '</a>'] + $links;
		$event->return = $links;
	},
];
