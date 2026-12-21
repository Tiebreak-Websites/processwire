<?php namespace ProcessWire;

/**
 * One-off (2026-12): a page's blocks move from the `blocks` repeater (items of the
 * `repeater_blocks` template: block, json_data, images, files, languages) to its own json_data,
 * images and files (PageBlocks). Run by Multisite's migrations/afterData.php while the `blocks`
 * field exists; changes nothing once it is gone.
 *
 * 1. Refuses (changes nothing) when a template other than blocks-page has the `blocks` field:
 *    such a template needs its own decision first.
 * 2. Backs up the database (site/assets/backups/database/before-blocks-json-….sql) and every
 *    block's files folder (site/assets/backups/blocks-repeater-files/{item id}/).
 * 3. Each blocks page (any status, the trash too): its items in order become blocks
 *    { id (the item's id), type (its block type's name), published (not unpublished or hidden),
 *    languages (names; all = none), data (its json_data) }. Each item's files are copied to the
 *    page's `images` / `files` with their descriptions and tags (a basename taken by another
 *    block's file gets a new one, and the block's values follow), and file URLs in its values
 *    are pointed at the page's files. Items without a block type or without content and files
 *    (placeholders the public API left out) are dropped.
 * 4. When every page is converted: the `blocks` field (its repeater template and items) and
 *    the `block` field are deleted.
 *
 * Saves without hooks: the values are already normalized, and the structure rules would
 * delete files of pages not yet converted.
 *
 */
class BlocksRepeaterMigration extends Wire {

	/** @var string[] What happened, for the migration's log */
	public array $log = [];

	/** Repeater items read from pages (converted or dropped), to check against all of them */
	protected int $seen = 0;

	/**
	 * Run the migration
	 *
	 * @return bool Whether it ran (false: nothing to do, or refused)
	 *
	 */
	public function run(): bool {
		$fields = $this->wire()->fields;
		$field = $fields->get('blocks');
		if(!$field || !$field->type instanceof FieldtypeRepeater) return false;
		foreach($field->getTemplates() as $template) {
			if($template->name !== PageBlocks::template) {
				$this->log[] = "Refused: template $template->name has the blocks field (only " . PageBlocks::template . ' is converted). Nothing changed.';
				return false;
			}
		}
		$template = $this->wire()->templates->get(PageBlocks::template);
		foreach(['json_data', 'images', 'files'] as $name) {
			if(!$template || !$template->hasField($name)) {
				$this->log[] = "Refused: " . PageBlocks::template . " has no $name field yet. Nothing changed.";
				return false;
			}
		}

		$this->backup($field);
		$pages = $this->wire()->pages;
		$converted = 0;
		foreach($pages->findIDs('template=' . PageBlocks::template . ', include=all, check_access=0') as $id) {
			$page = $pages->get((int) $id);
			if(!$page->id) continue;
			$this->convert($page, $field);
			$converted++;
		}
		$this->log[] = "Converted the blocks of $converted page(s)";

		// Every item must have been read (a page's items not found would be lost): else the
		// repeater stays, and the next migration converts again
		$total = 0;
		foreach($pages->findIDs('template=repeater_blocks, include=all, check_access=0') as $itemId) {
			$item = $pages->get((int) $itemId);
			$forPage = $item->id ? $pages->get('id=' . (int) str_replace('for-page-', '', $item->parent->name) . ', include=all') : null;
			if($forPage && $forPage->id && $forPage->template->name === PageBlocks::template) $total++;
		}
		if($total !== $this->seen) {
			$this->log[] = "Stopped: $this->seen of $total blocks read. The blocks repeater stays; nothing is deleted.";
			return false;
		}

		// The repeater, its template and items, and the field only its items used
		$rm = $this->wire()->modules->get('RockMigrations');
		$rm->deleteField('blocks', true);
		if($fields->get('block') && !count($fields->get('block')->getTemplates())) $rm->deleteField('block', true);
		$repeaterTemplate = $this->wire()->templates->get('repeater_blocks');
		if($repeaterTemplate) $rm->deleteTemplate('repeater_blocks', true);
		$this->log[] = 'Deleted the blocks repeater';
		$pages->uncacheAll();
		return true;
	}

	/**
	 * A database backup and a copy of every block's files folder
	 */
	protected function backup(Field $field): void {
		$name = 'before-blocks-json-' . date('Ymd-His') . '.sql';
		$file = $this->wire()->database->backups()->backup(['filename' => $name, 'description' => 'Before blocks moved from the repeater to json_data']);
		$this->log[] = $file ? "Database backup: $file" : 'Database backup failed: ' . implode(' ', $this->wire()->database->backups()->errors());
		if(!$file) throw new WireException('Database backup failed: nothing changed');

		$dir = $this->wire()->config->paths->assets . 'backups/blocks-repeater-files-' . date('Ymd-His') . '/';
		$copied = 0;
		foreach($this->wire()->pages->findIDs("template=repeater_blocks, include=all, check_access=0") as $itemId) {
			$item = $this->wire()->pages->get((int) $itemId);
			if(!$item->id || !PagefilesManager::hasFiles($item)) continue;
			$source = PagefilesManager::_path($item);
			$target = $dir . (int) $itemId . '/';
			if(!$this->wire()->files->mkdir($target, true) || !$this->wire()->files->copy($source, $target)) {
				throw new WireException("Backup of the files of block $itemId failed: nothing changed");
			}
			$copied++;
		}
		if($copied) $this->log[] = "Files of $copied block(s) copied to $dir";
	}

	/**
	 * One page: its repeater items become its blocks
	 */
	protected function convert(Page $page, Field $field): void {
		$page->of(false);
		$website = Websites::instance()->websiteOf($page);
		$all = $website ? $website->languageNames() : [];
		$blocks = [];
		$count = 0;
		// Files from an earlier, stopped run are copied again
		foreach(['images', 'files'] as $fieldName) {
			$list = $page->getUnformatted($fieldName);
			if(!$list instanceof Pagefiles || !$list->count()) continue;
			$list->deleteAll();
			$this->wire()->pages->save($page, $fieldName, ['noHooks' => true, 'quiet' => true]);
		}
		foreach($this->allItems($page, $field) as $item) {
			/** @var RepeaterPage $item */
			$this->seen++;
			$item->of(false);
			$type = $item->getUnformatted('block');
			$values = json_decode((string) $item->getUnformatted('json_data'), true);
			if(!is_array($values) || array_is_list($values)) $values = [];
			$images = $item->getUnformatted('images');
			$files = $item->getUnformatted('files');
			$hasFiles = ($images instanceof Pagefiles && $images->count()) || ($files instanceof Pagefiles && $files->count());
			if(!$type instanceof Page || !$type->id) {
				$this->log[] = "Page $page->id ($page->path): block $item->id has no block type, dropped";
				continue;
			}
			if(!count($values) && !$hasFiles) continue; // a placeholder without content

			// Files to the page; values follow renamed basenames, URLs point at the page's folder
			$renames = [];
			foreach(['images' => $images, 'files' => $files] as $fieldName => $list) {
				if(!$list instanceof Pagefiles) continue;
				foreach($list as $file) {
					$new = $this->copyFile($file, $page, $fieldName);
					if($new && $new !== $file->basename) $renames[$file->basename] = $new;
				}
			}
			$values = $this->rewrite($values, $renames, $item->filesManager()->url(), $page->filesManager()->url());

			$shownIn = [];
			$languages = $item->getUnformatted('languages');
			if($languages instanceof PageArray) foreach($languages as $language) $shownIn[] = $language->name;
			if(count($all) && !array_diff($all, $shownIn)) $shownIn = [];
			$blocks[] = [
				'id' => $item->id,
				'type' => $type->name,
				'published' => !$item->isUnpublished() && !$item->isHidden(),
				'languages' => $shownIn,
				'data' => $values,
			];
			$count++;
		}
		$page->set('json_data', PageBlocks::encode($blocks));
		$this->wire()->pages->save($page, ['noHooks' => true, 'quiet' => true]);
		if($count) $this->log[] = "Page $page->id ($page->path): $count block(s)";
	}

	/**
	 * A page's repeater items in order, any status (the field's value leaves out some states)
	 */
	protected function allItems(Page $page, Field $field): PageArray {
		$pages = $this->wire()->pages;
		// The repeater's for-field-… page (the field's parent_id)
		$forField = $pages->get('id=' . (int) $field->get('parent_id') . ', include=all');
		$parent = $forField->id ? $forField->child("name=for-page-$page->id, include=all") : null;
		if(!$parent || !$parent->id) return $pages->newPageArray();
		return $parent->children('template=repeater_blocks, include=all, check_access=0, sort=sort');
	}

	/**
	 * Copy a block's file to the page's field, with its descriptions, tags and file data
	 *
	 * @return string|null Its basename on the page
	 */
	protected function copyFile(Pagefile $file, Page $page, string $fieldName): ?string {
		$target = $page->getUnformatted($fieldName);
		if(!$target instanceof Pagefiles || !is_file($file->filename)) {
			$this->log[] = "Page $page->id: file $file->basename missing, skipped";
			return null;
		}
		$target->add($file->filename);
		$new = $target->last();
		if(!$new instanceof Pagefile) return null;
		// Every language at once (a JSON string with LanguageSupport, else the text)
		$new->description(true, $file->description(true));
		if($file->tags) $new->tags = $file->tags;
		$data = $file->filedata();
		if(is_array($data) && count($data)) $new->filedata($data);
		$page->trackChange($fieldName);
		return $new->basename;
	}

	/**
	 * Values with renamed basenames replaced (whole values: a file value) and the block's file
	 * URLs (rich text) pointed at the page's files
	 */
	protected function rewrite(mixed $value, array $renames, string $fromUrl, string $toUrl): mixed {
		if(is_array($value)) {
			foreach($value as $key => $v) $value[$key] = $this->rewrite($v, $renames, $fromUrl, $toUrl);
			return $value;
		}
		if(!is_string($value)) return $value;
		if(isset($renames[$value])) return $renames[$value];
		if(!str_contains($value, $fromUrl)) return $value;
		foreach($renames as $old => $new) $value = str_replace($fromUrl . $old, $toUrl . $new, $value);
		return str_replace($fromUrl, $toUrl, $value);
	}
}
