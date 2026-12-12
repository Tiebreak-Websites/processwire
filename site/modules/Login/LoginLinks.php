<?php

namespace ProcessWire;

/**
 * Login links of the Login module: a one-time link by email
 *
 * - send(): only to an existing, published user who may log in, found by email address. The
 *   answer is the same either way, so nobody learns which addresses have accounts.
 * - The link opens a page with a "Log in" button (admin: hooks/admin-login-pages.php, CMS app:
 *   /login/link?token=…), so mail scanners that open links don't use it up. redeem() uses it.
 * - Tokens: 32 random bytes; only their SHA-256 hash is stored (login_links table). Used once,
 *   valid for the "Minutes a link stays valid" setting (15).
 * - Limits: 3 links per user per 15 minutes, 20 per IP address per hour. More are dropped
 *   quietly (logged).
 * - Users with 2FA still enter their code after the link (Login::finish()).
 *
 * Copyright 2026 by Ivan Milincic
 */
class LoginLinks extends Wire {

	/** Links per user per 15 minutes */
	const perUser = 3;

	/** Links per IP address per hour */
	const perIp = 20;

	public function __construct(protected Login $login) {
		parent::__construct();
	}

	/**
	 * Where links open: app name => [title, url with {token}]
	 *
	 * admin: the admin login page; cms: the CMS app's /login/link page ($config->cmsUrl).
	 */
	public function apps(): array {
		$config = $this->wire()->config;
		$apps = ['admin' => ['title' => $this->_('ProcessWire admin'), 'url' => $config->urls->httpAdmin . 'login/?login_link={token}']];
		$cms = rtrim((string) $config->get('cmsUrl'), '/');
		if ($cms !== '') $apps['cms'] = ['title' => (string) ($config->get('cmsName') ?: 'CMS'), 'url' => "$cms/login/link?token={token}"];
		return $apps;
	}

	/** @throws LoginException 404 when login links are turned off */
	public function requireOn(): void {
		if (!$this->login->get('links')) throw new LoginException('Login links are turned off', 404);
	}

	/**
	 * Email a login link to the user with this address, if there is one who may log in
	 *
	 * Returns nothing either way: callers answer the same whether an email went out or not.
	 *
	 * @param string $email Address the person typed
	 * @param string $app admin | cms
	 * @param string $redirect Path in the app to open after logging in (CMS app: "/site/pages")
	 * @throws LoginException 422 for an unknown app
	 */
	public function send(string $email, string $app, string $redirect = ''): void {
		$this->requireOn();
		$apps = $this->apps();
		if (!isset($apps[$app])) throw new LoginException('Unknown app', 422);
		$sanitizer = $this->wire()->sanitizer;
		$database = $this->wire()->database;
		$email = $sanitizer->email($email);
		$ip = (string) $this->wire()->session->getIP();
		$this->cleanup();
		if ($email === '') return;

		$query = $database->prepare('SELECT COUNT(*) FROM `' . Login::tableLinks . '` WHERE ip=:ip AND created > DATE_SUB(NOW(), INTERVAL 1 HOUR)');
		$query->execute([':ip' => $ip]);
		if ((int) $query->fetchColumn() >= self::perIp) {
			$this->login->log("Login link not sent: too many from $ip");
			return;
		}

		$users = $this->wire()->users->find('include=all, limit=2, email=' . $sanitizer->selectorValue($email));
		$user = $users->count() === 1 ? $users->first() : null;
		if (!$user instanceof User || !$user->id || $user->isUnpublished() || !$this->wire()->session->allowLogin($user->name, $user)) {
			// Logged with the IP, so the per-IP limit also counts guesses
			$database->prepare('INSERT INTO `' . Login::tableLinks . "` (users_id, token_hash, app, ip, created, expires, used) VALUES (0, :hash, :app, :ip, NOW(), NOW(), NOW())")
				->execute([':hash' => hash('sha256', random_bytes(32)), ':app' => $app, ':ip' => $ip]);
			$this->login->log("Login link not sent: no user who may log in has the address $email");
			return;
		}

		$query = $database->prepare('SELECT COUNT(*) FROM `' . Login::tableLinks . '` WHERE users_id=:user AND created > DATE_SUB(NOW(), INTERVAL 15 MINUTE)');
		$query->execute([':user' => $user->id]);
		if ((int) $query->fetchColumn() >= self::perUser) {
			$this->login->log("Login link not sent to $user->name: too many in 15 minutes");
			return;
		}

		$token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
		$minutes = max(5, min(60, (int) $this->login->get('linkMinutes') ?: 15));
		$database->prepare('INSERT INTO `' . Login::tableLinks . '` (users_id, token_hash, app, redirect, ip, created, expires) ' .
			'VALUES (:user, :hash, :app, :redirect, :ip, NOW(), DATE_ADD(NOW(), INTERVAL :minutes MINUTE))')
			->execute([
				':user' => $user->id,
				':hash' => hash('sha256', $token),
				':app' => $app,
				':redirect' => $this->safeRedirect($redirect),
				':ip' => $ip,
				':minutes' => $minutes,
			]);

		$url = str_replace('{token}', $token, $apps[$app]['url']);
		if ($this->sendEmail($user, $url, $apps[$app]['title'], $minutes)) {
			$this->login->log("Login link sent to $user->name ($app)");
		}
	}

	/**
	 * The user a link is for, without using it up (the page with the Log in button)
	 *
	 * @return array{user: User, app: string, redirect: string}|null Null when it isn't valid (any more)
	 */
	public function peek(string $token): ?array {
		$row = $this->row($token);
		return $row ? ['user' => $row['user'], 'app' => $row['app'], 'redirect' => $row['redirect']] : null;
	}

	/**
	 * Use a link: it can't be used again. Doesn't log in: Login::finish() or finishAdmin() does.
	 *
	 * @param string $app The app it is used in: a link for the admin works only there
	 * @return array{user: User, app: string, redirect: string}
	 * @throws LoginException 401 when it isn't valid (any more)
	 */
	public function redeem(string $token, string $app): array {
		$this->requireOn();
		$row = $this->row($token);
		if (!$row || $row['app'] !== $app) throw new LoginException('This login link has expired or was used already. Ask for a new one.', 401);
		$query = $this->wire()->database->prepare('UPDATE `' . Login::tableLinks . '` SET used=NOW() WHERE id=:id AND used IS NULL');
		$query->execute([':id' => $row['id']]);
		if ($query->rowCount() !== 1) throw new LoginException('This login link has expired or was used already. Ask for a new one.', 401);
		return ['user' => $row['user'], 'app' => $row['app'], 'redirect' => $row['redirect']];
	}

	/** Remove a user's links (the user is deleted) */
	public function deleteAll(int $userId): void {
		$this->wire()->database->prepare('DELETE FROM `' . Login::tableLinks . '` WHERE users_id=:user')->execute([':user' => $userId]);
	}

	/** A valid, unused link's row with its user */
	protected function row(string $token): ?array {
		if (!preg_match('/^[A-Za-z0-9_-]{43}$/', $token)) return null;
		$query = $this->wire()->database->prepare('SELECT * FROM `' . Login::tableLinks . '` WHERE token_hash=:hash AND used IS NULL AND expires > NOW() AND users_id > 0');
		$query->execute([':hash' => hash('sha256', $token)]);
		$row = $query->fetch(\PDO::FETCH_ASSOC);
		if (!$row) return null;
		$user = $this->wire()->users->get((int) $row['users_id']);
		if (!$user instanceof User || !$user->id || $user->isUnpublished()) return null;
		$row['user'] = $user;
		return $row;
	}

	/** Remove links older than a day */
	protected function cleanup(): void {
		$this->wire()->database->exec('DELETE FROM `' . Login::tableLinks . '` WHERE created < DATE_SUB(NOW(), INTERVAL 1 DAY)');
	}

	/** Only a path in the app ("/site/pages?x=1"), never another site */
	protected function safeRedirect(string $redirect): string {
		$redirect = trim($redirect);
		if (!str_starts_with($redirect, '/') || str_starts_with($redirect, '//') || str_contains($redirect, '\\') || strlen($redirect) > 255) return '';
		return (string) preg_replace('/[\x00-\x1F\x7F]/', '', $redirect);
	}

	protected function sendEmail(User $user, string $url, string $appTitle, int $minutes): bool {
		$sanitizer = $this->wire()->sanitizer;
		$site = $this->login->passkeys()->rpName();
		$subject = sprintf($this->_('Log in to %s'), $site);
		$intro = sprintf($this->_('Use this link to log in to %1$s (%2$s):'), $site, $appTitle);
		$button = $this->_('Log in');
		$valid = sprintf($this->_('The link works once, for %d minutes.'), $minutes);
		$ignore = $this->_('If you didn\'t ask for it, you can ignore this email: nobody can log in without the link.');
		$e = fn(string $s) => $sanitizer->entities($s);

		$mail = wireMail();
		$mail->to((string) $user->email)->subject($subject)
			->body("$intro\n\n$url\n\n$valid\n$ignore\n")
			->bodyHTML(
				'<p>' . $e($intro) . '</p>' .
				"<p><a href='" . $e($url) . "' style='display:inline-block;padding:10px 20px;background:#111;color:#fff;border-radius:6px;text-decoration:none'>" . $e($button) . '</a></p>' .
				'<p>' . $e($valid) . '<br>' . $e($ignore) . '</p>'
			);
		$sent = (bool) $mail->send();
		if (!$sent) $this->login->log("Couldn't send a login link to $user->name");
		return $sent;
	}
}
