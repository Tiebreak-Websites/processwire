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
 * - Email: one user per address, because it is also what they log in with. A code
 *   sent to the new address confirms it before it is saved.
 *
 * Copyright 2026 by Ivan Milincic
 */
class LoginAccount extends Wire {

	/** Session namespace */
	const ns = 'LoginAccount';

	/** Seconds after a passkey or link login in which the current password isn't asked */
	const freshSeconds = 900;

	/** Wrong current passwords per session in 15 minutes; wrong codes per code sent */
	const maxTries = 5;

	/** Seconds a code to a new email address is valid */
	const codeSeconds = 600;

	/** Seconds between two codes */
	const resendSeconds = 30;

	/** Codes per session in 15 minutes: they go to any address */
	const maxCodes = 5;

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
	 * Start changing the logged-in user's own email address: send a code to the new one
	 *
	 * Login links go to it, so it needs the same proof as a new password, and a code shows that
	 * the address is right. Nothing changes until confirmEmail(). Call it again for a new code.
	 *
	 * @param string $current As in changePassword()
	 * @throws LoginException 401 not logged in, 422 by field (current, email), 429 too many tries or
	 *   codes, 503 when it can't be sent
	 */
	public function startEmail(User $user, string $current, string $email): void {
		$this->confirm($user, $current);
		$session = $this->wire()->session;
		$email = $this->wire()->sanitizer->email($email);
		if ($email === '') throw LoginException::fields(['email' => 'Enter an email address']);
		$this->requireFreeEmail($user, $email);

		$sent = $session->getFor(self::ns, 'emailsSent');
		if (!is_array($sent) || time() - (int) $sent['since'] > self::freshSeconds) $sent = ['count' => 0, 'since' => time(), 'last' => 0];
		if (time() - (int) $sent['last'] < self::resendSeconds) throw new LoginException('Wait half a minute before asking for another code', 429);
		if ($sent['count'] >= self::maxCodes) throw new LoginException('Too many codes sent. Try again in 15 minutes.', 429);
		$session->setFor(self::ns, 'emailsSent', ['count' => $sent['count'] + 1, 'since' => $sent['since'], 'last' => time()]);

		$code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
		if (!$this->sendCode($email, $code)) {
			$this->login->log("Couldn't send $user->name a code for a new email address");
			throw new LoginException("Couldn't send the code. Try again later.", 503);
		}
		$session->setFor(self::ns, 'email', [
			'user' => $user->id, 'email' => $email, 'hash' => $this->codeHash($code), 'time' => time(), 'tries' => 0,
		]);
	}

	/**
	 * Finish changing the email address with the code sent by startEmail()
	 *
	 * Login links sent to the old address stop working.
	 *
	 * @return string The new address
	 * @throws LoginException 400 no code sent or expired, 401 not logged in, 422 by field (code,
	 *   email), 429 too many tries
	 */
	public function confirmEmail(User $user, string $code): string {
		$this->requireSelf($user);
		$session = $this->wire()->session;
		$pending = $session->getFor(self::ns, 'email');
		if (!is_array($pending) || (int) $pending['user'] !== $user->id || time() - (int) $pending['time'] > self::codeSeconds) {
			$session->removeFor(self::ns, 'email');
			throw new LoginException('The code has expired. Ask for a new one.', 400);
		}
		if ($pending['tries'] >= self::maxTries) throw new LoginException('Too many wrong codes. Ask for a new one.', 429);
		if (!hash_equals($pending['hash'], $this->codeHash(trim($code)))) {
			$pending['tries']++;
			$session->setFor(self::ns, 'email', $pending);
			throw LoginException::fields(['code' => 'That code is not right']);
		}
		$email = $pending['email'];
		$this->requireFreeEmail($user, $email); // someone may have taken it since

		$user->of(false);
		$user->set('email', $email);
		if (!$user->save('email')) throw new LoginException("Couldn't save the email address", 500);
		$session->removeFor(self::ns, 'email');
		$this->login->links()->deleteAll($user->id);
		$this->login->log("Email address changed by $user->name");
		return $email;
	}

	/** Logging in by email needs one user per address */
	protected function requireFreeEmail(User $user, string $email): void {
		$taken = $this->wire()->users->count("include=all, id!=$user->id, email=" . $this->wire()->sanitizer->selectorValue($email));
		if ($taken) throw LoginException::fields(['email' => 'Another user has this address']);
	}

	protected function codeHash(string $code): string {
		return hash_hmac('sha256', $code, (string) $this->wire()->config->userAuthSalt);
	}

	protected function sendCode(string $email, string $code): bool {
		$site = $this->login->passkeys()->rpName();
		$intro = sprintf($this->_('Enter this code to use this email address for your account on %s:'), $site);
		$valid = sprintf($this->_('The code is valid for %d minutes.'), (int) round(self::codeSeconds / 60));
		$ignore = $this->_('Not you? Ignore this email: nothing changes.');
		$e = fn(string $s) => $this->wire()->sanitizer->entities($s);
		$mail = wireMail();
		$mail->to($email)->subject(sprintf($this->_('Confirm your email address for %s'), $site))
			->body("$intro\n\n$code\n\n$valid\n$ignore\n")
			->bodyHTML('<p>' . $e($intro) . "</p><p style='font-size:28px;font-weight:bold;letter-spacing:4px'>$code</p><p>" . $e($valid) . '<br>' . $e($ignore) . '</p>');
		return (bool) $mail->send();
	}

	/**
	 * Check that it is the logged-in user, by their current password when it is required
	 *
	 * @throws LoginException
	 */
	protected function confirm(User $user, string $current): void {
		$this->requireSelf($user);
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

	/** @throws LoginException 401 */
	protected function requireSelf(User $user): void {
		if ($user->isGuest() || $user->id !== $this->wire()->user->id) throw new LoginException('Not authenticated', 401);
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
