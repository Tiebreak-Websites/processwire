<?php

namespace ProcessWire;

require_once __DIR__ . '/LoginPasskeys.php';
require_once __DIR__ . '/LoginLinks.php';
require_once __DIR__ . '/LoginTwoFactor.php';
require_once __DIR__ . '/LoginAccount.php';

/**
 * Login
 *
 * Ways to log in to the ProcessWire admin and the CMS app besides a password, and a second
 * factor for passwords:
 *
 * - Passkeys (WebAuthn): log in with a fingerprint, face or device PIN. A passkey is both
 *   factors, so it never asks for a 2FA code.
 * - Login links: an email with a one-time link, sent only to existing, published users.
 * - Two-factor authentication: ProcessWire's own Tfa system with two methods that come with
 *   this module, TfaAuthenticator (an authenticator app, with recovery codes) and TfaEmailCode
 *   (a code by email). The admin uses them as any Tfa module (login step, Profile); the CMS
 *   app uses the same through /api/login/two-factor/…, and Auth's /api/auth/login/ hands 2FA
 *   users to it (hooks/auth-two-factor.php).
 *
 *   Login.module.php         settings, finish() (the step every login ends with), install
 *   LoginPasskeys.php        options, register, login, list, rename, remove
 *   LoginLinks.php           send and use login links
 *   LoginTwoFactor.php       2FA step of API logins, 2FA settings of the current user (API)
 *   LoginTfa.php             trait of the two Tfa modules: API start/verify, admin start
 *   TfaAuthenticator.module.php, TfaEmailCode.module.php   the 2FA methods (installed with Login)
 *   api/                     /api/login/… (CMS app, admin scripts)
 *   hooks/                   admin login form, login link pages, Profile, user edit, cleanup
 *   Login.admin.js           WebAuthn in the admin (login form, Profile)
 *   vendor/                  lbuchs/webauthn, spomky-labs/otphp, chillerlan/php-qrcode (committed)
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 * @property int $passkeys Passkeys on (1) or off (0)
 * @property int $links Login links on (1) or off (0)
 * @property int $linkMinutes Minutes a login link stays valid
 * @property string $rpId Passkeys: relying party ID (domain); empty: derived from the hosts
 * @property string $rpName Passkeys: name the provider shows; empty: the home page title
 * @property string $origins Passkeys: other allowed origins, one per line
 * @property string $userVerification Passkeys: preferred | required
 *
 */
class Login extends WireData implements Module, ConfigurableModule {

	/** Table of passkeys */
	const tablePasskeys = 'login_passkeys';

	/** Table of login links */
	const tableLinks = 'login_links';

	/** The Tfa modules that come with this module (both use the LoginTfa trait) */
	const tfaModules = ['TfaAuthenticator', 'TfaEmailCode'];

	protected ?LoginPasskeys $passkeysService = null;
	protected ?LoginLinks $linksService = null;
	protected ?LoginTwoFactor $twoFactorService = null;
	protected ?LoginAccount $accountService = null;

	public static function getModuleInfo(): array {
		return [
			'title' => 'Login',
			'version' => 100,
			'summary' => 'Passkeys, login links by email and two-factor authentication for the admin and the CMS app',
			'author' => 'Ivan Milincic',
			'icon' => 'sign-in',
			'singular' => true,
			'autoload' => false,
			'installs' => self::tfaModules,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'Auth', 'ApiRouter', 'AutoloadHooks'],
		];
	}

	public function __construct() {
		parent::__construct();
		$this->set('passkeys', 1);
		$this->set('links', 1);
		$this->set('linkMinutes', 15);
		$this->set('rpId', '');
		$this->set('rpName', '');
		$this->set('origins', '');
		$this->set('userVerification', 'preferred');
	}

	/** Passkeys: options, registration, login, a user's passkeys */
	public function passkeys(): LoginPasskeys {
		return $this->passkeysService ??= $this->wire(new LoginPasskeys($this));
	}

	/** Login links by email */
	public function links(): LoginLinks {
		return $this->linksService ??= $this->wire(new LoginLinks($this));
	}

	/** 2FA in API logins, and the current user's 2FA settings */
	public function twoFactor(): LoginTwoFactor {
		return $this->twoFactorService ??= $this->wire(new LoginTwoFactor($this));
	}

	/** Users changing their own password and email address */
	public function account(): LoginAccount {
		return $this->accountService ??= $this->wire(new LoginAccount($this));
	}

	/** Which ways to log in are on (GET /api/login/) */
	public function methods(): array {
		return ['passkeys' => (bool) $this->get('passkeys'), 'links' => (bool) $this->get('links')];
	}

	/**
	 * End an API login: log the user in, or ask for their 2FA code first
	 *
	 * @param User $user Who proved who they are
	 * @param string $method passkey | link | password
	 * @return array Auth::loginResponse(), or the 2FA step (LoginTwoFactor::challenge())
	 * @throws LoginException 403 when the user may not log in
	 */
	public function finish(User $user, string $method): array {
		$tfa = $method === 'passkey' ? null : $this->twoFactor()->required($user);
		if ($tfa) return $this->twoFactor()->challenge($user, $method, $tfa);
		$this->forceLogin($user, $method);
		/** @var Auth $auth */
		$auth = $this->wire()->modules->get('Auth');
		$auth->applyRequestLanguage();
		return $auth->loginResponse($this->wire()->user);
	}

	/**
	 * End an admin login: log in and go to the admin, or go to the admin's 2FA code step
	 *
	 * Redirects, so it doesn't return.
	 *
	 * @throws LoginException 403 when the user may not log in
	 */
	public function finishAdmin(User $user, string $method): void {
		$loginUrl = $this->wire()->config->urls->admin . 'login/';
		if ($method !== 'passkey') $this->twoFactor()->startAdmin($user, $loginUrl); // redirects to the code step when 2FA applies
		$this->forceLogin($user, $method);
		$this->wire()->session->location($this->wire()->config->urls->admin);
	}

	/**
	 * Start the user's session (Session::allowLogin applies: unpublished users and
	 * login-disabled roles can't log in)
	 *
	 * @throws LoginException 403
	 */
	public function forceLogin(User $user, string $method): User {
		$loggedIn = $this->wire()->session->forceLogin($user);
		if (!$loggedIn instanceof User || !$loggedIn->id) {
			$this->log("Login refused for $user->name ($method): unpublished or login disabled");
			throw new LoginException("This account can't log in", 403);
		}
		$this->account()->loggedIn($loggedIn, $method);
		$this->log("Logged in $user->name with $method");
		return $loggedIn;
	}

	/** Load the libraries in vendor/ */
	public function vendor(): void {
		require_once __DIR__ . '/vendor/autoload.php';
	}

	public function log(string $message): void {
		$this->wire()->log->save('login', $message);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Install and settings                                                                */
	/* ---------------------------------------------------------------------------------- */

	public function ___install(): void {
		$config = $this->wire()->config;
		$database = $this->wire()->database;
		$database->exec('CREATE TABLE IF NOT EXISTS `' . self::tablePasskeys . "` (
			id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
			users_id INT UNSIGNED NOT NULL,
			credential_id VARCHAR(255) NOT NULL,
			public_key TEXT NOT NULL,
			sign_count INT UNSIGNED NOT NULL DEFAULT 0,
			aaguid CHAR(36) NOT NULL DEFAULT '',
			transports VARCHAR(100) NOT NULL DEFAULT '',
			backed_up TINYINT UNSIGNED NOT NULL DEFAULT 0,
			name VARCHAR(100) NOT NULL DEFAULT '',
			created DATETIME NOT NULL,
			last_used DATETIME NULL,
			UNIQUE KEY credential_id (credential_id),
			INDEX users_id (users_id)
		) ENGINE=$config->dbEngine DEFAULT CHARSET=$config->dbCharset");
		$database->exec('CREATE TABLE IF NOT EXISTS `' . self::tableLinks . "` (
			id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
			users_id INT UNSIGNED NOT NULL,
			token_hash CHAR(64) NOT NULL,
			app VARCHAR(32) NOT NULL,
			redirect VARCHAR(255) NOT NULL DEFAULT '',
			ip VARCHAR(45) NOT NULL DEFAULT '',
			created DATETIME NOT NULL,
			expires DATETIME NOT NULL,
			used DATETIME NULL,
			UNIQUE KEY token_hash (token_hash),
			INDEX users_id (users_id, created),
			INDEX ip (ip, created)
		) ENGINE=$config->dbEngine DEFAULT CHARSET=$config->dbCharset");
	}

	public function ___uninstall(): void {
		$database = $this->wire()->database;
		$database->exec('DROP TABLE IF EXISTS `' . self::tablePasskeys . '`');
		$database->exec('DROP TABLE IF EXISTS `' . self::tableLinks . '`');
	}

	public function getModuleConfigInputfields(InputfieldWrapper $inputfields): void {
		$modules = $this->wire()->modules;
		$passkeys = $this->passkeys();

		// Passkeys
		/** @var InputfieldFieldset $fs */
		$fs = $modules->get('InputfieldFieldset');
		$fs->label = $this->_('Passkeys');
		$fs->icon = 'key';
		$inputfields->add($fs);

		/** @var InputfieldCheckbox $f */
		$f = $modules->get('InputfieldCheckbox');
		$f->attr('name', 'passkeys');
		$f->label = $this->_('Log in with passkeys');
		$f->description = $this->_('Users add passkeys in their Profile (admin) or Account (CMS app), then log in with one on either login screen. A passkey replaces both the password and the 2FA code.');
		$f->attr('checked', $this->get('passkeys') ? 'checked' : '');
		$fs->add($f);

		/** @var InputfieldText $f */
		$f = $modules->get('InputfieldText');
		$f->attr('name', 'rpId');
		$f->label = $this->_('Domain (relying party ID)');
		$f->description = $this->_('The domain passkeys belong to. The admin and the CMS app must both be on it or below it (example.com covers admin.example.com and cms.example.com). Changing it makes every saved passkey stop working.');
		$f->notes = sprintf($this->_('Empty: %s (the domain the admin and the CMS app share).'), $passkeys->defaultRpId());
		$f->attr('value', (string) $this->get('rpId'));
		$f->attr('placeholder', $passkeys->defaultRpId());
		$f->showIf = 'passkeys=1';
		$fs->add($f);

		$f = $modules->get('InputfieldText');
		$f->attr('name', 'rpName');
		$f->label = $this->_('Name');
		$f->description = $this->_('Shown by the passkey provider when a passkey is added. Empty: the brand ($config->cmsName: the home page\'s title, else VITE_CMS_NAME), else the host name.');
		$f->attr('value', (string) $this->get('rpName'));
		$f->attr('placeholder', $passkeys->rpName());
		$f->showIf = 'passkeys=1';
		$fs->add($f);

		/** @var InputfieldTextarea $f */
		$f = $modules->get('InputfieldTextarea');
		$f->attr('name', 'origins');
		$f->label = $this->_('Other addresses');
		$f->description = $this->_('Origins that may use passkeys besides the admin ($config->httpHosts) and the CMS app ($config->cmsUrl). One per line, such as https://cms.example.com.');
		$f->notes = sprintf($this->_('Allowed now: %s'), implode(', ', $passkeys->origins()) ?: '-');
		$f->attr('value', (string) $this->get('origins'));
		$f->attr('rows', 3);
		$f->showIf = 'passkeys=1';
		$fs->add($f);

		/** @var InputfieldRadios $f */
		$f = $modules->get('InputfieldRadios');
		$f->attr('name', 'userVerification');
		$f->label = $this->_('User verification');
		$f->addOption('preferred', $this->_('Preferred: the device asks for a fingerprint, face or PIN when it can'));
		$f->addOption('required', $this->_('Required: refuse passkeys that don\'t verify the user'));
		$f->attr('value', $this->get('userVerification') === 'required' ? 'required' : 'preferred');
		$f->showIf = 'passkeys=1';
		$fs->add($f);

		// Login links
		$fs = $modules->get('InputfieldFieldset');
		$fs->label = $this->_('Login links');
		$fs->icon = 'envelope-o';
		$inputfields->add($fs);

		$f = $modules->get('InputfieldCheckbox');
		$f->attr('name', 'links');
		$f->label = $this->_('Log in with a link by email');
		$f->description = $this->_('"Email me a login link" on both login screens. Links go only to existing, published users, are used once and expire. Users with 2FA still enter their code.');
		$f->attr('checked', $this->get('links') ? 'checked' : '');
		$fs->add($f);

		/** @var InputfieldInteger $f */
		$f = $modules->get('InputfieldInteger');
		$f->attr('name', 'linkMinutes');
		$f->label = $this->_('Minutes a link stays valid');
		$f->attr('value', (int) $this->get('linkMinutes'));
		$f->attr('min', 5);
		$f->attr('max', 60);
		$f->showIf = 'links=1';
		$fs->add($f);

		// 2FA
		$f = $modules->get('InputfieldMarkup');
		$f->label = $this->_('Two-factor authentication');
		$f->icon = 'user-secret';
		$f->value = '<p>' . $this->_('Users turn it on in their Profile (admin) or Account (CMS app): an authenticator app (TfaAuthenticator) or a code by email (TfaEmailCode). To require it for some roles, or to let browsers skip the code for some days, see Modules → Configure → ProcessLogin (Two-factor authentication).') . '</p>';
		$inputfields->add($f);
	}
}

/**
 * A login request that failed; the code is the HTTP status for the API
 */
class LoginException extends WireException {

	/** @var array Messages keyed by field */
	public array $errors = [];

	/** 422 with messages keyed by field */
	public static function fields(array $errors): self {
		$e = new self((string) reset($errors), 422);
		$e->errors = $errors;
		return $e;
	}
}
