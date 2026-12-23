<?php namespace ProcessWire;

/**
 * PageActivity
 *
 * What was done on a page: short entries ("Status changed to Read", a note), each a
 * page_activity page below the page it is about. As child pages, they follow their page:
 * its access, the trash, and deleting it deletes them.
 *
 *   PageActivity.module.php   supports(), add(), all(), count(), describe() (hookable)
 *   migrations/               template page_activity, fields message and activity_type
 *   hooks/                    record.php records what happens to pages; the others: entries
 *                             are read-only, only this module makes them, and deleting a
 *                             page takes its activities along
 *
 * - Recorded by hooks: a page with activities is created, changed (which fields, never their
 *   values), published, unpublished, trashed, restored. Other modules hook describe() to
 *   word an entry their way or leave it out. By hand: add(), e.g. a note a user writes.
 * - Opt-in: only pages whose template names page_activity in its childTemplates have
 *   activities (a template that allows any child doesn't).
 * - An entry is never changed after it is made.
 * - Texts hold no personal data of others: "Email changed", never the old or new address.
 *
 * Not autoloaded (its hooks are files, attached while it is installed).
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class PageActivity extends WireData implements Module {

	/** The template of an activity, and its fields */
	const template = 'page_activity';
	const fieldText = 'message';
	const fieldType = 'activity_type';

	/** Type of an entry written by hand; recorded ones have their event as type (events) */
	const typeNote = 'note';

	/** Recorded events: type => text (`changed` gets the changed fields' labels) */
	const events = [
		'created' => 'Created',
		'changed' => 'Changed: %s',
		'published' => 'Published',
		'unpublished' => 'Unpublished',
		'trashed' => 'Moved to the trash',
		'restored' => 'Restored from the trash',
	];

	/** Longest text, in characters */
	const maxText = 5000;

	/** @var array<int, true> Pages made in this request whose creation is recorded */
	protected array $created = [];

	public static function getModuleInfo(): array {
		return [
			'title' => 'Page activity',
			'version' => 1,
			'summary' => 'An activity log on pages: what was done and notes, as child pages of templates that allow them',
			'author' => 'Ivan Milincic',
			'icon' => 'list-ul',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'RockMigrations', 'MigrationHelper', 'AutoloadHooks'],
		];
	}

	/**
	 * May the page have activities? Its template names page_activity in its childTemplates
	 */
	public function supports(Page $page): bool {
		$template = $this->wire()->templates->get(self::template);
		if(!$template || !$page->id || $page->template->noChildren) return false;
		return in_array((int) $template->id, array_map('intval', $page->template->childTemplates), true);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Recording (hooks/record.php)                                                       */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Record something that happened to a page, if it has activities
	 *
	 * Never stops what it records: a failure is logged.
	 *
	 * @param Page $page
	 * @param string $event One of `events`
	 * @param string[] $changes For `changed`: names of what was saved
	 *
	 */
	public function record(Page $page, string $event, array $changes = []): void {
		if(!$this->supports($page)) return;
		// A new page's first save and publishing are its creation
		$isNew = $page->get('_inserted') > 0;
		if($event === 'created') $this->created[$page->id] = true;
		else if($isNew && ($event === 'published' || !isset($this->created[$page->id]))) return;
		if($event === 'changed') {
			// Fields only: the page's name, parent and status have events of their own
			$changes = array_values(array_unique(array_filter($changes, fn($name) => $page->template->fieldgroup->hasField($name))));
			if(!count($changes)) return;
		}
		try {
			$text = $this->describe($page, $event, $changes);
			if(trim($text) !== '') $this->add($page, $text, $event);
		} catch(\Throwable $e) {
			$this->wire()->log->error("PageActivity: '$event' of page $page->id not recorded: " . $e->getMessage());
		}
	}

	/**
	 * The text of a recorded event; an empty string records nothing
	 *
	 * Hook after it to word a template's events (hook file of the module that owns it). Texts
	 * are stored as they are, so never put personal data in one.
	 *
	 * @param Page $page
	 * @param string $event One of `events`
	 * @param string[] $changes For `changed`: names of the changed fields
	 * @return string
	 *
	 */
	public function ___describe(Page $page, string $event, array $changes = []): string {
		$labels = [];
		foreach($changes as $name) {
			$field = $page->template->fieldgroup->getFieldContext($name);
			$labels[] = $field && (string) $field->label !== '' ? (string) $field->label : $name;
		}
		return sprintf(self::events[$event] ?? $event, implode(', ', $labels));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Activities                                                                         */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Add an activity to a page by hand, by the current user
	 *
	 * Doesn't check access: the caller decides who may.
	 *
	 * @param Page $page A saved page whose template allows activities
	 * @param string $text Plain text, may have several lines
	 * @param string $type typeNote or a module's own: lowercase letters, digits, hyphens
	 * @return array The activity, as in all()
	 * @throws WireException The page can't have activities, or the text or type is invalid
	 *
	 */
	public function add(Page $page, string $text, string $type = self::typeNote): array {
		if(!$this->supports($page)) {
			throw new WireException("Pages of template '{$page->template}' can't have activities: add " . self::template . ' to its childTemplates');
		}
		if(!preg_match('/^[a-z][a-z0-9-]{0,63}$/', $type)) throw new WireException('Invalid activity type', 422);
		$text = trim(str_replace(["\r\n", "\r"], "\n", $text));
		if($text === '') throw new WireException('An activity needs a text', 422);
		if(mb_strlen($text) > self::maxText) throw new WireException(sprintf('At most %d characters', self::maxText), 422);

		$activity = $this->wire()->pages->newPage(['template' => self::template, 'parent' => $page]);
		$activity->of(false);
		$activity->name = date('Ymd-His') . '-' . bin2hex(random_bytes(4));
		$activity->set(self::fieldText, $text);
		$activity->set(self::fieldType, $type);
		// Never among the page's children on a website
		$activity->addStatus(Page::statusHidden);
		$activity->save();
		return $this->info($activity);
	}

	/**
	 * Activities of a page, newest first
	 *
	 * @param Page $page
	 * @param int $limit At most this many; 0 for all
	 * @param int $start Skip this many (paging)
	 * @return array[] Each { id, type, text, created, createdBy }: `text` is plain text, not
	 *   entity encoded; `created` ISO 8601; `createdBy` the user's name, null for a guest or a
	 *   deleted user
	 *
	 */
	public function all(Page $page, int $limit = 0, int $start = 0): array {
		if(!$this->supports($page)) return [];
		$selector = $this->selector($page) . ', sort=-id';
		if($limit > 0) $selector .= ", start=" . max(0, $start) . ", limit=$limit";
		$out = [];
		foreach($this->wire()->pages->find($selector) as $activity) $out[] = $this->info($activity);
		return $out;
	}

	/**
	 * Number of activities of a page
	 */
	public function count(Page $page): int {
		return $this->supports($page) ? $this->wire()->pages->count($this->selector($page)) : 0;
	}

	/**
	 * Has the page children, and are all of them activities? Then deleting it may delete them
	 */
	public function hasOnlyActivities(Page $page): bool {
		if(!$page->id || !$this->supports($page)) return false;
		$pages = $this->wire()->pages;
		$children = $pages->count("parent_id=$page->id, include=all");
		return $children > 0 && $children === $pages->count($this->selector($page));
	}

	/**
	 * Stop a change to an activity that exists (hooks/keep-unchanged.php)
	 *
	 * @param Page $activity
	 * @param string[] $changes Names of what is about to be saved
	 * @throws WireException
	 *
	 */
	public function checkUnchanged(Page $activity, array $changes): void {
		if(!$activity->id || $activity->isNew()) return;
		$fixed = [self::fieldText, self::fieldType, 'template', 'templates_id', 'created', 'created_users_id'];
		if(count(array_intersect($fixed, $changes))) throw new WireException('Activities can not be changed', 422);
	}

	protected function selector(Page $page): string {
		return "parent_id=$page->id, template=" . self::template . ', include=all';
	}

	/**
	 * An activity as returned by add() and all()
	 */
	protected function info(Page $activity): array {
		$user = $this->wire()->users->get((int) $activity->created_users_id);
		return [
			'id' => $activity->id,
			'type' => (string) $activity->getUnformatted(self::fieldType),
			'text' => (string) $activity->getUnformatted(self::fieldText),
			'created' => date('c', (int) $activity->created),
			'createdBy' => $user && $user->id && !$user->isGuest() ? $user->name : null,
		];
	}

	/**
	 * Uninstall: delete every activity, the template and the field only it uses (`message` is
	 * shared and stays)
	 */
	public function ___uninstall(): void {
		/** @var RockMigrations $rm */
		$rm = $this->wire()->modules->get('RockMigrations');
		if($this->wire()->templates->get(self::template)) $rm->deleteTemplate(self::template, true);
		$field = $this->wire()->fields->get(self::fieldType);
		if($field && !count($field->getFieldgroups())) $rm->deleteField(self::fieldType, true);
	}
}
