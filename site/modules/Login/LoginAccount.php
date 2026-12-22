<?php

namespace ProcessWire;

/**
 * A user changes their own password and email address (CMS app's Account; the admin has them in
 * the Profile)
 *
 * - The current password is required, unless the user logged in with a passkey or a login link
 *   in the last 15 minutes: those who never had a password (invited by email), or forgot it,
 *   can set one that way.
 * - Password: the pass field's requirements, as in the admin. The user's other sessions end.
 * - Email: one user per address, because it is also what they log in with.
 *
 * Copyright 2026 by Ivan Milincic
 */
class LoginAccount extends Wire {

	/** Session namespace */
	const ns = 'LoginAccount';

	/** Seconds after a passkey or link login in which the current password isn't asked */
	const freshSeconds = 900;

	/** Wrong current passwords per session in 15 minutes */
	const maxTries = 5;

	public function __construct(protected Login $login) {
		parent::__construct();
	}

	/** Remember a login without a password (Login::forceLogin()) */
	public function loggedIn(User $user, string $method): void {
		$session = $this->wire()->session;
		if (str_starts_with($method, 'passkey') || str_starts_with($method, 'link')) {
			$session->setFor(self::ns, 'fresh', ['user' => $user->id, 'time' => time()]);
		} else {
			$session->removeFor(self::ns, 'fresh');
		}
	}

	/** Must the user give their current password to change something here? */
	public function currentRequired(User $user): bool {
		$fresh = $this->wire()->session->getFor(self::ns, 'fresh');
		return !is_array($fresh) || (int) $fresh['user'] !== $user->id || time() - (int) $fresh['time'] > self::freshSeconds;
	}

	/**
	 * Change the logged-in user's own password
	 *
	 * @param string $current Their current password ('' when currentRequired() is false)
	 * @throws LoginException 401 not logged in, 422 by field (current, password), 429 too many tries
	 */
	public function changePassword(User $user, string $current, string $password): void {
		$session = $this->wire()->session;
		$this->confirm($user, $current);
		$problem = $this->problem($user, $password);
		if ($problem !== '') throw LoginException::fields(['password' => $problem]);

		$user->of(false);
		$user->pass = $password;
		if (!$user->save('pass')) throw new LoginException("Couldn't save the password", 500);
		$session->removeFor(self::ns, 'tries');
		$session->removeFor(self::ns, 'fresh');
		$session->refreshUserAuthHash($user); // other sessions end, this one stays
		$this->login->log("Password changed by $user->name");
	}

	/**
	 * Change the logged-in user's own email address
	 *
	 * Login links go to it, so it needs the same proof as a new password; links sent to the old
	 * address stop working.
	 *
	 * @param string $current As in changePassword()
	 * @throws LoginException 401 not logged in, 422 by field (current, email), 429 too many tries
	 */
	public function changeEmail(User $user, string $current, string $email): void {
		$this->confirm($user, $current);
		$sanitizer = $this->wire()->sanitizer;
		$email = $sanitizer->email($email);
		if ($email === '') throw LoginException::fields(['email' => 'Enter an email address']);
		// Logging in by email needs one user per address
		$taken = $this->wire()->users->count("include=all, id!=$user->id, email=" . $sanitizer->selectorValue($email));
		if ($taken) throw LoginException::fields(['email' => 'Another user has this address']);

		$user->of(false);
		$user->set('email', $email);
		if (!$user->save('email')) throw new LoginException("Couldn't save the email address", 500);
		$this->login->links()->deleteAll($user->id);
		$this->login->log("Email address changed by $user->name");
	}

	/**
	 * Check that it is the logged-in user, by their current password when it is required
	 *
	 * @throws LoginException
	 */
	protected function confirm(User $user, string $current): void {
		if ($user->isGuest() || $user->id !== $this->wire()->user->id) throw new LoginException('Not authenticated', 401);
		if (!$this->currentRequired($user)) return;
		$session = $this->wire()->session;
		$tries = $session->getFor(self::ns, 'tries');
		if (!is_array($tries) || time() - (int) $tries['time'] > self::freshSeconds) $tries = ['count' => 0, 'time' => time()];
		if ($tries['count'] >= self::maxTries) throw new LoginException('Too many wrong passwords. Try again in 15 minutes.', 429);
		if ($current === '') throw LoginException::fields(['current' => 'Enter your current password']);
		if (!$user->pass->matches($current)) {
			$tries['count']++;
			$session->setFor(self::ns, 'tries', $tries);
			$this->login->log("Wrong current password of $user->name in Account");
			throw LoginException::fields(['current' => 'That is not your current password']);
		}
	}

	/** What is wrong with a new password by the pass field's requirements, or '' */
	public function problem(User $user, string $password): string {
		$field = $user->template->fieldgroup->getFieldContext('pass');
		$inputfield = $field ? $field->getInputfield($user, $field) : null;
		if (!$inputfield instanceof InputfieldPassword) $inputfield = $this->wire()->modules->get('InputfieldPassword');
		if ($inputfield->isValidPassword($password)) return '';
		return implode('. ', $inputfield->getErrors(true)) ?: 'Choose a stronger password';
	}
}
