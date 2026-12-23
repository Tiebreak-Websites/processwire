<?php namespace ProcessWire;

require_once __DIR__ . '/WebsiteRevisionsCompare.php';

/**
 * WebsiteRevisions
 *
 * Revisions of the content of the headless multisite CMS's pages and documents: a copy of a
 * page's field values after each save, and restoring a page to one of them. Content only:
 * files and images are never part of a revision (anywhere: page, SEO group, blocks), so a
 * restore leaves them as they are.
 *
 *   WebsiteRevisions.module.php   all(), revision(), compare(), capture(), restore(), delete(),
 *                                 deleteFor()
 *   WebsiteRevisionsCompare.php   the differences between now and a revision, as text
 *   hooks/                        capture after saves, delete with the page, the admin's
 *                                 Revisions tab, its comparison screen, restore and delete
 *   api/                          /api/website-revisions/… (the CMS app's Revisions tab)
 *   abilities/                    website-revisions/list, compare, restore (MCP tools)
 *
 * A revision is a row of the website_revisions table: the page, when, who, and the page's
 * values in JsonApi's write format (JsonApi::exportValues(): every language, references
 * and options by ID, a blocks page's blocks as its json_data), the shape JsonApi::updatePage() takes back.
 *
 * - Taken after a page of a revisioned template (templates) is saved, its blocks (repeater
 *   items) and SEO group (FieldsetPage) included: once per page per request, when the
 *   request ends, and only when the values differ from the newest revision.
 * - The newest `keep` revisions of each page stay (module setting, default 5).
 * - Deleting a page deletes its revisions; trashing it keeps them (it may come back).
 * - Restoring writes the revision's values with JsonApi as the current user. Fields and
 *   options that no longer exist, pages no longer there and fields the user may not edit
 *   are left out (warnings); blocks deleted since come back as new blocks, without images.
 *   Blocks added since are removed. The restored content becomes the newest revision.
 * - Who: users who may edit the page see its revisions and may restore them. Superusers may
 *   also delete single revisions.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 * @property int $keep Revisions kept per page
 *
 */
class WebsiteRevisions extends WireData implements Module, ConfigurableModule {

	/** Templates whose pages get revisions, with the website modules' own (Websites::revisionTemplates()) */
	const templates = ['blocks-page', 'basic-page', 'custom-page'];

	/** Field kinds (JsonApi::fieldKind()) never part of a revision */
	const without = ['file', 'image'];

	/** The revisions table */
	const table = 'website_revisions';

	/** Revisions kept per page unless the module setting says otherwise */
	const defaultKeep = 5;

	/** @var array<int, true> Pages to capture when the request ends (page ID => true) */
	protected array $queue = [];

	protected bool $shutdownRegistered = false;

	public static function getModuleInfo(): array {
		return [
			'title' => 'Website revisions',
			'version' => 100,
			'summary' => 'Revisions of the content of CMS pages and documents, taken on save and restored on request',
			'author' => 'Ivan Milincic',
			'icon' => 'history',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'JsonApi', 'ApiRouter', 'Validation', 'Multisite'],
		];
	}

	public function __construct() {
		parent::__construct();
		$this->set('keep', self::defaultKeep);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Pages and access                                                                    */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Does the page get revisions? Its template is one of `templates` or a website module's `revisions`
	 */
	public function isRevisioned(Page $page): bool {
		if($page->id < 1) return false;
		$name = $page->template->name;
		return in_array($name, self::templates, true) || in_array($name, Websites::instance()->revisionTemplates(), true);
	}

	/**
	 * May the current user see and restore the page's revisions? Users who may edit it
	 */
	public function canEdit(Page $page): bool {
		return $this->isRevisioned($page) && $page->editable();
	}

	/**
	 * May the current user delete single revisions of the page? Superusers who may edit it
	 */
	public function canDelete(Page $page): bool {
		return $this->canEdit($page) && $this->wire()->user->isSuperuser();
	}

	/**
	 * A page with revisions, by ID, that the current user may edit
	 *
	 * @throws Wire404Exception Not a page with revisions
	 * @throws WirePermissionException The user may not edit it
	 */
	public function page(int $id): Page {
		$page = $id > 0 ? $this->wire()->pages->get("id=$id, include=all") : null;
		if(!$page || !$page->id || !$this->isRevisioned($page) || $page->isTrash()) throw new Wire404Exception('Unknown page');
		if(!$page->editable()) throw new WirePermissionException('You may not edit this page');
		return $page;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Revisions                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Revisions of a page, newest first
	 *
	 * @return array[] Each { id, page, created, createdBy, note, current, changes }:
	 *   `current` true for the newest revision when it is the page's content now;
	 *   `changes` the names of the fields that differ from the revision before it (null for
	 *   the oldest)
	 *
	 */
	public function all(Page $page): array {
		$rows = $this->rows($page);
		$now = count($rows) ? $this->hash($this->values($page)) : '';
		$out = [];
		foreach($rows as $i => $row) {
			$older = $rows[$i + 1] ?? null;
			$out[] = $this->info($row, $i === 0 && $row['hash'] === $now, $older ? $this->changes($older['data'], $row['data']) : null);
		}
		return $out;
	}

	/**
	 * One revision of a page, with its values
	 *
	 * @return array As all() plus `values` (field name => value, JsonApi's write format)
	 * @throws Wire404Exception
	 *
	 */
	public function revision(Page $page, int $id): array {
		foreach($this->all($page) as $info) {
			if($info['id'] !== $id) continue;
			$row = $this->row($page, $id);
			return $info + ['values' => $row['data']];
		}
		throw new Wire404Exception('Unknown revision');
	}

	/**
	 * Take a revision of the page's content as it is now, if it differs from the newest one
	 *
	 * Called when a request that saved the page ends (hooks/capture-on-save.php), and by
	 * restore(). Older revisions beyond `keep` are deleted.
	 *
	 * @param string $note What it is (e.g. "Restored from …"); empty for a save
	 * @return array|null The new revision (as all()), or null when nothing changed or the page
	 *   doesn't get revisions
	 *
	 */
	public function capture(Page $page, string $note = ''): ?array {
		unset($this->queue[$page->id]);
		if(!$this->isRevisioned($page) || $page->isTrash()) return null;
		$values = $this->values($page);
		$hash = $this->hash($values);
		$newest = $this->rows($page, 1)[0] ?? null;
		if($newest && $newest['hash'] === $hash) return null;

		$database = $this->wire()->database;
		$table = self::table;
		$query = $database->prepare("INSERT INTO `$table` (pages_id, created, created_users_id, hash, note, data) VALUES(:page, :created, :user, :hash, :note, :data)");
		$query->bindValue(':page', $page->id, \PDO::PARAM_INT);
		$query->bindValue(':created', date('Y-m-d H:i:s'));
		$query->bindValue(':user', (int) $this->wire()->user->id, \PDO::PARAM_INT);
		$query->bindValue(':hash', $hash);
		$query->bindValue(':note', mb_substr($note, 0, 255));
		$query->bindValue(':data', json_encode($values, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		$query->execute();
		$id = (int) $database->lastInsertId();
		$this->prune($page);

		$row = $this->row($page, $id);
		return $this->info($row, true, $newest ? $this->changes($newest['data'], $row['data']) : null);
	}

	/**
	 * What restoring a revision would change: the page's content now next to the revision's
	 *
	 * The revision's side is what restore() would write (files and images stay, what no longer
	 * exists is left out with a warning), so this is a dry run of the restore. Changes nothing.
	 *
	 * @return array { revision, fields, warnings }: `revision` as all(); `fields` the fields
	 *   that differ (WebsiteRevisionsCompare::fields()), empty when restoring changes nothing;
	 *   `warnings` what can't come back
	 * @throws Wire404Exception Unknown revision
	 * @throws WirePermissionException The user may not edit the page
	 *
	 */
	public function compare(Page $page, int $id): array {
		if(!$this->canEdit($page)) throw new WirePermissionException('You may not edit this page');
		$row = $this->row($page, $id);
		$warnings = [];
		$revision = $this->pageValues($this->prepare($page->template, $page, $row['data'], $page, $warnings), $page, $warnings);
		$now = $this->values($page);
		$newest = $this->rows($page, 1)[0] ?? null;
		return [
			'revision' => $this->info($row, $newest && (int) $newest['id'] === $id && $newest['hash'] === $this->hash($now), null),
			'fields' => $this->comparer($page)->fields($page->template, $now, $revision),
			'warnings' => array_values(array_unique($warnings)),
		];
	}

	/**
	 * Restore a page to one of its revisions
	 *
	 * Writes the revision's values with JsonApi as the current user (who must be allowed to
	 * edit the page). Files and images stay as they are. What can't come back is left out
	 * and reported in `warnings`: fields and options that no longer exist, referenced pages
	 * that are gone, fields the user may not edit. Blocks deleted since come back as new
	 * blocks (without images); blocks added since are removed.
	 *
	 * The page's content as it was is a revision before the restore (if it wasn't yet), and
	 * the restored content is the newest revision after it, so a restore can be undone.
	 *
	 * @return array { revision, current, warnings }: `current` the newest revision now (as
	 *   all()), null when the restore changed nothing
	 * @throws Wire404Exception Unknown revision
	 * @throws WirePermissionException The user may not edit the page
	 * @throws JsonApiException 422 when JsonApi refuses the values (errors by field path)
	 *
	 */
	public function restore(Page $page, int $id): array {
		if(!$this->canEdit($page)) throw new WirePermissionException('You may not edit this page');
		$row = $this->row($page, $id);

		// The content as it is now, if no revision has it yet
		$this->capture($page);

		$warnings = [];
		$values = $this->prepare($page->template, $page, $row['data'], $page, $warnings);
		$values = $this->pageValues($values, $page, $warnings);
		$current = null;
		if(count($values)) {
			/** @var JsonApi $jsonApi */
			$jsonApi = $this->wire()->modules->get('JsonApi');
			$saved = $jsonApi->updatePage($page, ['fields' => $values]);
			$current = $this->capture($saved, sprintf($this->_('Restored from %s'), date('j M Y H:i', strtotime($row['created']))));
			$this->wire()->log->save('website-revisions', "Restored page $page->id ($page->path) to revision $id");
		}
		return ['revision' => $id, 'current' => $current, 'warnings' => array_values(array_unique($warnings))];
	}

	/**
	 * Delete one revision of a page (superusers)
	 *
	 * Any revision, the current one too: the page's content doesn't change, and the next save
	 * or restore takes a revision of it again.
	 *
	 * @throws Wire404Exception Unknown revision
	 * @throws WirePermissionException Not a superuser who may edit the page
	 *
	 */
	public function delete(Page $page, int $id): void {
		if(!$this->canDelete($page)) throw new WirePermissionException('Only superusers may delete revisions');
		$this->row($page, $id);
		$table = self::table;
		$query = $this->wire()->database->prepare("DELETE FROM `$table` WHERE id=:id AND pages_id=:page");
		$query->bindValue(':id', $id, \PDO::PARAM_INT);
		$query->bindValue(':page', $page->id, \PDO::PARAM_INT);
		$query->execute();
		$this->wire()->log->save('website-revisions', "Deleted revision $id of page $page->id ($page->path)");
	}

	/**
	 * Delete every revision of a page (hooks/delete-with-page.php)
	 *
	 * @return int Revisions deleted
	 */
	public function deleteFor(int $pageId): int {
		$table = self::table;
		$query = $this->wire()->database->prepare("DELETE FROM `$table` WHERE pages_id=:page");
		$query->bindValue(':page', $pageId, \PDO::PARAM_INT);
		$query->execute();
		return $query->rowCount();
	}

	/* ---------------------------------------------------------------------------------- */
	/* Capture after saves                                                                 */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A page was saved (hooks/capture-on-save.php): capture the page it belongs to when the
	 * request ends
	 *
	 * Repeater items (blocks) and FieldsetPage values (SEO) count as their page. Once per
	 * page per request, however many saves (the page, each block, the SEO group).
	 */
	public function saved(Page $page): void {
		$root = $page instanceof RepeaterPage ? $page->getForPageRoot() : $page;
		if(!$root || !$this->isRevisioned($root)) return;
		$this->queue[$root->id] = true;
		if($this->shutdownRegistered) return;
		$this->shutdownRegistered = true;
		register_shutdown_function([$this, 'flush']);
	}

	/**
	 * Capture the pages saved in this request (runs when the request ends)
	 */
	public function flush(): void {
		$pages = $this->wire()->pages;
		foreach(array_keys($this->queue) as $id) {
			unset($this->queue[$id]);
			try {
				$pages->uncache($id);
				$page = $pages->get("id=$id, include=all");
				if($page->id) $this->capture($page);
			} catch(\Throwable $e) {
				$this->wire()->log->error("WebsiteRevisions: page $id: " . $e->getMessage());
			}
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Internals                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The page's values as a revision holds them
	 */
	protected function values(Page $page): array {
		/** @var JsonApi $jsonApi */
		$jsonApi = $this->wire()->modules->get('JsonApi');
		return $jsonApi->exportValues($page, self::without);
	}

	protected function hash(array $values): string {
		return sha1(json_encode($values, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	}

	/**
	 * Rows of a page's revisions, newest first, `data` decoded
	 *
	 * @return array[]
	 */
	protected function rows(Page $page, int $limit = 0): array {
		$table = self::table;
		$sql = "SELECT * FROM `$table` WHERE pages_id=:page ORDER BY id DESC" . ($limit > 0 ? " LIMIT $limit" : '');
		$query = $this->wire()->database->prepare($sql);
		$query->bindValue(':page', $page->id, \PDO::PARAM_INT);
		$query->execute();
		$rows = $query->fetchAll(\PDO::FETCH_ASSOC);
		$query->closeCursor();
		foreach($rows as $k => $row) $rows[$k]['data'] = $this->upgrade(json_decode((string) $row['data'], true) ?: []);
		return $rows;
	}

	/**
	 * One revision's row
	 *
	 * @throws Wire404Exception
	 */
	protected function row(Page $page, int $id): array {
		$table = self::table;
		$query = $this->wire()->database->prepare("SELECT * FROM `$table` WHERE id=:id AND pages_id=:page");
		$query->bindValue(':id', $id, \PDO::PARAM_INT);
		$query->bindValue(':page', $page->id, \PDO::PARAM_INT);
		$query->execute();
		$row = $query->fetch(\PDO::FETCH_ASSOC);
		$query->closeCursor();
		if(!$row) throw new Wire404Exception('Unknown revision');
		$row['data'] = $this->upgrade(json_decode((string) $row['data'], true) ?: []);
		return $row;
	}

	/**
	 * A revision for the API (without its values)
	 */
	protected function info(array $row, bool $current, ?array $changes): array {
		$user = $this->wire()->users->get((int) $row['created_users_id']);
		return [
			'id' => (int) $row['id'],
			'page' => (int) $row['pages_id'],
			'created' => date('c', strtotime((string) $row['created'])),
			'createdBy' => $user && $user->id ? $user->name : null,
			'note' => (string) $row['note'],
			'current' => $current,
			'changes' => $changes,
		];
	}

	/**
	 * Names of the fields whose values differ between two revisions' values
	 *
	 * @return string[]
	 */
	protected function changes(array $before, array $after): array {
		$names = [];
		foreach(array_unique(array_merge(array_keys($after), array_keys($before))) as $name) {
			if(json_encode($before[$name] ?? null) !== json_encode($after[$name] ?? null)) $names[] = (string) $name;
		}
		return $names;
	}

	/**
	 * Delete a page's revisions beyond the newest `keep`
	 */
	protected function prune(Page $page): void {
		$keep = max(1, (int) $this->keep);
		$table = self::table;
		$database = $this->wire()->database;
		$query = $database->prepare("SELECT id FROM `$table` WHERE pages_id=:page ORDER BY id DESC LIMIT 1000 OFFSET $keep");
		$query->bindValue(':page', $page->id, \PDO::PARAM_INT);
		$query->execute();
		$ids = array_map('intval', $query->fetchAll(\PDO::FETCH_COLUMN));
		$query->closeCursor();
		if(count($ids)) $database->exec("DELETE FROM `$table` WHERE id IN(" . implode(',', $ids) . ')');
	}

	/**
	 * A revision's values made fit to write to the page as it is now
	 *
	 * Leaves out fields the template no longer has, files and images, fields the user may not
	 * edit, referenced pages and options that no longer exist. Repeater items (blocks) that no
	 * longer exist lose their ID, so they come back as new items.
	 *
	 * @param Template $template The template of the values (a repeater's for its items)
	 * @param Page|null $current The page or item the values go to, null for a new item
	 * @param array $values Field name => value
	 * @param Page $root The page being restored (access)
	 * @param string[] $warnings
	 * @param string $path Field path of $values ("blocks.2.") for warnings
	 *
	 */
	protected function prepare(Template $template, ?Page $current, array $values, Page $root, array &$warnings, string $path = ''): array {
		/** @var JsonApi $jsonApi */
		$jsonApi = $this->wire()->modules->get('JsonApi');
		$pages = $this->wire()->pages;
		$developer = Websites::instance()->isDeveloper(); // others can't restore a schema
		$out = [];

		foreach($values as $name => $value) {
			$name = (string) $name;
			$label = $path . $name;
			$field = $template->fieldgroup->getField($name, true);
			if(!$field) {
				$warnings[] = sprintf($this->_('The field “%s” no longer exists: it is not restored'), $label);
				continue;
			}
			$kind = $jsonApi->fieldKind($field);
			if(in_array($kind, self::without, true)) continue;
			$editable = $developer || ($path === '' ? $root->editable($field->name) : (!$field->useRoles || $field->editable($root)));
			if(!$editable) {
				$warnings[] = sprintf($this->_('You may not edit “%s”: it is not restored'), $label);
				continue;
			}

			switch($kind) {
				case 'repeater':
					if(!is_array($value)) break;
					$items = $current ? $current->getUnformatted($name) : null;
					$itemTemplate = $field->type->getRepeaterTemplate($field);
					$rows = [];
					foreach(array_values($value) as $i => $row) {
						if(!is_array($row)) continue;
						$item = isset($row['id']) && $items instanceof PageArray ? $items->get('id=' . (int) $row['id']) : null;
						if(!$item || !$item->id) {
							$item = null;
							unset($row['id']);
						}
						$row['fields'] = $this->prepare($itemTemplate, $item, (array) ($row['fields'] ?? []), $root, $warnings, "$label.$i.");
						$rows[] = $row;
					}
					$value = $rows;
					break;

				case 'fieldsetPage':
					if(!is_array($value)) break;
					$item = $current ? $current->getUnformatted($name) : null;
					$value = ['fields' => $this->prepare($field->type->getRepeaterTemplate($field), $item instanceof Page && $item->id ? $item : null, (array) ($value['fields'] ?? []), $root, $warnings, "$label.")];
					break;

				case 'page':
					$list = is_array($value) && array_is_list($value);
					$kept = [];
					foreach($list ? $value : ($value === null ? [] : [$value]) as $ref) {
						$refId = (int) (is_array($ref) ? ($ref['id'] ?? 0) : $ref);
						$p = $refId > 0 ? $pages->get("id=$refId, include=all") : null;
						if($p && $p->id && !$p->isTrash() && $p->viewable(false)) {
							$kept[] = $refId;
						} else {
							$warnings[] = sprintf($this->_('A page selected in “%s” no longer exists: it is left out'), $label);
						}
					}
					$value = $list ? $kept : ($kept[0] ?? null);
					break;

				case 'options':
					$list = is_array($value) && array_is_list($value);
					$ids = [];
					foreach($field->type->getOptions($field) as $option) $ids[(int) $option->id] = true;
					$kept = [];
					foreach($list ? $value : ($value === null ? [] : [$value]) as $option) {
						$optionId = (int) (is_array($option) ? ($option['id'] ?? 0) : $option);
						if(isset($ids[$optionId])) {
							$kept[] = $optionId;
						} else {
							$warnings[] = sprintf($this->_('An option selected in “%s” no longer exists: it is left out'), $label);
						}
					}
					$value = $list ? $kept : ($kept[0] ?? null);
					break;
			}
			$out[$name] = $value;
		}
		return $out;
	}

	/**
	 * A page's values from a revision made fit to save now: a blocks page's blocks
	 * (blocksPageValues()), a custom page's values (schemaPageValues())
	 */
	protected function pageValues(array $fields, Page $page, array &$warnings): array {
		if(PageBlocks::isBlocksPage($page)) return $this->blocksPageValues($fields, $page, $warnings);
		if($page->template->hasField('json_schema')) return $this->schemaPageValues($fields, $page, $warnings);
		return $fields;
	}

	/**
	 * A revision's values in today's layout: blocks of the `blocks` repeater (revisions taken
	 * before 2026-12, BlocksRepeaterMigration) become the page's json_data blocks
	 *
	 * @param array $values A revision's values
	 * @return array
	 *
	 */
	protected function upgrade(array $values): array {
		if(!is_array($values['blocks'] ?? null) || array_key_exists('json_data', $values)) return $values;
		$pages = $this->wire()->pages;
		$blocks = [];
		foreach($values['blocks'] as $item) {
			if(!is_array($item)) continue;
			$fields = (array) ($item['fields'] ?? []);
			$ref = $fields['block'] ?? 0;
			$type = $pages->get('id=' . (int) (is_array($ref) ? ($ref['id'] ?? 0) : $ref) . ', include=all');
			$data = is_string($fields['json_data'] ?? null) ? json_decode($fields['json_data'], true) : null;
			if(!$type->id || !is_array($data) || !count($data)) continue;
			$shownIn = [];
			foreach((array) ($fields['languages'] ?? []) as $language) {
				$language = $pages->get('id=' . (int) (is_array($language) ? ($language['id'] ?? 0) : $language) . ', include=all');
				if($language->id) $shownIn[] = $language->name;
			}
			$blocks[] = ['id' => (int) ($item['id'] ?? 0), 'type' => $type->name, 'published' => ($item['published'] ?? true) !== false, 'languages' => $shownIn, 'data' => $data];
		}
		unset($values['blocks']);
		$values['json_data'] = PageBlocks::encode($blocks);
		return $values;
	}

	/** The comparison of a page's content now and its revisions */
	protected function comparer(Page $page): WebsiteRevisionsCompare {
		$compare = $this->wire(new WebsiteRevisionsCompare());
		$compare->page = $page;
		return $compare;
	}

	/**
	 * A blocks page's blocks from a revision (json_data, PageBlocks) made fit to save now
	 *
	 * Block values name the page's images and files: a block that is still on the page keeps
	 * its current ones, one deleted since comes back without them (BlockSchema::revisionValues()).
	 * Pages that no longer exist are left out; blocks whose type no longer exists too (a warning
	 * each).
	 *
	 * @param array $fields The page's prepared fields
	 * @param Page $page The page now
	 *
	 */
	protected function blocksPageValues(array $fields, Page $page, array &$warnings): array {
		if(!array_key_exists('json_data', $fields) || !is_string($fields['json_data'])) return $fields;
		$website = Websites::instance()->websiteOf($page);
		$types = $website ? PageBlocks::types($website) : [];
		$current = [];
		foreach(PageBlocks::of($page) as $block) $current[(int) ($block['id'] ?? 0)] = is_array($block['data'] ?? null) ? $block['data'] : [];
		$schema = $this->wire(new BlockSchema());
		$out = [];
		foreach(PageBlocks::decode($fields['json_data']) as $i => $block) {
			$type = $types[(string) ($block['type'] ?? '')] ?? null;
			$typeSchema = $type ? BlockSchema::schemaOf($type) : null;
			if($typeSchema === null) {
				$warnings[] = sprintf($this->_('Block %d’s type “%s” no longer exists: it is not restored'), $i + 1, (string) ($block['type'] ?? ''));
				continue;
			}
			$id = (int) ($block['id'] ?? 0);
			$values = is_array($block['data'] ?? null) ? $block['data'] : [];
			$block['data'] = $schema->revisionValues($typeSchema, $values, $current[$id] ?? [], $page, $warnings, "json_data.blocks.$i.data");
			$out[] = $block;
		}
		$fields['json_data'] = PageBlocks::encode($out);
		return $fields;
	}

	/**
	 * A custom page's fields from a revision: its values (json_data) made fit to save now, as a
	 * block's (blockValues()), through the schema being restored (developers) or its current one
	 *
	 * @param array $fields The page's prepared fields
	 * @param Page $page The page now
	 *
	 */
	protected function schemaPageValues(array $fields, Page $page, array &$warnings): array {
		if(!is_string($fields['json_data'] ?? null) || trim($fields['json_data']) === '') return $fields;
		$json = is_string($fields['json_schema'] ?? null) ? $fields['json_schema'] : (string) $page->getUnformatted('json_schema');
		try {
			$schema = BlockSchema::parseSchema($json);
		} catch(WebsiteRuleException) {
			return $fields;
		}
		$values = json_decode($fields['json_data'], true);
		if(!is_array($values)) return $fields;
		$current = json_decode((string) $page->getUnformatted('json_data'), true);
		$values = $this->wire(new BlockSchema())->revisionValues($schema, $values, is_array($current) ? $current : [], $page, $warnings, 'json_data');
		$fields['json_data'] = $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '';
		return $fields;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Install and settings                                                               */
	/* ---------------------------------------------------------------------------------- */

	public function ___install(): void {
		$table = self::table;
		$this->wire()->database->exec("CREATE TABLE IF NOT EXISTS `$table` (
			id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
			pages_id INT UNSIGNED NOT NULL,
			created DATETIME NOT NULL,
			created_users_id INT UNSIGNED NOT NULL DEFAULT 0,
			hash CHAR(40) NOT NULL,
			note VARCHAR(255) NOT NULL DEFAULT '',
			data MEDIUMTEXT NOT NULL,
			INDEX pages_id (pages_id, id)
		) ENGINE={$this->wire()->config->dbEngine} DEFAULT CHARSET={$this->wire()->config->dbCharset}");
	}

	public function ___uninstall(): void {
		$table = self::table;
		$this->wire()->database->exec("DROP TABLE IF EXISTS `$table`");
	}

	public function getModuleConfigInputfields(InputfieldWrapper $inputfields): void {
		/** @var InputfieldInteger $f */
		$f = $this->wire()->modules->get('InputfieldInteger');
		$f->attr('name', 'keep');
		$f->label = $this->_('Revisions kept per page');
		$f->description = $this->_('The newest revisions of each page and document stay; older ones are deleted when a new one is taken.');
		$f->attr('min', 1);
		$f->attr('max', 100);
		$f->attr('value', (int) $this->keep ?: self::defaultKeep);
		$inputfields->add($f);
	}
}
