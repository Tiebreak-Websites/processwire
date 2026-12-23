<?php namespace ProcessWire;

/**
 * Personal data in the inboxes: finding and erasing what is stored about an email address, and
 * deleting spam (Inbox::privacy())
 *
 * Everything is deleted for good, with its activities, never trashed. Nothing here checks
 * access: the caller does (website admins, on their websites). Database backups keep what
 * they hold until they expire.
 *
 */
class InboxPrivacy extends Wire {

	/** At most this many submissions per deleteSpam(): a request stays short, the caller repeats it */
	const spamBatch = 50;

	protected Inbox $inbox;

	public function __construct(Inbox $inbox) {
		parent::__construct();
		$this->inbox = $inbox;
	}

	/**
	 * Everything the website's inbox holds about an email address
	 *
	 * @param WebsitePage $website
	 * @param string $email
	 * @return array {
	 *   contact: Page|null,
	 *   submissions: PageArray sent with the address, or belonging to the contact,
	 *   mentions: PageArray other submissions and contacts with the address in their texts, sent
	 *     data or notes: someone else's, so check them before erasing
	 * }
	 * @throws WireException Not an email address
	 *
	 */
	public function find(WebsitePage $website, string $email): array {
		$pages = $this->wire()->pages;
		$email = $this->inbox->email($email);
		if($email === '') throw new WireException('Not an email address', 422);
		$value = $this->wire()->sanitizer->selectorValue($email);
		$contact = $this->inbox->contact($website, $email);
		$submissionsId = $this->inbox->section($website, Inbox::submissionsName)->id;
		$contactsId = $this->inbox->section($website, Inbox::contactsName)->id;

		$submissions = $pages->newPageArray();
		$mentions = $pages->newPageArray();
		if($submissionsId) {
			$in = "parent_id=$submissionsId, template=" . Inbox::templateSubmission . ', include=all';
			$submissions->import($pages->find("$in, email=$value"));
			if($contact->id) $submissions->import($pages->find("$in, contact=$contact->id"));
			$mentions->import($pages->find("$in, title|company|message|json_data%=$value"));
		}
		// Notes, on submissions and contacts of this website
		foreach($pages->find('template=' . PageActivity::template . ', ' . PageActivity::fieldText . "%=$value, include=all") as $activity) {
			if(in_array($activity->parent->parent_id, array_filter([$submissionsId, $contactsId]), true)) $mentions->add($activity->parent);
		}
		if($contactsId) $mentions->import($pages->find("parent_id=$contactsId, template=" . Inbox::templateContact . ", title|company%=$value, include=all"));
		foreach($mentions as $page) {
			if($submissions->has($page) || $page->id === $contact->id || !$this->mentions($page, $email)) $mentions->remove($page);
		}
		return ['contact' => $contact->id ? $contact : null, 'submissions' => $submissions, 'mentions' => $mentions];
	}

	/**
	 * Erase what is stored about an email address: its contact and submissions, with their
	 * activities; other people's submissions that mention it only when asked
	 *
	 * @param WebsitePage $website
	 * @param string $email
	 * @param bool $mentions Also delete what find() returns as mentions
	 * @return array Numbers deleted: { contacts, submissions }, and `mentions` left
	 * @throws WireException Not an email address
	 *
	 */
	public function erase(WebsitePage $website, string $email, bool $mentions = false): array {
		$found = $this->find($website, $email);
		$delete = $this->wire()->pages->newPageArray()->import($found['submissions']);
		if($mentions) $delete->import($found['mentions']);
		if($found['contact']) $delete->add($found['contact']);
		$out = ['contacts' => 0, 'submissions' => 0, 'mentions' => $mentions ? 0 : $found['mentions']->count()];
		foreach($delete as $page) {
			$out[$page->template->name === Inbox::templateContact ? 'contacts' : 'submissions']++;
			$this->wire()->pages->delete($page, true);
		}
		// Who and how many, never whose
		$this->wire()->log->save('inbox', "Erased a person's data in $website->name: $out[submissions] submission(s), $out[contacts] contact(s)");
		return $out;
	}

	/**
	 * Delete the website's spam for good, with contacts that have nothing else, one batch at a time
	 *
	 * Only when someone asks for it (the CMS app's button): nothing is deleted on a schedule. Repeat it
	 * while `left` isn't 0.
	 *
	 * A contact goes too when it has no submissions left and nobody but forms ever wrote to it: a
	 * note or a change by a user keeps it.
	 *
	 * @param WebsitePage $website
	 * @return array { submissions: deleted, contacts: deleted, left: spam still there }
	 *
	 */
	public function deleteSpam(WebsitePage $website): array {
		$pages = $this->wire()->pages;
		$out = ['submissions' => 0, 'contacts' => 0, 'left' => 0];
		$parentId = $this->inbox->section($website, Inbox::submissionsName)->id;
		if(!$parentId) return $out;
		$spam = "parent_id=$parentId, template=" . Inbox::templateSubmission . ', submission_status=spam, include=all';
		$contacts = [];
		foreach($pages->find("$spam, limit=" . self::spamBatch) as $submission) {
			$contact = $submission->getUnformatted('contact');
			if($contact instanceof Page && $contact->id) $contacts[$contact->id] = $contact;
			$pages->delete($submission, true);
			$out['submissions']++;
		}
		$guestId = (int) $this->wire()->config->guestUserPageID;
		foreach($contacts as $contact) {
			if(!$contact->modifiedUser->isGuest() || $pages->count("contact=$contact->id, include=all")) continue;
			$byUsers = "parent_id=$contact->id, template=" . PageActivity::template . ", created_users_id!=$guestId, include=all";
			if($pages->count($byUsers)) continue;
			$pages->delete($contact);
			$out['contacts']++;
		}
		$out['left'] = $pages->count($spam);
		if($out['submissions']) $this->wire()->log->save('inbox', "Deleted spam in $website->name: $out[submissions] submission(s), $out[contacts] contact(s)");
		return $out;
	}

	/**
	 * Is the address in the page's texts as a whole ("ana@x.co" isn't in "joana@x.co")?
	 */
	protected function mentions(Page $page, string $email): bool {
		$texts = [];
		foreach(['title', 'company', 'message', 'json_data'] as $name) {
			if(!$page->template->hasField($name)) continue;
			$value = $page->getUnformatted($name);
			$texts[] = $value instanceof LanguagesPageFieldValue ? implode("\n", $value->getArray()) : (string) $value;
		}
		foreach($this->wire()->modules->get('PageActivity')->all($page) as $activity) $texts[] = $activity['text'];
		// In JSON a line break before the address is \n, whose "n" isn't part of it
		$text = str_replace(['\\n', '\\t'], ' ', implode("\n", $texts));
		return (bool) preg_match('/(?<![\w.+-])' . preg_quote($email, '/') . '(?![\w-]|\.\w)/iu', $text);
	}
}
