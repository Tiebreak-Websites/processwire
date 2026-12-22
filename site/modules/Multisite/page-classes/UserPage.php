<?php namespace ProcessWire;

/**
 * UserPage: every user (page class of the user template)
 *
 * Gives network administrators (role network-administrator) a superuser's rights without the
 * superuser role: isSuperuser() is true for them, and ProcessWire and every module ask it.
 * Taking the role away (or uninstalling Multisite) takes all of it away.
 *
 * What they don't get is the ProcessWire admin (hooks/access/admin-superusers-only.php) and
 * Tracy, whose console runs PHP (Multisite::restrictTracy()). A user who also has the superuser
 * role is a superuser, admin included.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class UserPage extends User {

	/**
	 * Does the user have a superuser's rights: the superuser role or network-administrator?
	 *
	 * @return bool
	 *
	 */
	public function isSuperuser() {
		return parent::isSuperuser() || $this->hasRole(Websites::roleNetworkAdmin);
	}

	/**
	 * Is the user a network administrator: a superuser's rights by that role only, so without
	 * the ProcessWire admin?
	 *
	 * @return bool
	 *
	 */
	public function isNetworkAdministrator(): bool {
		return !parent::isSuperuser() && $this->hasRole(Websites::roleNetworkAdmin);
	}
}
