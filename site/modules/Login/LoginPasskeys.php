<?php

namespace ProcessWire;

use lbuchs\WebAuthn\Binary\ByteBuffer;
use lbuchs\WebAuthn\WebAuthn;
use lbuchs\WebAuthn\WebAuthnException;

/**
 * Passkeys of the Login module (WebAuthn, lbuchs/webauthn)
 *
 * A passkey is a row of the login_passkeys table: its user, credential ID (base64url), public
 * key (PEM), signature counter, provider (AAGUID), name and dates. Passkeys are discoverable,
 * so logging in needs no user name. Challenges are kept in the session for 5 minutes and used
 * once. Besides the library's checks, the page that asked must be one of origins().
 *
 * Copyright 2026 by Ivan Milincic
 */
class LoginPasskeys extends Wire {

	/** Seconds a challenge (and the browser's prompt) stays valid */
	const timeout = 300;

	/** Longest passkey name */
	const maxName = 100;

	/**
	 * Common passkey providers by AAGUID, to name new passkeys (a UX hint only, never trusted).
	 * Full list: github.com/passkeydeveloper/passkey-authenticator-aaguids
	 */
	const providers = [
		'fbfc3007-154e-4ecc-8c0b-6e020557d7bd' => 'iCloud Keychain',
		'dd4ec289-e01d-41c9-bb89-70fa845d4bf2' => 'iCloud Keychain',
		'ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4' => 'Google Password Manager',
		'adce0002-35bc-c60a-648b-0b25f1f05503' => 'Chrome on Mac',
		'08987058-cadc-4b81-b6e1-30de50dcbe96' => 'Windows Hello',
		'9ddd1817-af5a-4672-a2b9-3e3dd95000a9' => 'Windows Hello',
		'6028b017-b1d4-4c02-b4b3-afcdafc96bb2' => 'Windows Hello',
		'bada5566-a7aa-401f-bd96-45619a55120d' => '1Password',
		'd548826e-79b4-db40-a3d8-11116f7e8349' => 'Bitwarden',
		'531126d6-e717-415c-9320-3d9aa6981239' => 'Dashlane',
		'53414d53-554e-4700-0000-000000000000' => 'Samsung Pass',
		'50726f74-6f6e-5061-7373-50726f746f6e' => 'Proton Pass',
		'fdb141b2-5d84-443e-8a35-4698c205a502' => 'KeePassXC',
	];

	public function __construct(protected Login $login) {
		parent::__construct();
	}

	/* ---------------------------------------------------------------------------------- */
	/* Relying party                                                                       */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Relying party ID: the domain passkeys belong to
	 *
	 * The setting, or the longest domain the admin's hosts ($config->httpHosts) and the CMS
	 * app's ($config->cmsUrl) share, so one passkey works on both (admin.example.com and
	 * cms.example.com → example.com). Without a shared domain, the admin's host.
	 */
	public function rpId(): string {
		$rpId = strtolower(trim((string) $this->login->get('rpId')));
		return $rpId !== '' ? $rpId : $this->defaultRpId();
	}

	public function defaultRpId(): string {
		$hosts = $this->hosts();
		if (!count($hosts)) return 'localhost';
		$common = array_reverse(explode('.', $hosts[0]));
		foreach (array_slice($hosts, 1) as $host) {
			$labels = array_reverse(explode('.', $host));
			$n = 0;
			while ($n < count($common) && $n < count($labels) && $common[$n] === $labels[$n]) $n++;
			$common = array_slice($common, 0, $n);
		}
		// A shared domain has two labels at least (example.com); a top-level domain is not one
		return count($common) >= 2 || $common === ['localhost'] ? implode('.', array_reverse($common)) : $hosts[0];
	}

	/** Host names of the admin and the CMS app, without ports */
	protected function hosts(): array {
		$config = $this->wire()->config;
		$hosts = is_array($config->httpHosts) ? $config->httpHosts : [];
		if (!count($hosts) && $config->httpHost) $hosts[] = $config->httpHost;
		$cms = parse_url((string) $config->get('cmsUrl'), PHP_URL_HOST);
		if ($cms) $hosts[] = $cms;
		$hosts = array_map(fn($h) => strtolower((string) preg_replace('/:\d+$/', '', trim((string) $h))), $hosts);
		return array_values(array_unique(array_filter($hosts)));
	}

	/**
	 * Origins that may use passkeys: the admin's hosts, the CMS app and the "Other addresses"
	 * setting. Only https origins on the relying party's domain are kept (and http://localhost).
	 *
	 * @return string[] e.g. ['https://admin.example.com', 'https://cms.example.com']
	 */
	public function origins(): array {
		$config = $this->wire()->config;
		$list = [];
		$hosts = is_array($config->httpHosts) && count($config->httpHosts) ? $config->httpHosts : [$config->httpHost];
		foreach ($hosts as $host) {
			if ($host) $list[] = (str_starts_with((string) $host, 'localhost') ? 'http://' : 'https://') . $host;
		}
		if ($config->get('cmsUrl')) $list[] = (string) $config->get('cmsUrl');
		foreach (preg_split('/\R/', (string) $this->login->get('origins')) as $line) $list[] = trim($line);

		$rpId = $this->rpId();
		$out = [];
		foreach ($list as $url) {
			$parts = parse_url($url);
			if (empty($parts['scheme']) || empty($parts['host'])) continue;
			$host = strtolower($parts['host']);
			$scheme = strtolower($parts['scheme']);
			if ($host !== $rpId && !str_ends_with($host, ".$rpId")) continue;
			if ($scheme !== 'https' && $host !== 'localhost') continue;
			$out[] = "$scheme://$host" . (isset($parts['port']) ? ":$parts[port]" : '');
		}
		return array_values(array_unique($out));
	}

	/** Name the passkey provider shows next to the account */
	public function rpName(): string {
		$name = trim((string) $this->login->get('rpName'));
		if ($name === '') $name = trim((string) $this->wire()->config->get('cmsName'));
		return $name !== '' ? $name : (string) $this->wire()->config->httpHost;
	}

	protected function webAuthn(): WebAuthn {
		$this->login->vendor();
		return new WebAuthn($this->rpName(), $this->rpId(), null, true);
	}

	protected function requireVerification(): bool {
		return $this->login->get('userVerification') === 'required';
	}

	/** @throws LoginException 404 when passkeys are turned off */
	public function requireOn(): void {
		if (!$this->login->get('passkeys')) throw new LoginException('Passkeys are turned off', 404);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Registration (a logged-in user adds a passkey)                                      */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Options for navigator.credentials.create(), as JSON (PublicKeyCredentialCreationOptionsJSON)
	 *
	 * Starts a registration for the user: its challenge is kept in the session.
	 */
	public function registrationOptions(User $user): array {
		$this->requireOn();
		$this->requireUser($user);
		$rows = $this->rows($user);
		$args = $this->webAuthn()->getCreateArgs(
			$this->userHandle($user),
			(string) ($user->email ?: $user->name),
			$this->displayName($user),
			self::timeout,
			true, // discoverable: log in without a user name
			$this->requireVerification() ? 'required' : 'preferred',
			null, // any authenticator: this device, a phone, a security key
			array_map(fn($row) => ByteBuffer::fromBase64Url($row['credential_id']), $rows)
		);
		$options = $args->publicKey;
		$options->attestation = 'none'; // who made the passkey is a hint only, never checked
		unset($options->extensions);
		foreach ($options->excludeCredentials as $i => $credential) {
			$transports = array_values(array_filter(explode(',', (string) ($rows[$i]['transports'] ?? ''))));
			if (count($transports)) $credential->transports = $transports;
			else unset($credential->transports);
		}
		$this->keepChallenge('register', $options->challenge, $user->id);
		return json_decode(json_encode($options), true);
	}

	/**
	 * Save a new passkey from the browser's answer to registrationOptions()
	 *
	 * @param User $user The logged-in user who started the registration
	 * @param array $credential PublicKeyCredential.toJSON() of navigator.credentials.create()
	 * @param string $name Name for the passkey; empty: its provider's name
	 * @return array The passkey (see item())
	 * @throws LoginException 400 when it isn't valid, 409 when it is added already
	 */
	public function register(User $user, array $credential, string $name = ''): array {
		$this->requireOn();
		$this->requireUser($user);
		$challenge = $this->takeChallenge('register', $user->id);
		$response = is_array($credential['response'] ?? null) ? $credential['response'] : [];
		$clientData = $this->binary($response['clientDataJSON'] ?? null);
		$attestation = $this->binary($response['attestationObject'] ?? null);
		if ($clientData === null || $attestation === null) throw new LoginException('Invalid passkey response', 400);
		$this->checkOrigin($clientData);

		try {
			$data = $this->webAuthn()->processCreate($clientData, $attestation, $challenge, $this->requireVerification(), true, false);
		} catch (WebAuthnException $e) {
			$this->login->log("Passkey not added for $user->name: " . $e->getMessage());
			throw new LoginException("The passkey couldn't be verified", 400);
		}

		$credentialId = $this->base64url($data->credentialId);
		$aaguid = $this->uuid((string) $data->AAGUID);
		$name = $this->cleanName($name) ?: (self::providers[$aaguid] ?? $this->_('Passkey'));
		$transports = array_values(array_intersect((array) ($response['transports'] ?? []), ['usb', 'nfc', 'ble', 'hybrid', 'internal', 'smart-card']));

		$database = $this->wire()->database;
		$query = $database->prepare('SELECT id FROM `' . Login::tablePasskeys . '` WHERE credential_id=:id');
		$query->execute([':id' => $credentialId]);
		if ($query->fetchColumn()) throw new LoginException('This passkey is added already', 409);

		$query = $database->prepare('INSERT INTO `' . Login::tablePasskeys . '` (users_id, credential_id, public_key, sign_count, aaguid, transports, backed_up, name, created) ' .
			'VALUES (:user, :id, :key, :count, :aaguid, :transports, :backed, :name, NOW())');
		$query->execute([
			':user' => $user->id,
			':id' => $credentialId,
			':key' => (string) $data->credentialPublicKey,
			':count' => (int) $data->signatureCounter,
			':aaguid' => $aaguid,
			':transports' => implode(',', $transports),
			':backed' => $data->isBackedUp ? 1 : 0,
			':name' => $name,
		]);
		$this->login->log("Added passkey '$name' for $user->name");
		return $this->item($this->row($user, (int) $database->lastInsertId()));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Login                                                                               */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Options for navigator.credentials.get(), as JSON (PublicKeyCredentialRequestOptionsJSON)
	 *
	 * No allowCredentials: the browser offers the passkeys it has for this domain.
	 */
	public function loginOptions(): array {
		$this->requireOn();
		$uv = $this->requireVerification() ? 'required' : 'preferred';
		$args = $this->webAuthn()->getGetArgs([], self::timeout, true, true, true, true, true, $uv);
		$this->keepChallenge('login', $args->publicKey->challenge, 0);
		return json_decode(json_encode($args->publicKey), true);
	}

	/**
	 * Verify the browser's answer to loginOptions() and return the passkey's user
	 *
	 * Doesn't log in: Login::finish() or finishAdmin() does.
	 *
	 * @param array $credential PublicKeyCredential.toJSON() of navigator.credentials.get()
	 * @throws LoginException 404 for a passkey that isn't (or no longer) known, 400/401 otherwise
	 */
	public function verify(array $credential): User {
		$this->requireOn();
		$challenge = $this->takeChallenge('login', 0);
		$response = is_array($credential['response'] ?? null) ? $credential['response'] : [];
		$rawId = $this->binary($credential['rawId'] ?? $credential['id'] ?? null);
		$clientData = $this->binary($response['clientDataJSON'] ?? null);
		$authenticatorData = $this->binary($response['authenticatorData'] ?? null);
		$signature = $this->binary($response['signature'] ?? null);
		if (!$rawId || $clientData === null || $authenticatorData === null || $signature === null) {
			throw new LoginException('Invalid passkey response', 400);
		}

		$database = $this->wire()->database;
		$query = $database->prepare('SELECT * FROM `' . Login::tablePasskeys . '` WHERE credential_id=:id');
		$query->execute([':id' => $this->base64url($rawId)]);
		$row = $query->fetch(\PDO::FETCH_ASSOC);
		$user = $row ? $this->wire()->users->get((int) $row['users_id']) : null;
		if (!$row || !$user instanceof User || !$user->id) throw new LoginException('This passkey is not known here', 404);

		// The user handle, when the browser sends it, must be the passkey's user
		$handle = $this->binary($response['userHandle'] ?? null);
		if ($handle !== null && $handle !== '' && !hash_equals($this->userHandle($user), $handle)) {
			throw new LoginException('This passkey is not known here', 404);
		}
		$this->checkOrigin($clientData);

		$webAuthn = $this->webAuthn();
		try {
			$webAuthn->processGet($clientData, $authenticatorData, $signature, $row['public_key'], $challenge, (int) $row['sign_count'], $this->requireVerification());
		} catch (WebAuthnException $e) {
			$this->login->log("Passkey login failed for $user->name: " . $e->getMessage());
			throw new LoginException("The passkey couldn't be verified", 401);
		}

		$query = $database->prepare('UPDATE `' . Login::tablePasskeys . '` SET sign_count=:count, last_used=NOW() WHERE id=:id');
		$query->execute([':count' => (int) ($webAuthn->getSignatureCounter() ?? $row['sign_count']), ':id' => (int) $row['id']]);
		return $user;
	}

	/* ---------------------------------------------------------------------------------- */
	/* A user's passkeys                                                                   */
	/* ---------------------------------------------------------------------------------- */

	/** The user's passkeys, newest first (see item()) */
	public function all(User $user): array {
		return array_map([$this, 'item'], $this->rows($user));
	}

	/**
	 * Rename one of the user's passkeys
	 *
	 * @throws LoginException 404 when the user has no such passkey, 422 for an empty name
	 */
	public function rename(User $user, int $id, string $name): array {
		$this->row($user, $id);
		$name = $this->cleanName($name);
		if ($name === '') throw new LoginException('Enter a name', 422);
		$query = $this->wire()->database->prepare('UPDATE `' . Login::tablePasskeys . '` SET name=:name WHERE id=:id AND users_id=:user');
		$query->execute([':name' => $name, ':id' => $id, ':user' => $user->id]);
		return $this->item($this->row($user, $id));
	}

	/**
	 * Remove one of the user's passkeys: it can't log in any more
	 *
	 * @throws LoginException 404 when the user has no such passkey
	 */
	public function delete(User $user, int $id): void {
		$row = $this->row($user, $id);
		$query = $this->wire()->database->prepare('DELETE FROM `' . Login::tablePasskeys . '` WHERE id=:id AND users_id=:user');
		$query->execute([':id' => $id, ':user' => $user->id]);
		$this->login->log("Removed passkey '$row[name]' of $user->name");
	}

	/** Remove all passkeys of a user (the user is deleted) */
	public function deleteAll(int $userId): void {
		$query = $this->wire()->database->prepare('DELETE FROM `' . Login::tablePasskeys . '` WHERE users_id=:user');
		$query->execute([':user' => $userId]);
	}

	/** The account's opaque ID inside its passkeys (base64url), for the Signal API */
	public function userId(User $user): string {
		return $this->base64url($this->userHandle($user));
	}

	/**
	 * A passkey as the API and the admin show it
	 *
	 * @return array{id: int, credentialId: string, name: string, provider: ?string, backedUp: bool, created: string, lastUsed: ?string}
	 */
	public function item(array $row): array {
		return [
			'id' => (int) $row['id'],
			'credentialId' => $row['credential_id'],
			'name' => $row['name'],
			'provider' => self::providers[$row['aaguid']] ?? null,
			'backedUp' => (bool) $row['backed_up'],
			'created' => date('c', strtotime($row['created'])),
			'lastUsed' => $row['last_used'] ? date('c', strtotime($row['last_used'])) : null,
		];
	}

	protected function rows(User $user): array {
		$query = $this->wire()->database->prepare('SELECT * FROM `' . Login::tablePasskeys . '` WHERE users_id=:user ORDER BY id DESC');
		$query->execute([':user' => $user->id]);
		return $query->fetchAll(\PDO::FETCH_ASSOC);
	}

	/** @throws LoginException 404 */
	protected function row(User $user, int $id): array {
		$query = $this->wire()->database->prepare('SELECT * FROM `' . Login::tablePasskeys . '` WHERE id=:id AND users_id=:user');
		$query->execute([':id' => $id, ':user' => $user->id]);
		$row = $query->fetch(\PDO::FETCH_ASSOC);
		if (!$row) throw new LoginException('Passkey not found', 404);
		return $row;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/** @throws LoginException 401 for guests */
	protected function requireUser(User $user): void {
		if (!$user->id || $user->isGuest()) throw new LoginException('Not authenticated', 401);
	}

	/** 32 bytes that identify the user in their passkeys without telling who they are */
	protected function userHandle(User $user): string {
		return hash_hmac('sha256', "passkeys:$user->id", (string) $this->wire()->config->userAuthSalt, true);
	}

	protected function displayName(User $user): string {
		$name = trim(implode(' ', array_filter([(string) $user->get('first_name'), (string) $user->get('last_name')])));
		return $name !== '' ? $name : (string) ($user->email ?: $user->name);
	}

	protected function keepChallenge(string $kind, ByteBuffer $challenge, int $userId): void {
		$this->wire()->session->setFor('LoginPasskeys', $kind, [
			'value' => $this->base64url($challenge->getBinaryString()),
			'user' => $userId,
			'expires' => time() + self::timeout,
		]);
	}

	/**
	 * The challenge of the registration or login started in this session; used once
	 *
	 * @throws LoginException 400 when there is none, it expired or belongs to another user
	 */
	protected function takeChallenge(string $kind, int $userId): ByteBuffer {
		$session = $this->wire()->session;
		$data = $session->getFor('LoginPasskeys', $kind);
		$session->removeFor('LoginPasskeys', $kind);
		if (!is_array($data) || ($data['expires'] ?? 0) < time() || (int) ($data['user'] ?? -1) !== $userId) {
			throw new LoginException('The passkey request expired. Try again.', 400);
		}
		$this->login->vendor();
		return ByteBuffer::fromBase64Url($data['value']);
	}

	/**
	 * The page that asked must be one of origins(): stricter than the library's own check
	 *
	 * @throws LoginException 400
	 */
	protected function checkOrigin(string $clientDataJSON): void {
		$data = json_decode($clientDataJSON, true);
		$origin = is_array($data) && is_string($data['origin'] ?? null) ? strtolower(rtrim($data['origin'], '/')) : '';
		if (!in_array($origin, $this->origins(), true)) {
			$this->login->log("Passkey refused from origin '$origin' (allowed: " . implode(', ', $this->origins()) . ')');
			throw new LoginException("Passkeys can't be used from this address", 400);
		}
	}

	/** Decode a base64url value from the browser; null when it isn't one */
	protected function binary(mixed $value): ?string {
		if (!is_string($value) || !preg_match('/^[A-Za-z0-9_-]*={0,2}$/', $value)) return null;
		$decoded = base64_decode(strtr(rtrim($value, '='), '-_', '+/'), true);
		return $decoded === false ? null : $decoded;
	}

	protected function base64url(string $binary): string {
		return rtrim(strtr(base64_encode($binary), '+/', '-_'), '=');
	}

	protected function uuid(string $binary): string {
		if (strlen($binary) !== 16) return '';
		return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($binary), 4));
	}

	protected function cleanName(string $name): string {
		return mb_substr(trim((string) preg_replace('/\s+/u', ' ', strip_tags($name))), 0, self::maxName);
	}
}
