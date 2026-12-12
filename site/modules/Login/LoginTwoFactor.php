<?php

namespace ProcessWire;

/**
 * Two-factor authentication of the Login module, for the API (the CMS app)
 *
 * - The 2FA step of a login: challenge() after the password or a login link, then verify()
 *   with the code (resend() for email codes). The pending login is kept in the session for 10
 *   minutes, 5 tries. Passkey logins never get here.
 * - The current user's 2FA: status(), turning the authenticator app or email codes on, new
 *   recovery codes and turning 2FA off (both need a current code).
 *
 * Who needs 2FA is ProcessWire's own rule: the user's tfa_type, or ProcessLogin's "Force
 * two-factor authentication" for their roles (required()). The admin runs its own 2FA step
 * with the same modules, settings and codes.
 *
 * Copyright 2026 by Ivan Milincic
 */
class LoginTwoFactor extends Wire {

	/** Session namespace */
	const ns = 'LoginTwoFactor';

	/** Seconds a pending login or setup stays valid */
	const ttl = 600;

	/** Codes that may be tried for one pending login */
	const maxTries = 5;

	/** Seconds between two email codes */
	const resendSeconds = 30;

	public function __construct(protected Login $login) {
		parent::__construct();
	}

	/* ---------------------------------------------------------------------------------- */
	/* The 2FA step of a login                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The user's Tfa module when they must enter a code, else null
	 *
	 * Their own choice (tfa_type), or forced for their roles in ProcessLogin's settings (then
	 * a method that can be turned on without them, email codes, is turned on as in the admin).
	 */
	public function required(User $user): ?Tfa {
		$modules = $this->wire()->modules;
		if (!count($modules->findByPrefix('Tfa'))) return null;
		$config = $modules->getConfig('ProcessLogin');
		$tfa = $this->wire(new Tfa());
		$autoType = (string) ($config['tfaAutoType'] ?? '');
		$tfa->autoType = $autoType !== '0' ? $autoType : '';
		$tfa->autoRoleIDs = (array) ($config['tfaAutoRoleIDs'] ?? []);
		$module = $tfa->getModule($user);
		if (!$module instanceof Tfa || $module->className() === 'Tfa') return null;
		return $module->enabledForUser($user, $module->getUserSettings($user)) ? $module : null;
	}

	/**
	 * Start the 2FA step for a user who proved who they are (password or login link)
	 *
	 * Sends the code for email codes. Not logged in yet: the client sends the code to verify().
	 *
	 * @param string $method How they proved it: password | link
	 * @param Tfa|null $tfa The user's module, from required()
	 * @return array {success: true, authenticated: false, user: null, access: null, twoFactor: {…}}
	 * @throws LoginException 403 for a 2FA method of another module, 503 when the code can't be sent
	 */
	public function challenge(User $user, string $method, ?Tfa $tfa = null): array {
		$tfa ??= $this->required($user);
		if (!$tfa) throw new LoginException('Two-factor authentication is off for this account', 400);
		$this->requireOurs($tfa);
		$this->wire()->session->removeFor(self::ns, 'pending');
		/** @var Tfa|LoginTfa $tfa */
		if (!$tfa->apiStart($user)) throw new LoginException("Couldn't send the code. Try again later.", 503);
		$this->wire()->session->setFor(self::ns, 'pending', [
			'user' => $user->id,
			'type' => $tfa->className(),
			'method' => $method,
			'time' => time(),
			'sent' => time(),
			'tries' => 0,
		]);
		$this->login->log("2FA code asked of $user->name ($method)");
		return ['success' => true, 'authenticated' => false, 'user' => null, 'access' => null, 'twoFactor' => $this->describe($tfa, $user)];
	}

	/**
	 * Finish the pending login with a code (or a recovery code)
	 *
	 * @return array Auth::loginResponse()
	 * @throws LoginException 400 no pending login, 401 wrong code, 429 too many tries
	 */
	public function verify(string $code): array {
		[$user, $tfa, $pending] = $this->pending();
		$session = $this->wire()->session;
		if ($pending['tries'] >= self::maxTries) {
			$session->removeFor(self::ns, 'pending');
			throw new LoginException('Too many wrong codes. Log in again.', 429);
		}
		$pending['tries']++;
		$session->setFor(self::ns, 'pending', $pending);

		/** @var Tfa|LoginTfa $tfa */
		$valid = $tfa->apiVerify($user, $code);
		if ($valid !== true) {
			$this->login->log("Wrong 2FA code for $user->name");
			throw new LoginException($valid === 0 ? 'That code expired or was used. Use a new one.' : 'That code is not right', 401);
		}
		$session->removeFor(self::ns, 'pending');
		$this->login->forceLogin($user, "$pending[method] + 2FA");
		/** @var Auth $auth */
		$auth = $this->wire()->modules->get('Auth');
		$auth->applyRequestLanguage();
		return $auth->loginResponse($this->wire()->user);
	}

	/**
	 * Send a new email code for the pending login
	 *
	 * @return array The twoFactor part of challenge()
	 * @throws LoginException 400 no pending login or not email codes, 429 too soon
	 */
	public function resend(): array {
		[$user, $tfa, $pending] = $this->pending();
		/** @var Tfa|LoginTfa $tfa */
		if ($tfa->apiType() !== 'email') throw new LoginException('Codes come from your authenticator app', 400);
		if (time() - $pending['sent'] < self::resendSeconds) throw new LoginException('Wait a moment before asking for another code', 429);
		if (!$tfa->apiStart($user)) throw new LoginException("Couldn't send the code. Try again later.", 503);
		$pending['sent'] = time();
		$this->wire()->session->setFor(self::ns, 'pending', $pending);
		return $this->describe($tfa, $user);
	}

	/**
	 * Admin: start core's 2FA step for a user who used a login link (redirects to it)
	 *
	 * @throws LoginException 403 for a 2FA method of another module
	 */
	public function startAdmin(User $user, string $loginUrl): void {
		$tfa = $this->required($user);
		if (!$tfa) return;
		$this->requireOurs($tfa);
		/** @var Tfa|LoginTfa $tfa */
		$tfa->adminStart($user, $loginUrl);
	}

	/**
	 * @return array{0: User, 1: Tfa, 2: array}
	 * @throws LoginException 400
	 */
	protected function pending(): array {
		$pending = $this->wire()->session->getFor(self::ns, 'pending');
		if (!is_array($pending) || time() - (int) $pending['time'] > self::ttl) {
			throw new LoginException('The login expired. Log in again.', 400);
		}
		$user = $this->wire()->users->get((int) $pending['user']);
		$tfa = $this->wire()->modules->get((string) $pending['type']);
		if (!$user instanceof User || !$user->id || !$tfa instanceof Tfa) throw new LoginException('The login expired. Log in again.', 400);
		return [$user, $tfa, $pending];
	}

	/** What the client shows in the 2FA step */
	protected function describe(Tfa $tfa, User $user): array {
		/** @var Tfa|LoginTfa $tfa */
		$type = $tfa->apiType();
		return [
			'type' => $type,
			'email' => $type === 'email' ? $this->maskEmail((string) $user->email) : null,
			'recoveryCodes' => $type === 'authenticator',
			'expires' => date('c', time() + self::ttl),
		];
	}

	/** @throws LoginException 403 */
	protected function requireOurs(Tfa $tfa): void {
		if (!in_array(LoginTfa::class, class_uses($tfa), true)) {
			throw new LoginException("This account's two-factor method works only in the ProcessWire admin", 403);
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* The current user's 2FA settings                                                    */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The user's 2FA: which method is on and which can be chosen
	 *
	 * @return array{enabled: ?string, other: ?string, methods: array, email: string, recoveryCodesLeft: ?int}
	 */
	public function status(User $user): array {
		$modules = $this->wire()->modules;
		$current = Tfa::getUserTfaType($user, true);
		$enabled = null;
		$other = null;
		if ($current instanceof Tfa) {
			if (in_array(LoginTfa::class, class_uses($current), true)) $enabled = $current->apiType();
			else $other = $current->getTfaTypeTitle(); // another module's method: change it in the admin
		}
		$methods = [];
		foreach (Login::tfaModules as $name) {
			if (!$modules->isInstalled($name)) continue;
			/** @var Tfa|LoginTfa $module */
			$module = $modules->get($name);
			$methods[] = ['type' => $module->apiType(), 'title' => $module->getTfaTypeTitle(), 'summary' => $module->getTfaTypeSummary()];
		}
		$left = null;
		if ($enabled === 'authenticator') {
			/** @var TfaAuthenticator $authenticator */
			$authenticator = $modules->get('TfaAuthenticator');
			$left = $authenticator->recoveryCodesLeft($user);
		}
		return ['enabled' => $enabled, 'other' => $other, 'methods' => $methods, 'email' => (string) $user->email, 'recoveryCodesLeft' => $left];
	}

	/**
	 * Start turning on the authenticator app: a new secret, its QR code and URI
	 *
	 * @return array{secret: string, uri: string, qrCode: string}
	 */
	public function setupAuthenticator(User $user): array {
		$this->requireOff($user);
		/** @var TfaAuthenticator $authenticator */
		$authenticator = $this->tfaModule('TfaAuthenticator');
		$secret = $authenticator->newSecret();
		$this->wire()->session->setFor(self::ns, 'setup', ['type' => 'authenticator', 'user' => $user->id, 'secret' => $secret, 'time' => time()]);
		$uri = $authenticator->provisioningUri($user, $secret);
		return ['secret' => $secret, 'uri' => $uri, 'qrCode' => $authenticator->qrCode($uri)];
	}

	/**
	 * Turn on the authenticator app with a code it shows for the new secret
	 *
	 * @return array status() plus recoveryCodes (shown once)
	 * @throws LoginException 400 no setup started, 422 wrong code
	 */
	public function enableAuthenticator(User $user, string $code): array {
		$this->requireOff($user);
		$setup = $this->setup($user, 'authenticator');
		/** @var TfaAuthenticator $authenticator */
		$authenticator = $this->tfaModule('TfaAuthenticator');
		if (!$authenticator->validTotp($setup['secret'], trim($code))) throw new LoginException('That code is not right', 422);
		$codes = $authenticator->enable($user, $setup['secret']);
		$this->wire()->session->removeFor(self::ns, 'setup');
		return $this->status($user) + ['recoveryCodes' => $codes];
	}

	/**
	 * Start turning on email codes: send a code to confirm the address
	 *
	 * @throws LoginException 422 without an email address, 503 when it can't be sent
	 */
	public function setupEmail(User $user): array {
		$this->requireOff($user);
		if ((string) $user->email === '') throw new LoginException('Add an email address to your account first', 422);
		/** @var TfaEmailCode $email */
		$email = $this->tfaModule('TfaEmailCode');
		$code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
		if (!$email->sendCode($user, $code, 'confirm')) throw new LoginException("Couldn't send the code. Try again later.", 503);
		$this->wire()->session->setFor(self::ns, 'setup', [
			'type' => 'email', 'user' => $user->id, 'time' => time(),
			'hash' => hash_hmac('sha256', $code, (string) $this->wire()->config->userAuthSalt),
		]);
		return ['email' => $this->maskEmail((string) $user->email)];
	}

	/**
	 * Turn on email codes with the code sent by setupEmail()
	 *
	 * @throws LoginException 400 no setup started, 422 wrong code
	 */
	public function enableEmail(User $user, string $code): array {
		$this->requireOff($user);
		$setup = $this->setup($user, 'email');
		$hash = hash_hmac('sha256', trim($code), (string) $this->wire()->config->userAuthSalt);
		if (!hash_equals($setup['hash'], $hash)) throw new LoginException('That code is not right', 422);
		/** @var TfaEmailCode $email */
		$email = $this->tfaModule('TfaEmailCode');
		$email->enable($user);
		$this->wire()->session->removeFor(self::ns, 'setup');
		return $this->status($user);
	}

	/**
	 * Email the user a code to confirm a change (turning 2FA off) when they use email codes
	 *
	 * @throws LoginException 400 when the user doesn't use email codes
	 */
	public function sendCode(User $user): array {
		$tfa = $this->current($user);
		/** @var Tfa|LoginTfa $tfa */
		if ($tfa->apiType() !== 'email') throw new LoginException('Codes come from your authenticator app', 400);
		$last = (int) $this->wire()->session->getFor(self::ns, 'codeSent');
		if (time() - $last < self::resendSeconds) throw new LoginException('Wait a moment before asking for another code', 429);
		if (!$tfa->apiStart($user)) throw new LoginException("Couldn't send the code. Try again later.", 503);
		$this->wire()->session->setFor(self::ns, 'codeSent', time());
		return ['email' => $this->maskEmail((string) $user->email)];
	}

	/**
	 * Turn 2FA off, confirmed with a current code (or a recovery code)
	 *
	 * @throws LoginException 422 wrong code
	 */
	public function disable(User $user, string $code): array {
		$tfa = $this->current($user);
		$this->confirm($user, $tfa, $code);
		/** @var Tfa $tfa */
		$tfa->saveUserSettings($user, ['enabled' => false]);
		$user->of(false);
		$user->set(Tfa::userFieldName, 0);
		$user->save(Tfa::userFieldName, ['quiet' => true]);
		$user->setQuietly('_tfa_settings', null);
		$this->login->log("2FA turned off for $user->name");
		return $this->status($user);
	}

	/**
	 * New recovery codes for the authenticator app, confirmed with a current code
	 *
	 * @return array{recoveryCodes: string[]}
	 */
	public function regenerateRecoveryCodes(User $user, string $code): array {
		$tfa = $this->current($user);
		if (!$tfa instanceof TfaAuthenticator) throw new LoginException('Recovery codes are only for the authenticator app', 400);
		$this->confirm($user, $tfa, $code);
		return ['recoveryCodes' => $tfa->regenerateRecoveryCodes($user)];
	}

	/** @throws LoginException 422 */
	protected function confirm(User $user, Tfa $tfa, string $code): void {
		/** @var Tfa|LoginTfa $tfa */
		if ($tfa->apiVerify($user, $code) !== true) throw new LoginException('That code is not right', 422);
	}

	/**
	 * The user's 2FA module, one of ours
	 *
	 * @throws LoginException 400 when 2FA is off, 403 for another module's method
	 */
	protected function current(User $user): Tfa {
		$tfa = Tfa::getUserTfaType($user, true);
		if (!$tfa instanceof Tfa) throw new LoginException('Two-factor authentication is off', 400);
		$this->requireOurs($tfa);
		return $this->wire()->modules->get($tfa->className());
	}

	/** @throws LoginException 409 when 2FA is on already */
	protected function requireOff(User $user): void {
		if ($user->isGuest()) throw new LoginException('Not authenticated', 401);
		if (Tfa::getUserTfaType($user)) throw new LoginException('Two-factor authentication is on already. Turn it off first to change the method.', 409);
	}

	/** @throws LoginException 400 */
	protected function setup(User $user, string $type): array {
		$setup = $this->wire()->session->getFor(self::ns, 'setup');
		if (!is_array($setup) || $setup['type'] !== $type || (int) $setup['user'] !== $user->id || time() - (int) $setup['time'] > self::ttl) {
			throw new LoginException('Start again', 400);
		}
		return $setup;
	}

	/** @throws LoginException 404 when the module isn't installed */
	protected function tfaModule(string $name): Tfa {
		$module = $this->wire()->modules->isInstalled($name) ? $this->wire()->modules->get($name) : null;
		if (!$module instanceof Tfa) throw new LoginException('This two-factor method is not available', 404);
		return $module;
	}

	/** j•••@example.com */
	public function maskEmail(string $email): string {
		if (!str_contains($email, '@')) return '';
		[$name, $domain] = explode('@', $email, 2);
		return mb_substr($name, 0, 1) . str_repeat('•', max(2, min(6, mb_strlen($name) - 1))) . "@$domain";
	}
}
