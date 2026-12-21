<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-user-page-permission
 *
 * Permissions in the context of a page ($user->hasPermission('page-move', $page)) for
 * website users: their roles' permissions apply on pages of their websites, none apply
 * elsewhere. Replaces template access for ProcessWire's own checks (move, rename, sort,
 * delete) the same way the other access hooks do for editable, addable and deleteable.
 */

return [
	'hook' => 'User::hasPagePermission',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		/** @var User $user */
		$user = $event->object;
		$page = $event->arguments(1);
		if(!$page instanceof Page) return;
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser($user)) return;
		if(!$websites->hasWebsite($websites->websiteOf($page), $user)) {
			$event->return = false;
			return;
		}
		$name = $event->arguments(0);
		$has = false;
		foreach($user->roles as $role) {
			/** @var Role $role */
			if($role->hasPermission($name)) { $has = true; break; }
		}
		$event->return = $has;
	},
];
