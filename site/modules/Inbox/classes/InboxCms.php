<?php namespace ProcessWire;

/**
 * What the CMS app's Inbox screens read: the dashboard, lists, one submission or contact, and the
 * CSV export (Inbox::cms(), used by api/)
 *
 * Only website() checks access: endpoints get their website from it.
 *
 */
class InboxCms extends Wire {

	/** Rows per page of the lists; CMS: PAGE_SIZE in cms/src/modules/inbox/api.ts */
	const pageSize = 25;

	/** Submissions in each list of the dashboard */
	const dashboardSize = 6;

	/** Newest activities sent with a submission */
	const maxActivities = 200;

	/** Pages loaded at a time by the export */
	const exportBatch = 500;

	/** Fields read in the same query as a list's pages */
	const submissionFields = ['title', 'email', 'phone', 'company', 'message', 'form_name', 'submission_status', 'priority'];
	const contactFields = ['title', 'email', 'phone', 'company'];

	protected Inbox $inbox;

	public function __construct(Inbox $inbox) {
		parent::__construct();
		$this->inbox = $inbox;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Access                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A website by name, whose inbox the current user may read
	 *
	 * @param string $name
	 * @param bool $admin Only its website admins (and superusers): delete, erase, export
	 * @throws Wire404Exception Unknown, not the user's, or without an inbox
	 * @throws WirePermissionException Not an admin
	 *
	 */
	public function website(string $name, bool $admin = false): WebsitePage {
		$user = $this->wire()->user;
		$websites = Websites::instance();
		$website = $this->wire()->pages->get('parent=1, template=website, include=all, name=' . $this->wire()->sanitizer->pageName($name));
		$mayRead = $website instanceof WebsitePage && ($user->isSuperuser() || ($websites->isWebsiteUser($user) && $websites->hasWebsite($website, $user)));
		if(!$mayRead || !$this->inbox->isOn($website)) throw new Wire404Exception('Unknown website, or it has no inbox');
		if($admin && !$user->isSuperuser() && !$websites->isWebsiteAdmin($user)) throw new WirePermissionException('Only website admins can do this');
		return $website;
	}

	/**
	 * A submission or contact of the website by ID
	 *
	 * @param string $section Inbox::submissionsName or Inbox::contactsName
	 * @throws Wire404Exception
	 *
	 */
	public function page(WebsitePage $website, string $section, int $id): Page {
		$page = $id > 0 ? $this->wire()->pages->get("id=$id, " . $this->in($website, $section)) : null;
		if(!$page || !$page->id) throw new Wire404Exception('Not found');
		return $page;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Screens                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The dashboard: who to answer first (new, by priority, longest waiting first), the latest
	 * submissions and a few counts
	 */
	public function dashboard(WebsitePage $website): array {
		$pages = $this->wire()->pages;
		$in = $this->in($website, Inbox::submissionsName);
		$limit = 'limit=' . self::dashboardSize;
		return [
			'new' => $pages->count("$in, submission_status=new"),
			'high' => $pages->count("$in, submission_status=new, priority=high"),
			'week' => $pages->count("$in, submission_status=new|done, created>=" . (time() - 7 * 86400)),
			'contacts' => $pages->count($this->in($website, Inbox::contactsName)),
			'answer' => $this->submissionItems("$in, submission_status=new, sort=priority, sort=created, sort=id, $limit"),
			'latest' => $this->submissionItems("$in, submission_status=new|done, sort=-created, sort=-id, $limit"),
		];
	}

	/**
	 * A page of the submissions, newest first
	 *
	 * @param WebsitePage $website
	 * @param array $filter All optional: `status`, `priority`, `form`, `contact` (ID), `q` (in the name,
	 *   email, phone, company and message), `page` (from 1)
	 * @return array { items, total, forms: names of the website's forms }
	 *
	 */
	public function submissions(WebsitePage $website, array $filter = []): array {
		$sanitizer = $this->wire()->sanitizer;
		$selector = $this->in($website, Inbox::submissionsName);
		if(in_array($filter['status'] ?? '', Inbox::statuses, true)) $selector .= ", submission_status=$filter[status]";
		if(in_array($filter['priority'] ?? '', Inbox::priorities, true)) $selector .= ", priority=$filter[priority]";
		if(($filter['form'] ?? '') !== '') $selector .= ', form_name=' . $sanitizer->selectorValue($filter['form']);
		if(!empty($filter['contact'])) $selector .= ', contact=' . (int) $filter['contact'];
		$selector .= $this->search('title|email|phone|company|message', $filter['q'] ?? '');
		return [
			'items' => $this->submissionItems("$selector, sort=-created, sort=-id, " . $this->paging($filter)),
			'total' => $this->wire()->pages->count($selector),
			'forms' => $this->forms($website),
		];
	}

	/**
	 * A submission with everything known about it and its activities
	 */
	public function submission(Page $submission): array {
		$json = json_decode((string) $submission->getUnformatted('json_data'), true);
		$json = is_array($json) ? $json : [];
		$contact = $submission->getUnformatted('contact');
		/** @var PageActivity $activity */
		$activity = $this->wire()->modules->get('PageActivity');
		$info = $this->submissionInfo($submission);
		unset($info['excerpt']);
		return $info + [
			'message' => (string) $submission->getUnformatted('message'),
			'sourceUrl' => (string) $submission->getUnformatted('source_url'),
			'contact' => $contact instanceof Page && $contact->id ? $this->contactInfo($contact) : null,
			// Other submissions of the same person
			'others' => $contact instanceof Page && $contact->id ? $this->wire()->pages->count("contact=$contact->id, id!=$submission->id, include=all") : 0,
			'data' => (object) (is_array($json['data'] ?? null) ? $json['data'] : []),
			'source' => (object) (is_array($json['source'] ?? null) ? $json['source'] : []),
			'reasons' => array_values(array_filter((array) ($json['priority']['reasons'] ?? []), 'is_string')),
			'activities' => $activity->all($submission, self::maxActivities),
		];
	}

	/**
	 * A page of the contacts by name, each with its number of submissions
	 *
	 * @param WebsitePage $website
	 * @param array $filter `q` (in the name, email, phone and company), `page` (from 1)
	 * @return array { items, total }
	 *
	 */
	public function contacts(WebsitePage $website, array $filter = []): array {
		$selector = $this->in($website, Inbox::contactsName) . $this->search('title|email|phone|company', $filter['q'] ?? '');
		$contacts = $this->load("$selector, sort=title, sort=id, " . $this->paging($filter), self::contactFields);
		$counts = $this->submissionCounts(array_map(fn(Page $contact) => $contact->id, $contacts));
		$items = [];
		foreach($contacts as $contact) $items[] = $this->contactInfo($contact) + ['submissions' => $counts[$contact->id] ?? 0];
		return ['items' => $items, 'total' => $this->wire()->pages->count($selector)];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Export                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Write all submissions or contacts of the website as CSV, oldest first, to a stream
	 *
	 * In batches, so a large inbox doesn't fill the memory.
	 *
	 * @param WebsitePage $website
	 * @param string $section Inbox::submissionsName or Inbox::contactsName
	 * @param resource $stream
	 * @return int Rows written, without the header
	 *
	 */
	public function export(WebsitePage $website, string $section, $stream): int {
		$isContacts = $section === Inbox::contactsName;
		$pages = $this->wire()->pages;
		$header = $isContacts
			? ['ID', 'Created', 'Name', 'Email', 'Phone', 'Company']
			: ['ID', 'Received', 'Form', 'Status', 'Priority', 'Name', 'Email', 'Phone', 'Company', 'Message', 'Page', 'Submitted data'];
		// UTF-8 for Excel
		fwrite($stream, "\u{FEFF}");
		fputcsv($stream, $header, ',', '"', '');
		$fields = $isContacts ? self::contactFields : array_merge(self::submissionFields, ['source_url', 'json_data']);
		$rows = 0;
		$last = 0;
		do {
			$found = $pages->findJoin($this->in($website, $section) . ", id>$last, sort=id, limit=" . self::exportBatch, $fields, ['getTotal' => false]);
			foreach($found as $page) {
				$text = fn(string $name): string => (string) $page->getUnformatted($name);
				$row = [$page->id, date('Y-m-d H:i:s', (int) $page->created)];
				$person = [$this->inbox->title($page), $text('email'), $text('phone'), $text('company')];
				if($isContacts) {
					$row = array_merge($row, $person);
				} else {
					$json = json_decode($text('json_data'), true);
					$data = is_array($json) && !empty($json['data']) ? json_encode($json['data'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '';
					$row = array_merge($row, [$text('form_name'), $this->option($page, 'submission_status'), $this->option($page, 'priority')], $person, [$text('message'), $text('source_url'), $data]);
				}
				fputcsv($stream, array_map([$this, 'csvValue'], $row), ',', '"', '');
				$last = $page->id;
				$rows++;
			}
			$count = $found->count();
			$pages->uncacheAll();
		} while($count === self::exportBatch);
		$this->wire()->log->save('inbox', "Exported $website->name: $rows $section");
		return $rows;
	}

	/**
	 * A cell that a spreadsheet won't run as a formula: strangers wrote these texts. Phone
	 * numbers keep their +
	 */
	protected function csvValue($value): string {
		$value = (string) $value;
		return preg_match('/^\s*[=+\-@\t\r]/', $value) && !preg_match('/^\+[\d\s().\/-]+$/', $value) ? "'$value" : $value;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/** Selector of all pages in the website's submissions or contacts */
	protected function in(WebsitePage $website, string $section): string {
		$template = $section === Inbox::contactsName ? Inbox::templateContact : Inbox::templateSubmission;
		return 'parent_id=' . $this->inbox->section($website, $section)->id . ", template=$template, include=all";
	}

	protected function search(string $fields, $q): string {
		$q = is_string($q) ? mb_substr(trim($q), 0, 100) : '';
		if($q === '') return '';
		$value = $this->wire()->sanitizer->selectorValue($q);
		// Nothing left to search for (only %, quotes…): finds nothing, not everything
		return $value === '' ? ', id<1' : ", $fields%=$value";
	}

	/**
	 * Pages of a selector in its order, with these fields loaded in one query
	 *
	 * Finds the IDs first: a field that is both searched and joined in one query comes back blank
	 * on pages where another field matched.
	 *
	 * @return Page[]
	 *
	 */
	protected function load(string $selector, array $fields): array {
		$pages = $this->wire()->pages;
		$ids = array_map('intval', $pages->findIDs($selector));
		if(!count($ids)) return [];
		$found = [];
		foreach($pages->findJoin('id=' . implode('|', $ids) . ', include=all', $fields, ['getTotal' => false]) as $page) $found[$page->id] = $page;
		return array_values(array_filter(array_map(fn(int $id) => $found[$id] ?? null, $ids)));
	}

	protected function paging(array $filter): string {
		$page = min(max(1, (int) ($filter['page'] ?? 1)), 100000);
		return 'start=' . (($page - 1) * self::pageSize) . ', limit=' . self::pageSize;
	}

	/** Submissions of a selector for a list */
	protected function submissionItems(string $selector): array {
		return array_map(fn(Page $submission) => $this->submissionInfo($submission), $this->load($selector, self::submissionFields));
	}

	protected function submissionInfo(Page $submission): array {
		$text = fn(string $name): string => (string) $submission->getUnformatted($name);
		return [
			'id' => $submission->id,
			'name' => $this->inbox->title($submission),
			'email' => $text('email'),
			'phone' => $text('phone'),
			'company' => $text('company'),
			'excerpt' => mb_substr(trim((string) preg_replace('/\s+/u', ' ', $text('message'))), 0, 160),
			'form' => $text('form_name'),
			'status' => $this->option($submission, 'submission_status') ?: 'new',
			'priority' => $this->option($submission, 'priority') ?: 'normal',
			'created' => date('c', (int) $submission->created),
		];
	}

	protected function contactInfo(Page $contact): array {
		$text = fn(string $name): string => (string) $contact->getUnformatted($name);
		return [
			'id' => $contact->id,
			'name' => $this->inbox->title($contact),
			'email' => $text('email'),
			'phone' => $text('phone'),
			'company' => $text('company'),
			'created' => date('c', (int) $contact->created),
		];
	}

	/** The value (name) of an options field, or "" */
	protected function option(Page $page, string $name): string {
		$option = $page->getUnformatted($name)->first();
		return $option ? (string) $option->value : '';
	}

	/**
	 * Number of submissions of each contact, in one query
	 *
	 * @param int[] $contactIds
	 * @return array<int, int> Contact ID => submissions; none for those without
	 *
	 */
	protected function submissionCounts(array $contactIds): array {
		$ids = implode(',', array_map('intval', $contactIds));
		if($ids === '') return [];
		$table = $this->wire()->database->escapeTable($this->wire()->fields->get('contact')->getTable());
		$query = $this->wire()->database->prepare("SELECT data, COUNT(DISTINCT pages_id) FROM `$table` WHERE data IN($ids) GROUP BY data");
		$query->execute();
		return array_map('intval', $query->fetchAll(\PDO::FETCH_KEY_PAIR));
	}

	/**
	 * Names of the forms the website has submissions of
	 *
	 * @return string[]
	 *
	 */
	protected function forms(WebsitePage $website): array {
		$table = $this->wire()->database->escapeTable($this->wire()->fields->get('form_name')->getTable());
		$query = $this->wire()->database->prepare("SELECT DISTINCT f.data FROM pages p JOIN `$table` f ON f.pages_id=p.id WHERE p.parent_id=:parent ORDER BY f.data LIMIT 50");
		$query->bindValue(':parent', $this->inbox->section($website, Inbox::submissionsName)->id, \PDO::PARAM_INT);
		$query->execute();
		return $query->fetchAll(\PDO::FETCH_COLUMN);
	}
}
