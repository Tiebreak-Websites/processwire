<?php

namespace ProcessWire;

/**
 * What the Login module's Tfa modules (TfaAuthenticator, TfaEmailCode) add to ProcessWire's Tfa
 *
 * Core's Tfa runs the admin's 2FA step itself (forms and redirects). These methods let the
 * Login module run the same step without a password (login links in the admin) and through
 * the API (the CMS app), with the same codes, settings and checks: a code can't be used twice.
 *
 * Copyright 2026 by Ivan Milincic
 */
trait LoginTfa {

	/** 'authenticator' or 'email', the method's name in the API */
	abstract public function apiType(): string;

	/**
	 * Start the 2FA step of an API login: send a code when the method sends one
	 *
	 * @return bool False when the code couldn't be sent
	 */
	public function apiStart(User $user): bool {
		return $this->startUser($user, $this->getUserSettings($user));
	}

	/**
	 * Check a code of the 2FA step, or of the user confirming who they are (turning 2FA off)
	 *
	 * @return bool|int True when valid, false when not, 0 when it was valid but expired or used
	 */
	public function apiVerify(User $user, string $code): bool|int {
		$code = trim((string) preg_replace('/\s+/', '', $code));
		if ($code === '') return false;
		$settings = $this->getUserSettings($user);
		$valid = $this->isValidUserCode($user, $code, $settings);
		$hash = $this->getUserCodeHash($user, $code);
		if ($valid === true && isset($settings['last_code']) && hash_equals((string) $settings['last_code'], $hash)) $valid = 0;
		if ($valid === true) {
			$settings = $this->getUserSettings($user); // isValidUserCode() may have changed them (recovery codes)
			$settings['last_code'] = $hash;
			$this->saveUserSettings($user, $settings);
		}
		return $valid;
	}

	/**
	 * Start the admin's 2FA step for a user who proved who they are without a password
	 * (a login link): redirects to the admin login's code form
	 *
	 * @param string $loginUrl URL of the admin login page
	 */
	public function adminStart(User $user, string $loginUrl): void {
		$this->sessionReset();
		$this->startUrl = $loginUrl;
		if (!$this->startUser($user, $this->getUserSettings($user))) {
			$this->error($this->sendCodeErrorLabel);
			$this->wire()->session->location($loginUrl);
		}
		$key = $this->getSessionKey(true);
		$this->wire()->session->location($loginUrl . '?' . $this->keyName . '=' . $key);
	}
}
