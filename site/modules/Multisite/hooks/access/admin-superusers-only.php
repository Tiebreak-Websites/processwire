<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-admin-superusers-only
 *
 * Only superusers use the ProcessWire admin, not network administrators (Websites::canUseAdmin()).
 * Other logged-in users are sent to the CMS app
 * ($config->cmsUrl, env CMS_URL). The login process stays reachable, so they can log out.
 */

return [
	'hook' => 'ProcessController::execute',
	'type' => 'before',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$user = $wire->user;
		if(!$user->isLoggedin() || Websites::instance()->canUseAdmin($user)) return;
		// The admin page's process (module name); not getProcess(), which checks permissions first
		$process = $wire->page ? (string) $wire->page->get('process') : '';
		if($process === 'ProcessLogin') return;
		$cmsUrl = (string) $wire->config->get('cmsUrl');
		if($cmsUrl !== '') $wire->session->location($cmsUrl . '/');
		throw new WirePermissionException('The ProcessWire admin is for superusers only.');
	},
];
