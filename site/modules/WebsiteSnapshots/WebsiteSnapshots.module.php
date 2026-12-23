<?php namespace ProcessWire;

/**
 * WebsiteSnapshots
 *
 * Manual snapshots of one website of the headless multisite CMS, and restoring a website to
 * one of them, without touching the other websites. Taken and restored only on request:
 * nothing runs on a schedule.
 *
 *   WebsiteSnapshots.module.php          all(), snapshot(), create(), restore(), delete(), file()
 *   ProcessWebsiteSnapshots.module.php   Setup → Website snapshots in the ProcessWire admin
 *   api/                                 /api/website-snapshots/… (the CMS app's Snapshots screen)
 *   abilities/                           website-snapshots/list, create, restore (MCP tools)
 *
 * Superusers only, everywhere.
 *
 * A snapshot is a ZIP in site/assets/backups/snapshots/{website id}/ (not reachable from
 * the web) holding the database rows of the website's pages (a blocks page's blocks are its
 * json_data), their FieldsetPage values (SEO) and repeater items, and their files:
 *
 *   snapshot.json        what it holds (see manifest in create())
 *   tables/{table}.json  rows of pages, pages_sortfields, every field table (and pages_meta,
 *                        website_revisions)
 *   files/{id}/…         each page's files folder, image variations included
 *
 * Restoring replaces the website's rows with the snapshot's in one transaction: pages keep
 * their IDs, so page references, block values and users' websites stay valid; pages made
 * after the snapshot are removed; pages deleted since come back. Containers the snapshot
 * didn't have (data-tables, globals, documents: added later) are created again, empty. Fields, templates and
 * modules are not part of a snapshot: they are the install's schema (the migrations).
 * A snapshot of the website as it is is taken before every restore, so a restore can be
 * undone.
 *
 * Sections of website modules that opt out (websiteModule() 'snapshots' => false: the Inbox,
 * personal data) are never in a snapshot, and a restore leaves them exactly as they are.
 *
 * Snapshots stay on the server: they undo mistakes on one website. They don't replace
 * database and file backups of the whole install.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class WebsiteSnapshots extends WireData implements Module {

	/** Format of snapshot.json; a snapshot of another format can't be restored */
	const format = 1;

	/** Snapshot IDs: 20261211-143005-a1b2c3 (also the ZIP's name) */
	const idPattern = '/^\d{8}-\d{6}-[a-f0-9]{6}$/';

	/** Rows per INSERT when restoring, IDs per IN() list */
	const chunkSize = 500;

	public static function getModuleInfo(): array {
		return [
			'title' => 'Website snapshots',
			'version' => 100,
			'summary' => 'Snapshots of one website of the CMS, taken and restored on request',
			'author' => 'Ivan Milincic',
			'icon' => 'history',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'Validation'],
			'installs' => ['ProcessWebsiteSnapshots'],
		];
	}

	/**
	 * May the user take, restore and delete snapshots? Superusers
	 *
	 * Restoring replaces a whole website, block types included (superusers only).
	 */
	public function canManage(?User $user = null): bool {
		$user ??= $this->wire()->user;
		return $user->isSuperuser();
	}

	/**
	 * A website by name
	 *
	 * @throws Wire404Exception
	 */
	public function website(string $name): WebsitePage {
		$website = $this->wire()->pages->get('parent=1, template=website, include=all, name=' . $this->wire()->sanitizer->pageName($name));
		if(!$website instanceof WebsitePage || !$website->id) throw new Wire404Exception('Unknown website');
		return $website;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Snapshots                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Snapshots of a website, newest first
	 *
	 * @param WebsitePage $website
	 * @return array[] Each as snapshot()
	 *
	 */
	public function all(WebsitePage $website): array {
		$out = [];
		foreach(glob($this->dir($website) . '*.zip') ?: [] as $file) {
			$id = basename($file, '.zip');
			if(!preg_match(self::idPattern, $id)) continue;
			$manifest = $this->readManifest($file);
			if($manifest) $out[] = $this->info($manifest, $file);
		}
		usort($out, fn($a, $b) => strcmp($b['id'], $a['id']));
		return $out;
	}

	/**
	 * One snapshot of a website
	 *
	 * @param WebsitePage $website
	 * @param string $id
	 * @return array { id, website, created, createdBy, note, pages, files, size }
	 * @throws Wire404Exception
	 *
	 */
	public function snapshot(WebsitePage $website, string $id): array {
		$file = $this->file($website, $id);
		$manifest = $this->readManifest($file);
		if(!$manifest) throw new Wire404Exception('Unknown snapshot');
		return $this->info($manifest, $file);
	}

	/**
	 * The ZIP file of a snapshot
	 *
	 * @throws Wire404Exception
	 */
	public function file(WebsitePage $website, string $id): string {
		$file = preg_match(self::idPattern, $id) ? $this->dir($website) . "$id.zip" : '';
		if($file === '' || !is_file($file)) throw new Wire404Exception('Unknown snapshot');
		return $file;
	}

	/**
	 * Take a snapshot of a website
	 *
	 * @param WebsitePage $website
	 * @param string $note What it is for, shown in the list
	 * @return array The snapshot, as snapshot()
	 * @throws WebsiteRuleException 409 while another snapshot or restore of the website runs
	 *
	 */
	public function create(WebsitePage $website, string $note = ''): array {
		$lock = $this->lock($website);
		try {
			return $this->createSnapshot($website, $note);
		} finally {
			$this->unlock($lock);
		}
	}

	/**
	 * Restore a website to a snapshot
	 *
	 * Takes a snapshot of the website as it is first (`before` in the report), unless a dry
	 * run. Nothing is changed when there are errors or on a dry run.
	 *
	 * @param WebsitePage $website
	 * @param string $id Snapshot ID
	 * @param bool $dryRun Only report what would change
	 * @return array { snapshot, dryRun, restored, removed, recreated, files, before, warnings, errors }:
	 *   `restored` pages (with repeater items) the website will have, `removed` pages made
	 *   since the snapshot, `recreated` pages deleted since, `files` files written
	 * @throws Wire404Exception Unknown snapshot
	 * @throws WebsiteRuleException 409 while another snapshot or restore of the website runs
	 *
	 */
	public function restore(WebsitePage $website, string $id, bool $dryRun = true): array {
		$file = $this->file($website, $id);
		$lock = $this->lock($website);
		try {
			return $this->restoreSnapshot($website, $id, $file, $dryRun);
		} finally {
			$this->unlock($lock);
		}
	}

	/**
	 * Delete a snapshot
	 *
	 * @throws Wire404Exception
	 */
	public function delete(WebsitePage $website, string $id): void {
		$file = $this->file($website, $id);
		$this->wire()->files->unlink($file, true);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Taking a snapshot                                                                  */
	/* ---------------------------------------------------------------------------------- */

	protected function createSnapshot(WebsitePage $website, string $note): array {
		$config = $this->wire()->config;
		$files = $this->wire()->files;
		$ids = $this->pageIds([$website->id], $this->leftOut($website));
		$id = date('Ymd-His') . '-' . bin2hex(random_bytes(3));
		$dir = $this->path($website);
		$target = $dir . "$id.zip";
		$tmp = $dir . ".$id.zip.tmp";

		$zip = new \ZipArchive();
		if($zip->open($tmp, \ZipArchive::CREATE | \ZipArchive::EXCL) !== true) {
			throw new WireException("Unable to create $tmp");
		}
		try {
			$tables = [];
			$templateIds = [];
			foreach($this->tables() as $table => $key) {
				$rows = $this->selectRows($table, $key, $ids);
				$tables[$table] = ['key' => $key, 'columns' => $this->columns($table), 'rows' => count($rows)];
				if($table === 'pages') foreach($rows as $row) $templateIds[(int) $row['templates_id']] = true;
				$zip->addFromString("tables/$table.json", json_encode($rows, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
			}
			$templates = [];
			foreach(array_keys($templateIds) as $templateId) {
				$template = $this->wire()->templates->get($templateId);
				$templates[$templateId] = $template ? $template->name : '';
			}
			// Files folders: page id => folder relative to site/assets/files/
			$dirs = [];
			$numFiles = 0;
			$filesRoot = $config->paths->files;
			foreach($ids as $pageId) {
				$path = $this->filesDir($pageId);
				if($path === null) continue;
				$added = 0;
				$iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS));
				foreach($iterator as $item) {
					/** @var \SplFileInfo $item */
					if(!$item->isFile()) continue;
					$relative = substr($item->getPathname(), strlen($path));
					$zip->addFile($item->getPathname(), "files/$pageId/$relative");
					$added++;
				}
				if($added) {
					$dirs[$pageId] = substr($path, strlen($filesRoot));
					$numFiles += $added;
				}
			}
			$manifest = [
				'format' => self::format,
				'id' => $id,
				'website' => ['id' => $website->id, 'name' => $website->name, 'title' => (string) $website->getUnformatted('title')],
				'created' => date('c'),
				'createdBy' => $this->wire()->user->name,
				'note' => $note,
				'processwire' => $config->version,
				'pages' => count($ids),
				'files' => $numFiles,
				'templates' => $templates,
				'tables' => $tables,
				'dirs' => (object) $dirs,
			];
			$zip->addFromString('snapshot.json', json_encode($manifest, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
			if(!$zip->close()) throw new WireException("Unable to write $tmp");
		} catch(\Throwable $e) {
			@$zip->close();
			if(is_file($tmp)) $files->unlink($tmp, true);
			throw $e;
		}
		$files->rename($tmp, $target);
		$files->chmod($target);
		return $this->info($manifest, $target);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Restoring                                                                          */
	/* ---------------------------------------------------------------------------------- */

	protected function restoreSnapshot(WebsitePage $website, string $id, string $file, bool $dryRun): array {
		$pages = $this->wire()->pages;
		$database = $this->wire()->database;
		$report = [
			'snapshot' => $id, 'dryRun' => $dryRun, 'restored' => 0, 'removed' => 0, 'recreated' => 0,
			'files' => 0, 'before' => null, 'warnings' => [], 'errors' => [],
		];

		$zip = new \ZipArchive();
		if($zip->open($file, \ZipArchive::RDONLY) !== true) throw new WireException("Unable to open snapshot $id");
		try {
			$manifest = json_decode((string) $zip->getFromName('snapshot.json'), true);
			if(!is_array($manifest) || ($manifest['format'] ?? null) !== self::format) {
				$report['errors'][] = 'Not a snapshot this version can restore';
				return $report;
			}
			if((int) ($manifest['website']['id'] ?? 0) !== $website->id) {
				$report['errors'][] = 'The snapshot is of another website';
				return $report;
			}

			// The snapshot's rows, by table (only tables that still exist, with their columns)
			$current = $this->tables();
			$restore = [];
			foreach($manifest['tables'] as $table => $info) {
				$rows = json_decode((string) $zip->getFromName("tables/$table.json"), true);
				if(!is_array($rows)) {
					$report['errors'][] = "The snapshot's $table table can't be read";
					continue;
				}
				if(!isset($current[$table])) {
					if(count($rows)) $report['warnings'][] = "Field table $table no longer exists: its values aren't restored";
					continue;
				}
				$columns = array_values(array_intersect($info['columns'], $this->columns($table)));
				$lost = array_diff($info['columns'], $columns);
				if(count($lost) && count($rows)) $report['warnings'][] = "Columns no longer in $table aren't restored: " . implode(', ', $lost);
				$restore[$table] = ['key' => $current[$table], 'columns' => $columns, 'rows' => $rows];
			}
			foreach($manifest['templates'] as $templateId => $name) {
				if($name === 'repeater_blocks' && !$this->wire()->templates->get('repeater_blocks')) {
					// Blocks moved from the repeater to their page's json_data (2026-12): its rows can't come back
					$report['errors'][] = 'The snapshot is from before blocks moved into their pages (2026-12): it can\'t be restored. Restore a database backup from that time instead.';
					continue;
				}
				if(!$this->wire()->templates->get((int) $templateId)) {
					$report['errors'][] = "Template '$name' (id $templateId) no longer exists: add it again before restoring";
				}
			}
			if(!isset($restore['pages'])) $report['errors'][] = 'The snapshot has no pages';
			if(count($report['errors'])) return $report;

			// Sections that are never restored, in a snapshot from before they were left out
			$this->removeLeftOut($website, $restore, $manifest);

			// Pages the snapshot has, pages the website has now (and those of the snapshot's
			// pages that are elsewhere now, i.e. in the trash, with what is under them)
			$snapshotIds = array_map(fn($row) => (int) $row['id'], $restore['pages']['rows']);
			$existing = $this->existingIds($snapshotIds);
			$currentIds = $this->pageIds([$website->id], $this->leftOut($website));
			$elsewhere = array_diff($existing, $currentIds);
			$replace = array_values(array_unique(array_merge($currentIds, count($elsewhere) ? $this->pageIds($elsewhere) : [], $snapshotIds)));
			$report['restored'] = count($snapshotIds);
			$report['removed'] = count(array_diff($replace, $snapshotIds));
			$report['recreated'] = count(array_diff($snapshotIds, $existing));
			$report['files'] = (int) ($manifest['files'] ?? 0);
			if($dryRun) return $report;

			// A snapshot of the website as it is, so the restore can be undone
			$from = date('Y-m-d H:i', strtotime((string) $manifest['created']));
			$name = (string) ($manifest['note'] ?? '') !== '' ? "“{$manifest['note']}” ($from)" : "the snapshot of $from";
			$report['before'] = $this->createSnapshot($website, mb_substr("Before restoring $name", 0, 255))['id'];

			$database->beginTransaction();
			try {
				foreach($current as $table => $key) $this->deleteRows($table, $key, $replace);
				$this->deleteRows('pages_access', 'pages_id', $replace);
				$this->deleteRows('pages_parents', 'pages_id', $replace);
				$this->deleteRows('pages_parents', 'parents_id', $replace);
				foreach($restore as $table => $data) $this->insertRows($table, $data['columns'], $data['rows']);
				$database->commit();
			} catch(\Throwable $e) {
				$database->rollBack();
				throw $e;
			}
			try {
				$this->restoreFiles($zip, $manifest, $replace, $report);
				$pages->uncacheAll();
				$this->rebuildIndexes($restore['pages']['rows']);
				// A snapshot from before definitions moved to json_schema (2026-12-16): block types'
				// schemas and data tables' columns are moved, as the migration did
				Websites::instance()->moveSchemas($snapshotIds);
				// A snapshot from before a container existed (data-tables, globals: 2026-12) has removed it:
				// it comes back empty, as on a new website
				$restored = $pages->get($website->id);
				if($restored instanceof WebsitePage && ($added = $restored->ensureContainers())) {
					$report['warnings'][] = "$added container(s) the snapshot didn't have were added again, empty";
				}
			} finally {
				// The website's rows are the snapshot's now, whatever happens next
				$pages->uncacheAll();
				WebsiteApi::clearCache($website);
				$this->wire()->log->save('website-snapshots', "Restored $website->name to $id (before: $report[before])");
			}
		} finally {
			$zip->close();
		}
		return $report;
	}

	/**
	 * Replace the files folders of the pages with the snapshot's
	 */
	protected function restoreFiles(\ZipArchive $zip, array $manifest, array $replace, array &$report): void {
		$files = $this->wire()->files;
		$filesRoot = $this->wire()->config->paths->files;
		foreach($replace as $pageId) {
			foreach($this->filesDirCandidates($pageId) as $dir) {
				if(is_dir($dir)) $files->rmdir($dir, true);
			}
		}
		$dirs = (array) ($manifest['dirs'] ?? []);
		$written = 0;
		for($i = 0; $i < $zip->numFiles; $i++) {
			$name = (string) $zip->getNameIndex($i);
			if(!preg_match('#^files/(\d+)/(.+)$#', $name, $m)) continue;
			[$pageId, $relative] = [(int) $m[1], $m[2]];
			$dir = $filesRoot . ($dirs[$pageId] ?? '');
			// Only a page's own files folder, and nothing outside it
			if(!isset($dirs[$pageId]) || !in_array($dir, $this->filesDirCandidates($pageId), true)
				|| in_array('..', explode('/', $relative), true) || str_starts_with($relative, '/')) {
				$report['warnings'][] = "Skipped file $name";
				continue;
			}
			$target = $dir . $relative;
			$files->mkdir(dirname($target) . '/', true);
			$in = $zip->getStream($name);
			$out = fopen($target, 'wb');
			if(!$in || !$out) {
				$report['warnings'][] = "Unable to restore file $name";
				continue;
			}
			stream_copy_to_stream($in, $out);
			fclose($in);
			fclose($out);
			$files->chmod($target);
			$written++;
		}
		$report['files'] = $written;
	}

	/**
	 * Rebuild the tables ProcessWire derives from the page tree: pages_parents, pages_access
	 *
	 * @param array[] $rows The restored rows of the pages table
	 */
	protected function rebuildIndexes(array $rows): void {
		$pages = $this->wire()->pages;
		$ids = [];
		foreach($rows as $row) $ids[(int) $row['id']] = (int) $row['parent_id'];
		// pages_parents: rebuild() covers a page's whole branch, so only the top pages (the
		// website, each for-page-… repeater parent)
		$parents = $pages->parents();
		foreach($ids as $id => $parentId) {
			if(isset($ids[$parentId])) continue;
			$page = $pages->get($id);
			if($page->id) $parents->rebuild($page);
		}
		$access = $pages->editor()->newPagesAccess();
		foreach(array_chunk(array_keys($ids), self::chunkSize) as $chunk) {
			foreach($pages->getById($chunk) as $page) $access->updatePage($page);
			$pages->uncacheAll();
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Pages, tables and files                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * IDs of pages and everything that belongs to them: descendants (any status), their
	 * repeater items and FieldsetPage values (under admin/repeaters/), and theirs
	 *
	 * @param int[] $rootIds
	 * @param int[] $without Pages to leave out, with everything below them
	 * @return int[]
	 *
	 */
	public function pageIds(array $rootIds, array $without = []): array {
		$ids = [];
		foreach($rootIds as $rootId) $ids[(int) $rootId] = true;
		// By parent_id, not the pages_parents index (has_parent): a stale index mustn't
		// leave pages out
		$without = array_fill_keys(array_map('intval', $without), true);
		$new = array_keys($ids);
		while(count($new)) {
			$found = array_merge($this->childIds($new), $this->repeaterIds($new));
			$new = array_values(array_unique(array_filter($found, fn($id) => !isset($ids[$id]) && !isset($without[$id]))));
			foreach($new as $id) $ids[$id] = true;
		}
		$out = array_keys($ids);
		sort($out);
		return $out;
	}

	/**
	 * Containers of the website that are never in a snapshot (Websites::templatesWithoutSnapshots())
	 *
	 * @return int[]
	 */
	protected function leftOut(WebsitePage $website): array {
		$templates = Websites::instance()->templatesWithoutSnapshots();
		if(!count($templates)) return [];
		return array_map('intval', $this->wire()->pages->findIDs("parent_id=$website->id, template=" . implode('|', $templates) . ', include=all'));
	}

	/**
	 * Take the rows and files of those containers, and all below them, out of a snapshot that has them
	 *
	 * @param WebsitePage $website
	 * @param array $restore Table => { key, columns, rows }
	 * @param array $manifest
	 */
	protected function removeLeftOut(WebsitePage $website, array &$restore, array &$manifest): void {
		$templateIds = [];
		foreach(Websites::instance()->templatesWithoutSnapshots() as $name) {
			if($template = $this->wire()->templates->get($name)) $templateIds[] = (int) $template->id;
		}
		$children = [];
		$new = [];
		foreach($restore['pages']['rows'] as $row) {
			$children[(int) $row['parent_id']][] = (int) $row['id'];
			if((int) $row['parent_id'] === $website->id && in_array((int) $row['templates_id'], $templateIds, true)) $new[] = (int) $row['id'];
		}
		$out = [];
		while(count($new)) {
			$id = array_pop($new);
			$out[$id] = true;
			array_push($new, ...($children[$id] ?? []));
		}
		if(!count($out)) return;
		foreach($restore as $table => $data) {
			$restore[$table]['rows'] = array_values(array_filter($data['rows'], fn($row) => !isset($out[(int) $row[$data['key']]])));
		}
		$manifest['dirs'] = array_diff_key((array) ($manifest['dirs'] ?? []), $out);
	}

	/**
	 * Repeater pages of pages: for-page-{id} pages under a for-field-… page (a repeater's
	 * parent of items, or a FieldsetPage value); pageIds() adds the items under them
	 *
	 * @param int[] $ids
	 * @return int[]
	 *
	 */
	protected function repeaterIds(array $ids): array {
		$database = $this->wire()->database;
		$out = [];
		foreach(array_chunk($ids, self::chunkSize) as $chunk) {
			$names = [];
			foreach($chunk as $i => $id) $names[":n$i"] = FieldtypeRepeater::repeaterPageNamePrefix . (int) $id;
			$query = $database->prepare(
				'SELECT p.id FROM pages AS p JOIN pages AS f ON f.id=p.parent_id ' .
				'WHERE f.name LIKE :field AND p.name IN(' . implode(',', array_keys($names)) . ')'
			);
			$query->bindValue(':field', FieldtypeRepeater::fieldPageNamePrefix . '%');
			foreach($names as $key => $name) $query->bindValue($key, $name);
			$query->execute();
			$parents = array_map('intval', $query->fetchAll(\PDO::FETCH_COLUMN));
			$query->closeCursor();
			array_push($out, ...$parents);
		}
		return array_values(array_unique($out));
	}

	/**
	 * Children of pages (any status)
	 *
	 * @param int[] $ids
	 * @return int[]
	 */
	protected function childIds(array $ids): array {
		$out = [];
		foreach(array_chunk(array_map('intval', $ids), self::chunkSize) as $chunk) {
			$query = $this->wire()->database->query('SELECT id FROM pages WHERE parent_id IN(' . implode(',', $chunk) . ')');
			array_push($out, ...array_map('intval', $query->fetchAll(\PDO::FETCH_COLUMN)));
			$query->closeCursor();
		}
		return $out;
	}

	/**
	 * Which of these page IDs exist
	 *
	 * @param int[] $ids
	 * @return int[]
	 */
	protected function existingIds(array $ids): array {
		$out = [];
		foreach(array_chunk(array_map('intval', $ids), self::chunkSize) as $chunk) {
			$query = $this->wire()->database->query('SELECT id FROM pages WHERE id IN(' . implode(',', $chunk) . ')');
			array_push($out, ...array_map('intval', $query->fetchAll(\PDO::FETCH_COLUMN)));
			$query->closeCursor();
		}
		return $out;
	}

	/**
	 * Tables that hold a page's own data: table => column of the page ID
	 *
	 * pages, pages_sortfields, every field's table, pages_meta and website_revisions (when the
	 * install has them). pages_parents and pages_access are derived from the tree and rebuilt
	 * instead.
	 *
	 * @return array<string, string>
	 *
	 */
	protected function tables(): array {
		$database = $this->wire()->database;
		$tables = ['pages' => 'id', 'pages_sortfields' => 'pages_id'];
		foreach($this->wire()->fields as $field) {
			/** @var Field $field */
			$table = $field->getTable();
			if(!$database->tableExists($table)) continue;
			if(in_array('pages_id', $this->columns($table), true)) $tables[$table] = 'pages_id';
		}
		if($database->tableExists('pages_meta')) $tables['pages_meta'] = 'source_id';
		// Revisions of the website's pages (WebsiteRevisions)
		if($database->tableExists('website_revisions')) $tables['website_revisions'] = 'pages_id';
		return $tables;
	}

	/** @var array<string, string[]> */
	protected array $columnCache = [];

	/**
	 * Column names of a table
	 *
	 * @return string[]
	 */
	protected function columns(string $table): array {
		return $this->columnCache[$table] ??= array_values(array_map('strval', $this->wire()->database->getColumns($table)));
	}

	/**
	 * Rows of a table for these page IDs
	 *
	 * @return array[]
	 */
	protected function selectRows(string $table, string $key, array $ids): array {
		$database = $this->wire()->database;
		$table = $database->escapeTable($table);
		$key = $database->escapeCol($key);
		$rows = [];
		foreach(array_chunk(array_map('intval', $ids), self::chunkSize) as $chunk) {
			$query = $database->query("SELECT * FROM `$table` WHERE `$key` IN(" . implode(',', $chunk) . ')');
			array_push($rows, ...$query->fetchAll(\PDO::FETCH_ASSOC));
			$query->closeCursor();
		}
		return $rows;
	}

	protected function deleteRows(string $table, string $key, array $ids): void {
		$database = $this->wire()->database;
		$table = $database->escapeTable($table);
		$key = $database->escapeCol($key);
		foreach(array_chunk(array_map('intval', $ids), self::chunkSize) as $chunk) {
			$database->exec("DELETE FROM `$table` WHERE `$key` IN(" . implode(',', $chunk) . ')');
		}
	}

	/**
	 * Insert rows, only the given columns
	 */
	protected function insertRows(string $table, array $columns, array $rows): void {
		if(!count($rows) || !count($columns)) return;
		$database = $this->wire()->database;
		$table = $database->escapeTable($table);
		$cols = implode(',', array_map(fn($c) => '`' . $database->escapeCol($c) . '`', $columns));
		$rowSql = '(' . implode(',', array_fill(0, count($columns), '?')) . ')';
		$perQuery = max(1, intdiv(self::chunkSize * 4, count($columns)));
		foreach(array_chunk($rows, $perQuery) as $chunk) {
			$query = $database->prepare("INSERT INTO `$table` ($cols) VALUES " . implode(',', array_fill(0, count($chunk), $rowSql)));
			$n = 1;
			foreach($chunk as $row) {
				foreach($columns as $column) {
					$value = $row[$column] ?? null;
					$query->bindValue($n++, $value, $value === null ? \PDO::PARAM_NULL : \PDO::PARAM_STR);
				}
			}
			$query->execute();
		}
	}

	/**
	 * Where a page's files folder can be: normal, secure, extended, secure extended
	 * (see PagefilesManager::_path())
	 *
	 * @return string[]
	 */
	protected function filesDirCandidates(int $pageId): array {
		$config = $this->wire()->config;
		$root = $config->paths->files;
		$secure = (string) $config->pagefileSecurePathPrefix;
		if($secure === '') $secure = PagefilesManager::defaultSecurePathPrefix;
		return [
			$root . "$pageId/",
			$root . "$secure$pageId/",
			$root . PagefilesManager::_dirExtended($pageId),
			$root . PagefilesManager::_dirExtended($pageId, $secure),
		];
	}

	/**
	 * A page's files folder when it has one
	 */
	protected function filesDir(int $pageId): ?string {
		foreach($this->filesDirCandidates($pageId) as $dir) {
			if(is_dir($dir)) return $dir;
		}
		return null;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Storage                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Folder of the snapshots: site/assets/backups/snapshots/{website id}/ (made when missing,
	 * with an .htaccess that denies web access, besides ProcessWire's own rule for backups/)
	 */
	public function path(?WebsitePage $website = null): string {
		$files = $this->wire()->files;
		$root = $this->wire()->config->paths->assets . 'backups/snapshots/';
		if(!is_dir($root)) $files->mkdir($root, true);
		if(!is_file($root . '.htaccess')) $files->filePutContents($root . '.htaccess', "Require all denied\n");
		if(!$website) return $root;
		$path = $root . $website->id . '/';
		if(!is_dir($path)) $files->mkdir($path, true);
		return $path;
	}

	/**
	 * Folder of a website's snapshots, without making it (see path())
	 */
	protected function dir(WebsitePage $website): string {
		return $this->wire()->config->paths->assets . "backups/snapshots/$website->id/";
	}

	/**
	 * snapshot.json of a ZIP, or null
	 */
	protected function readManifest(string $file): ?array {
		$zip = new \ZipArchive();
		if($zip->open($file, \ZipArchive::RDONLY) !== true) return null;
		$manifest = json_decode((string) $zip->getFromName('snapshot.json'), true);
		$zip->close();
		return is_array($manifest) ? $manifest : null;
	}

	/**
	 * What the API returns for a snapshot
	 */
	protected function info(array $manifest, string $file): array {
		return [
			'id' => (string) $manifest['id'],
			'website' => (string) ($manifest['website']['name'] ?? ''),
			'created' => (string) $manifest['created'],
			'createdBy' => (string) ($manifest['createdBy'] ?? ''),
			'note' => (string) ($manifest['note'] ?? ''),
			'pages' => (int) ($manifest['pages'] ?? 0),
			'files' => (int) ($manifest['files'] ?? 0),
			'size' => (int) filesize($file),
		];
	}

	/**
	 * One snapshot or restore of a website at a time
	 *
	 * @return resource
	 * @throws WebsiteRuleException
	 */
	protected function lock(WebsitePage $website) {
		$handle = fopen($this->path($website) . '.lock', 'c');
		if(!$handle || !flock($handle, LOCK_EX | LOCK_NB)) {
			if($handle) fclose($handle);
			throw new WebsiteRuleException('A snapshot or restore of this website is running: try again when it is done', ['website' => 'Busy']);
		}
		return $handle;
	}

	protected function unlock($handle): void {
		flock($handle, LOCK_UN);
		fclose($handle);
	}

	public function ___install(): void {
		$this->path();
	}
}
