<?php

namespace ProcessWire;

require_once __DIR__ . '/LoginTfa.php';

use chillerlan\QRCode\QRCode;
use OTPHP\TOTP;

/**
 * TfaAuthenticator: two-factor authentication with an authenticator app (TOTP)
 *
 * Installed with the Login module. Codes are 6 digits, new every 30 seconds (RFC 6238,
 * spomky-labs/otphp); one step before or after is accepted for clocks that drift. Turning it
 * on gives 10 recovery codes (shown once, stored as hashes), each usable once in place of a
 * code when the phone is lost.
 *
 * User settings (tfa_type field): enabled, secret (base32), recovery (hashes), last_code.
 *
 * Copyright 2026 by Ivan Milincic
 */
class TfaAuthenticator extends Tfa implements Module {

	use LoginTfa;

	/** Recovery codes made at a time */
	const recoveryCount = 10;

	public static function getModuleInfo(): array {
		return [
			'title' => 'Authenticator app (2FA)',
			'version' => 100,
			'summary' => 'Codes from an authenticator app such as Google Authenticator, 1Password or Microsoft Authenticator',
			'author' => 'Ivan Milincic',
			'icon' => 'mobile',
			'requires' => ['Login'],
		];
	}

	public function apiType(): string {
		return 'authenticator';
	}

	public function getTfaTypeName(): string {
		return $this->_('Authenticator app');
	}

	public function getTfaTypeTitle(): string {
		return $this->_('Authenticator app');
	}

	public function getTfaTypeSummary(): string {
		return $this->_('Codes from an authenticator app such as Google Authenticator, 1Password or Microsoft Authenticator');
	}

	protected function getDefaultUserSettings(User $user): array {
		return ['enabled' => false, 'secret' => '', 'recovery' => []];
	}

	public function enabledForUser(User $user, array $settings): bool {
		return !empty($settings['enabled']) && !empty($settings['secret']);
	}

	/**
	 * A code from the app, or one of the recovery codes (used up)
	 */
	public function isValidUserCode(User $user, $code, array $settings): bool|int {
		$code = strtolower(trim((string) $code));
		if (preg_match('/^\d{6}$/', $code)) return $this->validTotp((string) ($settings['secret'] ?? ''), $code);
		if (!preg_match('/^[a-z0-9]{5}-?[a-z0-9]{5}$/', $code)) return false;

		$hash = $this->recoveryHash($user, str_replace('-', '', $code));
		$left = array_values(array_filter((array) ($settings['recovery'] ?? []), fn($h) => !hash_equals((string) $h, $hash)));
		if (count($left) === count((array) ($settings['recovery'] ?? []))) return false;
		$settings['recovery'] = $left;
		$this->saveUserSettings($user, $settings);
		$this->wire()->log->save('login', "Recovery code used by $user->name (" . count($left) . ' left)');
		return true;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Secrets and recovery codes (also used by LoginTwoFactor for the CMS app)            */
	/* ---------------------------------------------------------------------------------- */

	/** A new random secret (base32) */
	public function newSecret(): string {
		$this->vendor();
		return TOTP::generate(null, 20)->getSecret(); // 160 bits, 32 characters to type
	}

	/**
	 * The otpauth:// URI an app reads from the QR code
	 */
	public function provisioningUri(User $user, string $secret): string {
		$this->vendor();
		$totp = TOTP::createFromSecret($secret);
		$totp->setLabel((string) ($user->email ?: $user->name));
		$totp->setIssuer($this->issuer());
		return $totp->getProvisioningUri();
	}

	/** QR code of the URI, as an SVG data URI */
	public function qrCode(string $uri): string {
		$this->vendor();
		return (new QRCode())->render($uri);
	}

	/** Whether a code is the app's code now (or one step before or after) */
	public function validTotp(string $secret, string $code): bool {
		if ($secret === '' || !preg_match('/^\d{6}$/', $code)) return false;
		$this->vendor();
		return TOTP::createFromSecret($secret)->verify($code, null, 29);
	}

	/**
	 * Turn the app on for the user, after they entered a code for the secret
	 *
	 * @return string[] The new recovery codes (shown once)
	 */
	public function enable(User $user, string $secret): array {
		$codes = $this->newRecoveryCodes();
		$user->of(false);
		$user->set(self::userFieldName, $this->className());
		$user->save(self::userFieldName, ['quiet' => true]);
		$this->saveUserSettings($user, [
			'enabled' => true,
			'secret' => $secret,
			'recovery' => array_map(fn($c) => $this->recoveryHash($user, str_replace('-', '', $c)), $codes),
		]);
		$this->wire()->log->save('login', "Authenticator app turned on for $user->name");
		return $codes;
	}

	/**
	 * Replace the user's recovery codes
	 *
	 * @return string[] The new codes (shown once)
	 */
	public function regenerateRecoveryCodes(User $user): array {
		$settings = $this->getUserSettings($user);
		$codes = $this->newRecoveryCodes();
		$settings['recovery'] = array_map(fn($c) => $this->recoveryHash($user, str_replace('-', '', $c)), $codes);
		$this->saveUserSettings($user, $settings);
		$this->wire()->log->save('login', "New recovery codes for $user->name");
		return $codes;
	}

	/** How many recovery codes the user has left */
	public function recoveryCodesLeft(User $user): int {
		return count((array) ($this->getUserSettings($user)['recovery'] ?? []));
	}

	/** @return string[] like "k3j9x-2mw8q" */
	protected function newRecoveryCodes(): array {
		$chars = 'abcdefghjkmnpqrstuvwxyz23456789';
		$codes = [];
		for ($i = 0; $i < self::recoveryCount; $i++) {
			$code = '';
			for ($j = 0; $j < 10; $j++) $code .= $chars[random_int(0, strlen($chars) - 1)];
			$codes[] = substr($code, 0, 5) . '-' . substr($code, 5);
		}
		return $codes;
	}

	protected function recoveryHash(User $user, string $code): string {
		return hash_hmac('sha256', "recovery:$user->id:$code", (string) $this->wire()->config->userAuthSalt);
	}

	protected function issuer(): string {
		$login = $this->wire()->modules->get('Login');
		return $login instanceof Login ? $login->passkeys()->rpName() : 'ProcessWire';
	}

	protected function vendor(): void {
		require_once __DIR__ . '/vendor/autoload.php';
	}

	/* ---------------------------------------------------------------------------------- */
	/* Admin Profile                                                                       */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Setup in the Profile: QR code, the secret to type in, and a code to confirm
	 */
	public function ___getUserSettingsInputfields(User $user, InputfieldWrapper $fieldset, $settings) {
		parent::___getUserSettingsInputfields($user, $fieldset, $settings);
		$modules = $this->wire()->modules;
		$secret = $this->newSecret();
		$uri = $this->provisioningUri($user, $secret);
		$e = fn(string $s) => $this->wire()->sanitizer->entities($s);

		/** @var InputfieldMarkup $f */
		$f = $modules->get('InputfieldMarkup');
		$f->attr('name', 'qr');
		$f->label = $this->_('Scan this QR code with your authenticator app');
		$f->value = "<p><img src='" . $e($this->qrCode($uri)) . "' alt='' width='200' height='200' style='background:#fff;padding:8px'></p>" .
			'<p>' . $this->_('Or type this key into the app:') . ' <code style="user-select:all">' . $e(trim(chunk_split($secret, 4, ' '))) . '</code></p>';
		$fieldset->add($f);

		/** @var InputfieldHidden $f */
		$f = $modules->get('InputfieldHidden');
		$f->attr('name', 'new_secret');
		$f->attr('value', $secret);
		$fieldset->add($f);

		/** @var InputfieldText $f */
		$f = $modules->get('InputfieldText');
		$f->attr('name', 'confirm_code');
		$f->attr('autocomplete', 'one-time-code');
		$f->attr('inputmode', 'numeric');
		$f->attr('maxlength', 6);
		$f->label = $this->_('Code from the app');
		$f->description = $this->_('Enter the 6-digit code the app shows, then save.');
		$fieldset->add($f);
	}

	public function ___processUserSettingsInputfields(User $user, InputfieldWrapper $fieldset, $settings, $settingsPrev) {
		$secret = (string) ($settings['new_secret'] ?? '');
		$code = trim((string) ($settings['confirm_code'] ?? ''));
		unset($settings['new_secret'], $settings['confirm_code'], $settings['qr']);
		if ($code === '') return $settings;
		if (!preg_match('/^[A-Z2-7]{16,}$/', $secret) || !$this->validTotp($secret, $code)) {
			$this->error($this->_('That code is not right. Scan the new QR code and try again.'));
			return $settings;
		}
		$codes = $this->newRecoveryCodes();
		$settings['enabled'] = true;
		$settings['secret'] = $secret;
		$settings['recovery'] = array_map(fn($c) => $this->recoveryHash($user, str_replace('-', '', $c)), $codes);
		$this->recoveryNotice($codes);
		$this->wire()->log->save('login', "Authenticator app turned on for $user->name");
		return $settings;
	}

	public function ___getUserEnabledInputfields(User $user, InputfieldWrapper $fieldset, $settings) {
		parent::___getUserEnabledInputfields($user, $fieldset, $settings);
		/** @var InputfieldCheckbox $f */
		$f = $this->wire()->modules->get('InputfieldCheckbox');
		$f->attr('name', 'new_recovery');
		$f->label = sprintf($this->_('Make new recovery codes (%d left)'), count((array) ($settings['recovery'] ?? [])));
		$f->description = $this->_('Recovery codes log you in when you don\'t have your phone. New codes replace the old ones.');
		$fieldset->add($f);
	}

	public function ___processUserEnabledInputfields(User $user, InputfieldWrapper $fieldset, $settings, $settingsPrev) {
		$settings = parent::___processUserEnabledInputfields($user, $fieldset, $settings, $settingsPrev);
		$new = !empty($settings['new_recovery']);
		unset($settings['new_recovery']);
		if ($new) {
			$codes = $this->newRecoveryCodes();
			$settings['recovery'] = array_map(fn($c) => $this->recoveryHash($user, str_replace('-', '', $c)), $codes);
			$this->recoveryNotice($codes);
		}
		return $settings;
	}

	/** Show recovery codes once, after saving the Profile */
	protected function recoveryNotice(array $codes): void {
		$this->warning(
			'<strong>' . $this->_('Your recovery codes. Save them somewhere safe now: they are not shown again.') . '</strong><br>' .
			'<code style="user-select:all">' . implode('<br>', $codes) . '</code>',
			Notice::allowMarkup | Notice::noGroup
		);
	}
}
