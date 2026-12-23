<?php

namespace ProcessWire;

// The interface is needed before this class is declared, whichever module loads first
require_once wire()->config->paths->siteModules . 'Multisite/classes/WebsiteModule.php';
require_once __DIR__ . '/classes/InboxPrivacy.php';
require_once __DIR__ . '/classes/InboxCms.php';

/**
 * Inbox
 *
 * Every form a website's visitors send, in one place per website, with a contact per email
 * address. Personal data: never public, never in snapshots, erased for good. An inbox, not a CRM: no deals, no pipelines.
 *
 *   Inbox.module.php   submit() for endpoints, contacts, priority, notification
 *   classes/           InboxPrivacy: find and erase a person's data, delete spam
 *                      InboxCms: what the CMS app's screens read, and the CSV export
 *   api/               /api/inbox/{site}/…: the CMS app's endpoints, logged in
 *   migrations/        templates inbox, inbox_submissions, inbox_submission, inbox_contacts
 *                      (template contact and its fields: Multisite)
 *   hooks/             rules on save, who may change what, the wording of activities
 *
 * Page tree, in every website:
 *
 *   {website}/inbox/          template inbox: the container, its settings in json_data
 *     submissions/            template inbox_submissions
 *       {submission}          template inbox_submission; its activities below it (PageActivity)
 *     contacts/               template inbox_contacts
 *       {contact}             template contact
 *
 * Inbox doesn't take a form over: its endpoint validates, calls submit(), then does the rest
 * (sends its email). Per website: delete or unpublish {website}/inbox/ to turn it off there;
 * submit() then returns null.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class Inbox extends WireData implements Module, WebsiteModule {

	/** Section name: container page name, API and CMS path segment */
	const name = 'inbox';

	/** Templates */
	const template = 'inbox';
	const templateSubmissions = 'inbox_submissions';
	const templateSubmission = 'inbox_submission';
	const templateContacts = 'inbox_contacts';
	const templateContact = 'contact';

	/** Names of the pages inside the container */
	const submissionsName = 'submissions';
	const contactsName = 'contacts';

	/** Values of submission_status and priority */
	const statuses = ['new', 'read', 'spam'];
	const priorities = ['high', 'normal', 'low'];

	/** Lowest scores for a high and a normal priority (priority()) */
	const scoreHigh = 4;
	const scoreNormal = 2;

	/** A message this long is a real one, in characters */
	const realMessage = 40;

	/** Longest value and most values kept of what a form sent (json_data) */
	const maxValue = 10000;
	const maxValues = 100;

	/** Email providers anyone can have an address at: not a business email. By the name before the ending */
	const freeEmail = [
		'gmail', 'googlemail', 'outlook', 'hotmail', 'live', 'msn', 'yahoo', 'ymail', 'rocketmail', 'icloud', 'me', 'mac',
		'aol', 'gmx', 'web', 'mail', 'proton', 'protonmail', 'pm', 'zoho', 'yandex', 'tutanota', 'tuta', 'fastmail', 'hey',
		'qq', '163', '126', 't-online', 'freenet', 'libero', 'orange', 'wanadoo', 'laposte', 'free', 'comcast', 'inbox',
	];

	/** True while submit() writes: the rules for website users don't apply to it (check()) */
	protected bool $submitting = false;

	public static function getModuleInfo(): array {
		return [
			'title' => 'Inbox',
			'version' => 1,
			'summary' => 'Every form submission of a website in one place, with contacts, priorities and an activity log',
			'author' => 'Ivan Milincic',
			'icon' => 'inbox',
			'singular' => true,
			// Websites finds loaded modules that implement WebsiteModule (Websites::modules())
			'autoload' => true,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'RockMigrations', 'MigrationHelper', 'AutoloadHooks', 'Multisite', 'PageActivity'],
		];
	}

	/**
	 * The module's section of every website (WebsiteModule)
	 */
	public function websiteModule(): array {
		return [
			'name' => self::name,
			'title' => 'Inbox',
			'template' => self::template,
			'pages' => [
				self::submissionsName => ['template' => self::templateSubmissions, 'title' => 'Submissions'],
				self::contactsName => ['template' => self::templateContacts, 'title' => 'Contacts'],
			],
			'children' => [
				self::template => [self::templateSubmissions, self::templateContacts],
				self::templateSubmissions => [self::templateSubmission],
				self::templateSubmission => [PageActivity::template],
				self::templateContacts => [self::templateContact],
				self::templateContact => [PageActivity::template],
			],
			// Editors work with them; only website admins delete them
			'adminStructure' => [self::templateSubmission, self::templateContact],
			// Personal data: a restore never deletes new submissions or brings back erased ones
			'snapshots' => false,
			'publicApi' => false,
			'settings' => [
				['name' => 'notify', 'kind' => 'toggle', 'label' => 'Email notifications', 'description' => 'Send an email for every new submission, with a link to it and nothing the visitor wrote.'],
				['name' => 'recipients', 'kind' => 'text', 'label' => 'Recipients', 'multilanguage' => false, 'maxlength' => 1000, 'description' => 'Email addresses, separated by commas. An address that is also the website\'s contact email gets two emails for a contact form.'],
			],
		];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Submissions                                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Has the website an inbox: its container and submissions page exist and the container is published?
	 */
	public function isOn(WebsitePage $website): bool {
		$container = $website->container(self::name);
		return $container->id > 0 && !$container->isUnpublished() && !$container->isTrash() && $this->section($website, self::submissionsName)->id > 0;
	}

	/**
	 * Save a sent form in the website's inbox, with its contact, and send the notification
	 *
	 * For endpoints, after they validated the form. Too long values are cut, never refused: a
	 * message isn't lost for it. Works for guests; doesn't check access.
	 *
	 * ~~~~~
	 * if($modules->isInstalled('Inbox')) {
	 *   $modules->get('Inbox')->submit($website, ['form' => 'contact', 'name' => $data['name'], 'email' => $data['email'], 'data' => $data]);
	 * }
	 * ~~~~~
	 *
	 * @param WebsitePage $website
	 * @param array $values All optional, but one of name, email, phone, company, message or data is needed:
	 *   - `form` (string): which form, e.g. "contact" (default)
	 *   - `name`, `email`, `phone`, `company`, `message` (string)
	 *   - `page` (string): address or path of the page it was sent from; its utm_… parameters are kept as the campaign
	 *   - `referrer` (string): where the visitor came from
	 *   - `language` (string): language name (default: the request's)
	 *   - `data` (array): everything the form sent, kept in json_data. Leave out what isn't the
	 *     visitor's content (honeypot, IP address)
	 * @return Page|null The submission, or null when the website has no inbox (isOn())
	 * @throws WireException When there is nothing to save
	 *
	 */
	public function submit(WebsitePage $website, array $values): ?Page {
		if(!$this->isOn($website)) return null;

		$line = fn(string $key, int $max): string => $this->line($values[$key] ?? '', $max);
		$email = $this->email($values['email'] ?? '');
		$message = $this->text($values['message'] ?? '', self::maxValue);
		$data = $this->cleanData((array) ($values['data'] ?? []));
		$fields = ['email' => $email, 'phone' => $line('phone', 50), 'company' => $line('company', 200), 'message' => $message];
		$name = $line('name', 255);
		if($name === '' && !count(array_filter($fields, 'strlen')) && !count($data)) throw new WireException('An empty submission', 422);

		$user = $this->wire()->user;
		$source = $this->sourceUrl($values['page'] ?? '');
		$priority = $this->priority($fields);
		$json = [
			'data' => (object) $data,
			'source' => array_filter([
				'referrer' => $this->sourceUrl($values['referrer'] ?? ''),
				'language' => $line('language', 64) ?: ($user->language && $user->language->id ? $user->language->name : 'default'),
				'campaign' => $this->campaign($source),
			]),
			'priority' => ['score' => $priority['score'], 'reasons' => $priority['reasons']],
		];

		$this->submitting = true;
		try {
			$contact = $email !== '' ? $this->saveContact($website, ['name' => $name] + $fields) : null;
			$submission = $this->wire()->pages->newPage(['template' => self::templateSubmission, 'parent' => $this->section($website, self::submissionsName)]);
			$submission->of(false);
			$submission->name = $this->newName();
			$this->setTitle($submission, $name ?: ($email ?: 'Unknown'));
			$submission->setArray($fields + [
				'form_name' => $line('form', 100) ?: 'contact',
				'source_url' => $source,
				'submission_status' => 'new',
				'priority' => $priority['priority'],
				'json_data' => json_encode($json, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR),
			]);
			if($contact) $submission->set('contact', $contact);
			$submission->save();
		} finally {
			$this->submitting = false;
		}
		$this->notify($website, $submission);
		return $submission;
	}

	/**
	 * Who to answer first, from what a visitor sent
	 *
	 * Business email 2 points; phone number, company and a real message 1 each. High from 4,
	 * normal from 2.
	 *
	 * @param array $fields email, phone, company, message (strings)
	 * @return array { priority: "high", score: 4, reasons: ["Business email", …] }
	 *
	 */
	public function priority(array $fields): array {
		$get = fn(string $key): string => trim((string) ($fields[$key] ?? ''));
		$reasons = [];
		$score = 0;
		if($this->isBusinessEmail($get('email'))) { $score += 2; $reasons[] = 'Business email'; }
		if(strlen(preg_replace('/\D/', '', $get('phone'))) >= 6) { $score++; $reasons[] = 'Phone number'; }
		if($get('company') !== '') { $score++; $reasons[] = 'Company'; }
		if(mb_strlen($get('message')) >= self::realMessage) { $score++; $reasons[] = 'Real message'; }
		return [
			'priority' => $score >= self::scoreHigh ? 'high' : ($score >= self::scoreNormal ? 'normal' : 'low'),
			'score' => $score,
			'reasons' => $reasons,
		];
	}

	/**
	 * Is it an address at a domain of its own, not at a provider anyone can use (freeEmail)?
	 */
	public function isBusinessEmail(string $email): bool {
		$domain = strtolower((string) substr((string) strrchr($email, '@'), 1));
		if($domain === '') return false;
		// The provider's own domain (yahoo.co.uk), not a company's subdomain (mail.example.com)
		$isProvider = preg_match('/^([a-z0-9-]+)\.[a-z]{2,3}(\.[a-z]{2})?$/', $domain, $m) && in_array($m[1], self::freeEmail, true);
		return !$isProvider;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Contacts                                                                           */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website's contact with this email address, or a NullPage
	 */
	public function contact(WebsitePage $website, string $email): Page {
		$pages = $this->wire()->pages;
		$email = $this->email($email);
		$contacts = $this->section($website, self::contactsName);
		if($email === '' || !$contacts->id) return $pages->newNullPage();
		return $pages->get("parent_id=$contacts->id, template=" . self::templateContact . ', email=' . $this->wire()->sanitizer->selectorValue($email) . ', include=all');
	}

	/**
	 * The contact of a submission: made when its email is new, else only its blank fields are
	 * filled. Anyone can type anyone's address in a form, so what is known never changes.
	 */
	protected function saveContact(WebsitePage $website, array $fields): ?Page {
		$contacts = $this->section($website, self::contactsName);
		if(!$contacts->id) return null;
		// Two forms with a new address at the same time make one contact
		$database = $this->wire()->database;
		$lock = 'inbox-' . sha1("$contacts->id|$fields[email]");
		$query = $database->prepare('SELECT GET_LOCK(:name, 5)');
		$query->execute([':name' => $lock]);
		$query->closeCursor();
		try {
			$contact = $this->contact($website, $fields['email']);
			$isNew = !$contact->id;
			if($isNew) {
				$contact = $this->wire()->pages->newPage(['template' => self::templateContact, 'parent' => $contacts]);
				$contact->name = $this->newName();
			}
			$contact->of(false);
			if($isNew) {
				$contact->set('email', $fields['email']);
				$this->setTitle($contact, $fields['name'] ?: $fields['email']);
			} else if($fields['name'] !== '' && in_array($this->title($contact), ['', $fields['email']], true)) {
				$this->setTitle($contact, $fields['name']);
			}
			foreach(['phone', 'company'] as $key) {
				if($fields[$key] !== '' && (string) $contact->getUnformatted($key) === '') $contact->set($key, $fields[$key]);
			}
			if($isNew || $contact->isChanged()) $contact->save();
			return $contact;
		} finally {
			$query = $database->prepare('SELECT RELEASE_LOCK(:name)');
			$query->execute([':name' => $lock]);
			$query->closeCursor();
		}
	}

	/**
	 * Finding and erasing a person's data, and deleting spam
	 */
	public function privacy(): InboxPrivacy {
		return $this->wire(new InboxPrivacy($this));
	}

	/**
	 * What the CMS app's screens show (api/)
	 */
	public function cms(): InboxCms {
		return $this->wire(new InboxCms($this));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Rules (hooks/)                                                                     */
	/* ---------------------------------------------------------------------------------- */

	/** Fields of a submission website users change: the rest is what the visitor sent */
	const editableFields = ['submission_status', 'priority'];

	/**
	 * May the current user change this field (or "name") of a submission or contact?
	 *
	 * Superusers everything; website users a submission's status and priority; website admins
	 * also contacts.
	 */
	public function canEditField(Page $page, string $field): bool {
		$websites = Websites::instance();
		if($this->submitting || !$websites->isWebsiteUser()) return true;
		if($page->template->name === self::templateSubmission) return in_array($field, self::editableFields, true);
		return $websites->isWebsiteAdmin();
	}

	/**
	 * Check a submission or contact about to be saved, by anyone
	 *
	 * @param Page $page
	 * @param string[] $changes Names of what is about to be saved
	 * @throws WebsiteRuleException
	 *
	 */
	public function check(Page $page, array $changes): void {
		if(!$this->isInInbox($page) || $this->submitting) return;
		$isNew = !$page->id;
		if($page->template->name === self::templateSubmission) {
			if($isNew) throw new WebsiteRuleException('Submissions come from forms: they can\'t be added');
		}
		if(!$isNew) foreach($changes as $name) {
			if(!$this->canEditField($page, $name)) throw new WebsiteRuleException('This can\'t be changed', [$name => 'Not editable']);
		}
		if($page->template->name !== self::templateContact) return;
		if(!$isNew && !in_array('email', $changes, true)) return;
		$email = $this->email($page->getUnformatted('email'));
		if($email === '') throw new WebsiteRuleException('A contact needs an email address', ['email' => 'A valid email address is needed']);
		$other = $this->wire()->pages->get("parent_id=$page->parent_id, template=" . self::templateContact . ', email=' . $this->wire()->sanitizer->selectorValue($email) . ", id!=$page->id, include=all");
		if($other->id) throw new WebsiteRuleException('There is a contact with this email address', ['email' => 'Another contact has this address']);
		$page->set('email', $email);
	}

	/**
	 * Check the settings about to be saved: notifications need valid recipients
	 *
	 * @throws WebsiteRuleException
	 *
	 */
	public function checkSettings(Page $container): void {
		$settings = json_decode((string) $container->getUnformatted('json_data'), true);
		if(!is_array($settings)) return;
		$recipients = Websites::splitEmails((string) ($settings['recipients'] ?? ''));
		foreach($recipients as $recipient) {
			if($this->email($recipient) === '') {
				$message = "\"$recipient\" is not an email address";
				throw new WebsiteRuleException($message, ['json_data.recipients' => $message]);
			}
		}
		if(!empty($settings['notify']) && !count($recipients)) {
			throw new WebsiteRuleException('Notifications need recipients', ['json_data.recipients' => 'Add at least one address, or turn notifications off']);
		}
	}

	/**
	 * Is the page in an inbox? The contact template may be used by other modules too
	 */
	public function isInInbox(Page $page): bool {
		return $page->parent && $page->parent->id && in_array($page->parent->template->name, [self::templateSubmissions, self::templateContacts], true);
	}

	/**
	 * The text of a submission's or contact's activity (PageActivity::describe()): a submission's
	 * new status and priority by name, what a form did to a contact; $text for everything else
	 *
	 * The CMS app words them with these texts: activity.tsx in cms/src/modules/inbox/.
	 */
	public function describeActivity(Page $page, string $event, array $changes, string $text): string {
		if($page->template->name === self::templateContact) {
			if($event === 'created') return $this->submitting ? 'Added by a form' : 'Added';
			return $event === 'changed' && $this->submitting ? str_replace('Changed: ', 'Filled in by a form: ', $text) : $text;
		}
		if($event === 'created') return 'Received';
		if($event !== 'changed') return $text;
		$texts = [];
		foreach(['submission_status' => 'Status', 'priority' => 'Priority'] as $name => $label) {
			if(!in_array($name, $changes, true)) continue;
			$option = $page->getUnformatted($name)->first();
			$texts[] = "$label changed to " . ($option ? $option->title : 'none');
		}
		// Changed together with other fields: their names stay
		return count($texts) && !count(array_diff($changes, self::editableFields)) ? implode('. ', $texts) : $text;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The submissions or contacts page of a website, or a NullPage
	 */
	public function section(WebsitePage $website, string $name): Page {
		$pages = $this->wire()->pages;
		$template = $this->websiteModule()['pages'][$name]['template'] ?? null;
		$container = $website->container(self::name);
		if(!$template || !$container->id) return $pages->newNullPage();
		return $pages->get("parent_id=$container->id, name=$name, template=$template, include=all");
	}

	/**
	 * Tell the recipients in the settings about a new submission: a link, no personal data
	 *
	 * Never fails: the submission is saved. A failure is logged.
	 */
	protected function notify(WebsitePage $website, Page $submission): void {
		$settings = Websites::instance()->moduleSettings($website, self::name);
		$recipients = Websites::splitEmails((string) ($settings['recipients'] ?? ''));
		if(empty($settings['notify']) || !count($recipients)) return;
		try {
			$title = $this->line($this->title($website), 200);
			$priority = $submission->getUnformatted('priority')->first();
			$cmsUrl = rtrim((string) $this->wire()->config->get('cmsUrl'), '/');
			$lines = ["$title has a new submission.", '', 'Form: ' . $submission->getUnformatted('form_name')];
			if($priority) $lines[] = "Priority: $priority->title";
			if($cmsUrl !== '') array_push($lines, '', "$cmsUrl/$website->name/modules/" . self::name . "/submissions/$submission->id");
			// One email each: recipients don't see each other's addresses
			foreach($recipients as $recipient) {
				$mail = $this->wire()->mail->new();
				if(!$mail->to($recipient)->subject("New submission, $title")->body(implode("\n", $lines))->send()) {
					throw new WireException('not sent');
				}
			}
		} catch(\Throwable $e) {
			$this->wire()->log->error("Inbox: notification of submission $submission->id: " . $e->getMessage());
		}
	}

	/** A valid address in lowercase, else "" */
	public function email($value): string {
		$value = is_string($value) ? mb_strtolower(trim($value)) : '';
		return $value !== '' && $this->wire()->sanitizer->email($value) === $value ? $value : '';
	}

	/** Text without control characters, line breaks as \n, cut to $max characters */
	protected function text($value, int $max): string {
		if(!is_scalar($value)) return '';
		$value = mb_scrub((string) $value, 'UTF-8');
		$value = preg_replace('/[^\P{C}\n\t]/u', '', str_replace(["\r\n", "\r"], "\n", $value));
		return mb_substr(trim((string) $value), 0, $max);
	}

	/** As text(), on one line */
	protected function line($value, int $max): string {
		return mb_substr(trim((string) preg_replace('/\s+/u', ' ', $this->text($value, $max * 2))), 0, $max);
	}

	/** An http(s) address or a path; "" for anything else (it becomes a link in the CMS) */
	protected function sourceUrl($value): string {
		$value = $this->line($value, 1024);
		return preg_match('~^(https?://|/(?!/))~i', $value) ? $value : '';
	}

	/** The utm_… parameters of an address: { source: "newsletter", campaign: "spring" } */
	protected function campaign(string $url): array {
		parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
		$out = [];
		foreach(['source', 'medium', 'campaign', 'term', 'content'] as $key) {
			$value = $this->line($query["utm_$key"] ?? '', 200);
			if($value !== '') $out[$key] = $value;
		}
		return $out;
	}

	/** What a form sent, within limits: scalars as they are, lists and objects up to 3 levels */
	protected function cleanData(array $data, int $depth = 3): array {
		$out = [];
		foreach(array_slice($data, 0, self::maxValues, true) as $key => $value) {
			if(is_string($key)) $key = $this->line($key, 100);
			if(is_array($value)) {
				if($depth > 1) $out[$key] = $this->cleanData($value, $depth - 1);
			} else if(is_string($value)) {
				$out[$key] = $this->text($value, self::maxValue);
			} else if(is_scalar($value) || $value === null) {
				$out[$key] = $value;
			}
		}
		return $out;
	}

	/** A page name that tells nothing about the person */
	protected function newName(): string {
		return date('Ymd-His') . '-' . bin2hex(random_bytes(4));
	}

	/** Set the title in the default language, whatever the request's language is */
	protected function setTitle(Page $page, string $title): void {
		$languages = $this->wire()->languages;
		$value = $page->getUnformatted('title');
		if($languages && $value instanceof LanguagesPageFieldValue) {
			$value->setLanguageValue($languages->getDefault(), $title);
			$page->set('title', $value);
			$page->trackChange('title');
		} else {
			$page->set('title', $title);
		}
	}

	/** The title in the default language */
	public function title(Page $page): string {
		$value = $page->getUnformatted('title');
		return $value instanceof LanguagesPageFieldValue ? (string) $value->getDefaultValue() : (string) $value;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Install                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Install: the migrations have made the templates; add the section to every website
	 */
	public function ___install(): void {
		$added = Websites::instance()->installModule($this);
		$this->message(sprintf('Inbox added to %d website(s)', $added));
	}

	/**
	 * Uninstall: delete the section with its pages in every website, then the templates and the
	 * fields only they use. The contact template is Multisite's and stays
	 */
	public function ___uninstall(): void {
		$deleted = Websites::instance()->uninstallModule($this);
		$rm = $this->wire()->modules->get('RockMigrations');
		foreach([self::templateSubmission, self::templateSubmissions, self::templateContacts, self::template] as $name) {
			if($rm && $this->wire()->templates->get($name)) $rm->deleteTemplate($name, true);
		}
		foreach(['submission_status', 'priority', 'form_name', 'source_url', 'contact'] as $name) {
			$field = $this->wire()->fields->get($name);
			if($rm && $field && !count($field->getFieldgroups())) $rm->deleteField($name, true);
		}
		$this->message(sprintf('Inbox removed: %d page(s) deleted', $deleted));
	}
}
