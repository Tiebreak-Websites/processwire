<?php

namespace ProcessWire;

require_once __DIR__ . '/LoginTfa.php';

/**
 * TfaEmailCode: two-factor authentication with a code sent by email
 *
 * Installed with the Login module. After the password (or a login link), a 6-digit code goes
 * to the user's email address; it is valid for 10 minutes and once. Weaker than an
 * authenticator app: whoever reads the user's email gets both a login link and the code.
 * Can be turned on for users automatically (ProcessLogin → "Force two-factor authentication").
 *
 * User settings (tfa_type field): enabled, last_code. The code itself is in the session (hash).
 *
 * Copyright 2026 by Ivan Milincic
 */
class TfaEmailCode extends Tfa implements Module {

	use LoginTfa;

	/** Seconds a code is valid */
	const codeSeconds = 600;

	public static function getModuleInfo(): array {
		return [
			'title' => 'Code by email (2FA)',
			'version' => 100,
			'summary' => 'A code sent to your email address each time you log in',
			'author' => 'Ivan Milincic',
			'icon' => 'envelope-o',
			'requires' => ['Login'],
		];
	}

	public function apiType(): string {
		return 'email';
	}

	public function getTfaTypeName(): string {
		return $this->_('Code by email');
	}

	public function getTfaTypeTitle(): string {
		return $this->_('Code by email');
	}

	public function getTfaTypeSummary(): string {
		return $this->_('A code sent to your email address each time you log in');
	}

	public function enabledForUser(User $user, array $settings): bool {
		return !empty($settings['enabled']) && (string) $user->email !== '';
	}

	/** The admin's code step: codes stay valid for 10 minutes, email can be slow */
	public function ___process() {
		$this->codeExpire = max((int) $this->codeExpire, self::codeSeconds);
		return parent::___process();
	}

	/**
	 * Send a new code and remember its hash in the session
	 */
	public function startUser(User $user, array $settings): bool {
		$code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
		if (!$this->sendCode($user, $code)) return false;
		$this->sessionSet('email_code', $this->getUserCodeHash($user, $code));
		$this->sessionSet('email_code_user', $user->id);
		$this->sessionSet('email_code_time', time());
		return parent::startUser($user, $settings);
	}

	public function isValidUserCode(User $user, $code, array $settings): bool|int {
		$hash = (string) $this->sessionGet('email_code', '');
		if ($hash === '' || (int) $this->sessionGet('email_code_user') !== $user->id) return false;
		if (!hash_equals($hash, $this->getUserCodeHash($user, trim((string) $code)))) return false;
		$this->sessionSet('email_code', '');
		if (time() - (int) $this->sessionGet('email_code_time') > self::codeSeconds) return 0;
		return true;
	}

	/** Can be turned on without the user (forced 2FA) when the user has an email address */
	public function autoEnableSupported(?User $user = null): bool {
		return !$user || (string) $user->email !== '';
	}

	/**
	 * Turn email codes on for the user (after they entered a code sent to them)
	 */
	public function enable(User $user): void {
		$user->of(false);
		$user->set(self::userFieldName, $this->className());
		$user->save(self::userFieldName, ['quiet' => true]);
		$this->saveUserSettings($user, ['enabled' => true]);
		$this->wire()->log->save('login', "Email codes turned on for $user->name");
	}

	/**
	 * Email a code to the user
	 *
	 * @param string $purpose login (a login code) | confirm (confirming the address while turning 2FA on)
	 */
	public function sendCode(User $user, string $code, string $purpose = 'login'): bool {
		$email = (string) $user->email;
		if ($email === '') return false;
		$site = $this->siteName();
		$minutes = (int) round(self::codeSeconds / 60);
		$subject = $purpose === 'confirm'
			? sprintf($this->_('Your code to turn on two-factor authentication for %s'), $site)
			: sprintf($this->_('Your login code for %s'), $site);
		$intro = $purpose === 'confirm'
			? $this->_('Enter this code to finish turning on two-factor authentication:')
			: $this->_('Enter this code to finish logging in:');
		$ignore = $this->_('If you didn\'t ask for it, someone may know your password: change it.');
		$valid = sprintf($this->_('The code is valid for %d minutes.'), $minutes);
		$e = fn(string $s) => $this->wire()->sanitizer->entities($s);

		$mail = wireMail();
		$mail->to($email)->subject($subject)
			->body("$intro\n\n$code\n\n$valid\n$ignore\n")
			->bodyHTML("<p>" . $e($intro) . "</p><p style='font-size:28px;font-weight:bold;letter-spacing:4px'>$code</p><p>" . $e($valid) . '<br>' . $e($ignore) . '</p>');
		$sent = (bool) $mail->send();
		if (!$sent) $this->wire()->log->save('login', "Couldn't send a 2FA code to $user->name");
		return $sent;
	}

	protected function siteName(): string {
		$login = $this->wire()->modules->get('Login');
		return $login instanceof Login ? $login->passkeys()->rpName() : 'ProcessWire';
	}

	/* ---------------------------------------------------------------------------------- */
	/* Admin Profile                                                                       */
	/* ---------------------------------------------------------------------------------- */

	public function ___getUserSettingsInputfields(User $user, InputfieldWrapper $fieldset, $settings) {
		parent::___getUserSettingsInputfields($user, $fieldset, $settings);
		/** @var InputfieldCheckbox $f */
		$f = $this->wire()->modules->get('InputfieldCheckbox');
		$f->attr('name', 'enabled');
		if ((string) $user->email === '') {
			$f->label = $this->_('Add an email address to your profile first');
			$f->attr('disabled', 'disabled');
		} else {
			$f->label = sprintf($this->_('Send login codes to %s'), $user->email);
			$f->description = $this->_('Check this box and save. Each time you log in, you will enter a code from your email.');
		}
		$fieldset->add($f);
	}

	public function ___processUserSettingsInputfields(User $user, InputfieldWrapper $fieldset, $settings, $settingsPrev) {
		$settings['enabled'] = !empty($settings['enabled']) && (string) $user->email !== '';
		if ($settings['enabled']) $this->wire()->log->save('login', "Email codes turned on for $user->name");
		return $settings;
	}
}
