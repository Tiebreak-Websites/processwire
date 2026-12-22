<?php namespace ProcessWire;

/**
 * NetworkUsers: users managed in the CMS app (Network → Users), by superusers and network administrators
 *
 * A user has one role in the CMS (roles), the websites they work on (website roles) and,
 * optionally, ai-agent. Other roles a user has are left alone.
 *
 * Superusers are listed but never changed, deleted or made here, by anyone: whoever could
 * change a superuser's email could log in as them, ProcessWire admin included. Network
 * administrators are added and managed by superusers only; a network administrator manages
 * website users, and their own name and email. Nobody changes their own role or status, or
 * deletes themselves. The endpoints (api/_/network/_users.php)
 * check who may use this.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class NetworkUsers extends Wire {

	/** Roles given here; a user has one of them (or none: no access to the CMS) */
	const roles = [Websites::roleNetworkAdmin, Websites::roleAdmin, Websites::roleEditor];

	/** Lets a user connect AI apps (Mcp module) */
	const roleAiAgent = 'ai-agent';

	/**
	 * Every user but the guest, by name
	 *
	 * @return array[] See item()
	 *
	 */
	public function items(): array {
		$items = [];
		$guest = (int) $this->wire()->config->guestUserPageID;
		foreach($this->wire()->users->find("id!=$guest, include=all, sort=name") as $user) $items[] = $this->item($user);
		return $items;
	}

	/**
	 * A user for the CMS app
	 *
	 * @param User $user
	 * @return array{id: int, name: string, email: string, role: string|null, websites: string[], aiAgent: bool, active: bool, self: bool, editable: bool}
	 *
	 */
	public function item(User $user): array {
		$role = null;
		if($this->isRealSuperuser($user)) {
			$role = 'superuser';
		} else foreach(self::roles as $name) {
			if($user->hasRole($name)) { $role = $name; break; }
		}
		$websites = [];
		foreach(Websites::instance()->websitesOf($user) as $website) if(!$website->isTrash()) $websites[] = $website->name;
		return [
			'id' => $user->id,
			'name' => $user->name,
			'email' => (string) $user->getUnformatted('email'),
			'role' => $role,
			'websites' => $websites,
			'aiAgent' => $user->hasRole(self::roleAiAgent),
			'active' => !$user->isUnpublished(),
			'self' => $user->id === $this->wire()->user->id,
			'editable' => $this->mayManage($user),
		];
	}

	/**
	 * Roles the current user may give: network-administrator only by superusers
	 *
	 * @return string[]
	 *
	 */
	public function assignableRoles(): array {
		if($this->isRealSuperuser($this->wire()->user)) return self::roles;
		return array_values(array_diff(self::roles, [Websites::roleNetworkAdmin]));
	}

	/**
	 * Whether the current user may change this user here
	 *
	 * @param User $user
	 * @return bool
	 *
	 */
	public function mayManage(User $user): bool {
		if($user->isGuest() || $this->isRealSuperuser($user)) return false;
		if(!$user->hasRole(Websites::roleNetworkAdmin)) return true;
		return $user->id === $this->wire()->user->id || $this->isRealSuperuser($this->wire()->user);
	}

	/**
	 * Whether users can be given the ai-agent role (the Mcp module is installed)
	 *
	 * @return bool
	 *
	 */
	public function hasAiAgents(): bool {
		return (bool) $this->wire()->roles->get(self::roleAiAgent)->id;
	}

	/**
	 * A user that may be changed here
	 *
	 * @param int $id
	 * @return User
	 * @throws Wire404Exception When there is no such user
	 * @throws WirePermissionException When it is a superuser, or a network administrator and you aren't a superuser
	 *
	 */
	public function get(int $id): User {
		$user = $id > 0 ? $this->wire()->users->get($id) : null;
		if(!$user instanceof User || !$user->id || $user->isGuest()) throw new Wire404Exception('User not found', Wire404Exception::codeNonexist);
		if($this->isRealSuperuser($user)) throw new WirePermissionException('Superusers are managed in the ProcessWire admin');
		if(!$this->mayManage($user)) throw new WirePermissionException('Only superusers manage network administrators');
		return $user;
	}

	/**
	 * Add a user; without a password they log in with a link by email (or a passkey, later)
	 *
	 * @param array $data email, name, role, websites?, aiAgent?, password?
	 * @return User
	 * @throws WebsiteRuleException With errors keyed by field
	 *
	 */
	public function add(array $data): User {
		$user = $this->wire()->users->newUser();
		$user->of(false);
		if(($data['password'] ?? '') !== '') $this->checkPassword($user, $data['password']);
		$this->set($user, $data + ['email' => '', 'name' => '', 'role' => null]);
		// Without one: a random password nobody knows, never an empty one
		$user->pass = ($data['password'] ?? '') !== '' ? $data['password'] : bin2hex(random_bytes(32));
		$user->addRole('guest');
		$this->wire()->users->save($user);
		$this->record("added $user->name");
		return $user;
	}

	/**
	 * Change a user: only the given keys
	 *
	 * @param User $user From get()
	 * @param array $data email?, name?, role?, websites?, aiAgent?, active?
	 * @throws WebsiteRuleException With errors keyed by field
	 *
	 */
	public function update(User $user, array $data): void {
		if($user->id === $this->wire()->user->id) {
			$now = $this->item($user);
			if(array_key_exists('role', $data) && $data['role'] !== $now['role']) throw new WebsiteRuleException('You can\'t change your own role', ['role' => 'You can\'t change your own role']);
			if(array_key_exists('active', $data) && !$data['active']) throw new WebsiteRuleException('You can\'t deactivate yourself', ['active' => 'You can\'t deactivate yourself']);
		}
		$user->of(false);
		$this->set($user, $data);
		$this->wire()->users->save($user);
		$this->record("changed $user->name (" . implode(', ', array_keys($data)) . ')');
	}

	/**
	 * Delete a user for good (ProcessWire has no trash for users); their content stays
	 *
	 * @param User $user From get()
	 * @throws WebsiteRuleException
	 *
	 */
	public function delete(User $user): void {
		if($user->id === $this->wire()->user->id) throw new WebsiteRuleException('You can\'t delete yourself');
		$name = $user->name;
		$this->wire()->users->delete($user);
		$this->record("deleted $name");
	}

	/**
	 * How the user logs in: passkeys and API keys (never a secret). 2FA is the user's own, in Account
	 *
	 * @param User $user
	 * @return array{links: bool, passkeys: array[], apiKeys: array[]}
	 *
	 */
	public function signIn(User $user): array {
		$login = $this->login();
		/** @var Auth $auth */
		$auth = $this->wire()->modules->get('Auth');
		return [
			'links' => $login && $login->get('links'),
			'passkeys' => $login ? $login->passkeys()->all($user) : [],
			'apiKeys' => $auth->apiKeys($user),
		];
	}

	/**
	 * A user whose sign-in may be changed here: not your own, which Account changes
	 *
	 * @param int $id
	 * @return User
	 * @throws WebsiteRuleException
	 *
	 */
	public function getForSignIn(int $id): User {
		$user = $this->get($id);
		if($user->id === $this->wire()->user->id) throw new WebsiteRuleException('Change how you log in yourself in Account');
		return $user;
	}

	/**
	 * Give a user a new password; ProcessWire ends their sessions
	 *
	 * @param User $user From getForSignIn()
	 * @param string $password
	 * @throws WebsiteRuleException When it is too weak
	 *
	 */
	public function setPassword(User $user, string $password): void {
		$this->checkPassword($user, $password);
		$user->of(false);
		$user->pass = $password;
		$this->wire()->users->save($user);
		$this->record("set a new password for $user->name");
	}

	/** @throws LoginException */
	public function removePasskey(User $user, int $id): void {
		$this->requireLogin()->passkeys()->delete($user, $id);
		$this->record("removed a passkey of $user->name");
	}

	/** @throws WireException */
	public function revokeApiKey(User $user, int $id): void {
		/** @var Auth $auth */
		$auth = $this->wire()->modules->get('Auth');
		$auth->deleteApiKey($user, $id);
		$this->record("revoked an API key of $user->name");
	}

	/** The same requirements as in the ProcessWire admin (the pass field's) */
	protected function checkPassword(User $user, string $password): void {
		$message = $this->requireLogin()->account()->problem($user, $password);
		if($message === '') return;
		throw new WebsiteRuleException('Check the password', ['password' => $message]);
	}

	protected function login(): ?Login {
		$login = $this->wire()->modules->get('Login');
		return $login instanceof Login ? $login : null;
	}

	/** @throws WebsiteRuleException */
	protected function requireLogin(): Login {
		return $this->login() ?? throw new WebsiteRuleException('The Login module is not installed');
	}

	/**
	 * Email the user where and how to log in
	 *
	 * No token in it, so it doesn't expire: it leads to the page that emails a login link.
	 *
	 * @param User $user
	 * @return bool Whether the email was sent
	 * @throws WebsiteRuleException When the user can't log in that way
	 *
	 */
	public function invite(User $user): bool {
		$config = $this->wire()->config;
		$email = (string) $user->getUnformatted('email');
		$cms = rtrim((string) $config->get('cmsUrl'), '/');
		$login = $this->login();
		if($user->isUnpublished()) throw new WebsiteRuleException('Activate the user first: they can\'t log in');
		if($email === '') throw new WebsiteRuleException('The user has no email address', ['email' => 'Required']);
		if($cms === '' || !$login || !$login->get('links')) throw new WebsiteRuleException('Login links are turned off, so an invitation can\'t be sent');

		$brand = Websites::instance()->brandName() ?: (string) ($config->get('cmsName') ?: 'CMS');
		$url = "$cms/login/link";
		$text = "You have an account on $brand.\n\n" .
			"To log in, open this page and enter your email address ($email). You get a link by email that logs you in, no password needed:\n\n$url\n";
		$e = fn(string $value): string => $this->wire()->sanitizer->entities($value);
		$html = '<p>You have an account on ' . $e($brand) . '.</p>' .
			'<p>To log in, open this page and enter your email address (' . $e($email) . '). You get a link by email that logs you in, no password needed:</p>' .
			'<p><a href="' . $e($url) . '">' . $e($url) . '</a></p>';
		$mail = wireMail();
		$mail->to($email)->subject("Your account on $brand")->body($text)->bodyHTML("<html><body>$html</body></html>");
		try {
			$sent = $mail->send() > 0;
		} catch(\Throwable $error) {
			$sent = false;
			$this->record("invitation to $user->name failed: " . $error->getMessage());
		}
		if($sent) $this->record("invited $user->name");
		return $sent;
	}

	/**
	 * Check and set values, without saving
	 *
	 * @param User $user
	 * @param array $data
	 * @throws WebsiteRuleException
	 *
	 */
	protected function set(User $user, array $data): void {
		$users = $this->wire()->users;
		$sanitizer = $this->wire()->sanitizer;
		$errors = [];

		if(array_key_exists('email', $data)) {
			$email = $sanitizer->email((string) $data['email']);
			if($email === '') $errors['email'] = 'Enter an email address';
			else if($users->count('include=all, id!=' . (int) $user->id . ', email=' . $sanitizer->selectorValue($email))) $errors['email'] = 'Another user has this address';
			else $user->set('email', $email);
		}
		if(array_key_exists('name', $data)) {
			$name = trim((string) $data['name']);
			if(!preg_match('/^[a-z0-9][a-z0-9._-]{0,127}$/', $name)) $errors['name'] = 'Use lowercase letters, numbers, - _ and . only';
			else if($users->count('include=all, id!=' . (int) $user->id . ", name=$name")) $errors['name'] = "\"$name\" is taken";
			else $user->name = $name;
		}
		if(array_key_exists('role', $data)) {
			if(!in_array($data['role'], self::roles, true)) {
				$errors['role'] = 'Choose a role';
			} else if(!$user->hasRole($data['role']) && !in_array($data['role'], $this->assignableRoles(), true)) {
				$errors['role'] = 'Only superusers add network administrators';
			} else {
				foreach(self::roles as $role) if($role !== $data['role'] && $user->hasRole($role)) $user->removeRole($role);
				$user->addRole($data['role']);
				// Works on every website: a list left behind would come back with a website role
				if($data['role'] === Websites::roleNetworkAdmin) $data['websites'] = [];
			}
		}
		if(array_key_exists('websites', $data)) {
			$list = $this->wire()->pages->newPageArray();
			foreach(array_unique($data['websites']) as $name) {
				$website = $this->wire()->pages->get('parent=1, template=website, include=all, name=' . $sanitizer->selectorValue($sanitizer->pageName((string) $name)));
				if($website instanceof WebsitePage && $website->id) $list->add($website);
				else $errors['websites'] = "Unknown website \"$name\"";
			}
			// Websites in the trash aren't shown: keep them, for when they are restored
			if(($data['role'] ?? null) !== Websites::roleNetworkAdmin) {
				foreach(Websites::instance()->websitesOf($user) as $website) if($website->isTrash()) $list->add($website);
			}
			$user->set('websites', $list);
		}
		if(array_key_exists('aiAgent', $data) && $this->hasAiAgents()) {
			if($data['aiAgent']) $user->addRole(self::roleAiAgent);
			else if($user->hasRole(self::roleAiAgent)) $user->removeRole(self::roleAiAgent);
		}
		if(array_key_exists('active', $data)) {
			if($data['active']) $user->removeStatus(Page::statusUnpublished);
			else $user->addStatus(Page::statusUnpublished);
		}
		if(count($errors)) {
			$this->wire()->pages->uncache($user);
			throw new WebsiteRuleException('Check the user', $errors);
		}
	}

	/** Has the user the superuser role itself (or is the install's superuser), not only its rights? */
	protected function isRealSuperuser(User $user): bool {
		return $user->id === (int) $this->wire()->config->superUserPageID || $user->hasRole('superuser');
	}

	/** Log who did what (Setup → Logs → network-users) */
	protected function record(string $message): void {
		$this->wire()->log->save('network-users', $this->wire()->user->name . " $message");
	}
}
