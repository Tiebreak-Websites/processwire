<?php namespace ProcessWire;

/**
 * WebsiteImporter: creates or completes a website from public website API documents, the
 * reverse of WebsiteApi (the Astro starter's local content, `npm run sync-up`). Used by the
 * WebsiteImport module (WebsiteImport::import(), POST /api/website-import/import/)
 *
 * Input, per language (API language names, the website's default first): the documents of
 * the public API: `common`, `blocks` (block types), `pages` (each as pages/{id}/), `menus`
 * (each as menus/{name}/, with `title`), `collections` (each as collections/{name}/, all
 * items), `dataTables` (each as data-tables/{name}/), `sheetAndCosts` (each as
 * sheet-and-costs/{name}/), `globals` (each as globals/{name}/, with
 * its `schema`), `documents` (each as documents/{name}/). Documents of one thing in several
 * languages are matched by their source ID (pages, blocks, menu items) or name (block types,
 * collections, items, menus, data tables, sheet and costs tables, globals, documents; a data table's rows by position); the website's default language creates, the
 * others add their translations.
 *
 * - A custom page (template custom-page) is imported as a global: its schema from the
 *   default language's document (synced with ?schema=1), its values from every language's
 *   `data`, after all pages, so references between pages resolve.
 * - Creates or updates; never deletes or trashes: CMS content without a document stays. A
 *   page's published blocks are replaced by the imported ones; unpublished or hidden blocks
 *   stay.
 * - Pages, collection items, collections, menus and the website are written through JsonApi,
 *   so the same validation and structure rules apply as in the CMS app.
 * - Text equal to the default language's, in a field that inherits blank values, is stored
 *   blank (the API had filled it in). A page missing from a language is inactive in it.
 * - Page references are matched by website path (collections and data tables by name: a data
 *   table reference is the embedded table, or `{ "name": "prices" }`).
 * - Images and files: a local `url` (/images/cms/1181/hero.jpg) is a file uploaded with
 *   the content (`files`: url => { name, data (base64) }), checked against the target field
 *   (extensions, size, a real image); a full URL is downloaded. Page fields that hold files,
 *   repeaters or field groups are skipped (a warning each).
 * - A missing collection item template is created from existing fields (never new fields).
 * - One database transaction: all or nothing. A dry run rolls back, checks uploaded files
 *   but adds none, downloads nothing and replaces no blocks.
 *
 * Developers only (WebsiteImport::canImport(): superusers with the developer role): it creates
 * websites and templates.
 *
 * ~~~~~
 * $importer = $wire->wire(new WebsiteImporter('acme', ['default', 'es'], $content, $files, true));
 * $report = $importer->run(); // { website, dryRun, applied, created, updated, warnings, errors }
 * ~~~~~
 *
 */
class WebsiteImporter extends Wire {

	/** Page field kinds (JsonApi::fieldKind) imported as they are */
	const copyKinds = ['email', 'url', 'integer', 'float', 'decimal', 'checkbox', 'toggle', 'datetime', 'options', 'selector'];

	const textKinds = ['text', 'textarea', 'richtext'];

	protected string $name;

	/** @var string[] Language names, the website's default first */
	protected array $languages;

	/** @var array<string, array> Documents per language */
	protected array $content;

	protected bool $dryRun;

	/** @var array<string, array> Uploaded files: local url => { name, data (base64) } */
	protected array $files;

	/** Where uploaded files are written before they are added (removed at the end) */
	protected ?WireTempDir $tempDir = null;

	protected JsonApi $jsonApi;

	protected ?WebsitePage $website = null;

	/** @var array<string, int> Website path (default language) => page ID */
	protected array $pageIds = [];

	/** @var array<string, int> Collection name => ID */
	protected array $collectionIds = [];

	/** @var array<string, int> Data table name => ID */
	protected array $dataTableIds = [];

	/** @var array<string, Page> Block type name => block type */
	protected array $blockTypes = [];

	protected array $created = [];
	protected array $updated = [];
	protected array $warnings = [];
	protected array $errors = [];

	/**
	 * @param string $name Website name (its API path)
	 * @param string[] $languages Language names, the website's default first
	 * @param array $content Language name => { common, blocks, pages, menus, collections, dataTables, sheetAndCosts, globals, documents }
	 * @param array $files Uploaded files: local url => { name, data (base64) }
	 * @param bool $dryRun Check everything, then roll back
	 */
	public function __construct(string $name, array $languages, array $content, array $files = [], bool $dryRun = true) {
		parent::__construct();
		$this->name = $name;
		$this->languages = array_values($languages);
		$this->content = $content;
		$this->files = $files;
		$this->dryRun = $dryRun;
	}

	/**
	 * Run the import
	 *
	 * @return array { website, dryRun, applied, created, updated, warnings, errors }
	 *
	 */
	public function run(): array {
		$this->jsonApi = $this->wire()->modules->get('JsonApi');
		$this->checkInput();
		if($this->errors) return $this->result(false);

		$database = $this->wire()->database;
		$database->beginTransaction();
		try {
			foreach(['importWebsite', 'importBlockTypes', 'importDataTables', 'importSheetAndCosts', 'importCollections', 'importPages', 'importBlocks', 'importCustomPages', 'importDocuments', 'importGlobals', 'importMenus'] as $step) {
				$this->$step();
				if($this->errors) break;
			}
		} catch(\Throwable $e) {
			if($database->inTransaction()) $database->rollBack();
			throw $e;
		}
		$apply = !$this->dryRun && !$this->errors;
		if($apply) {
			$database->commit();
		} else if($database->inTransaction()) {
			$database->rollBack();
		}
		return $this->result($apply);
	}

	protected function result(bool $applied): array {
		return [
			'website' => $this->name,
			'dryRun' => $this->dryRun,
			'applied' => $applied,
			'created' => $this->created,
			'updated' => $this->updated,
			'warnings' => $this->warnings,
			'errors' => (object) $this->errors,
		];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Input                                                                              */
	/* ---------------------------------------------------------------------------------- */

	protected function checkInput(): void {
		$sanitizer = $this->wire()->sanitizer;
		if($this->name === '' || $sanitizer->pageName($this->name) !== $this->name) $this->errors['website'] = 'Not a valid website name';
		if(!count($this->languages)) $this->errors['languages'] = 'At least one language';
		$languages = $this->wire()->languages;
		foreach($this->languages as $i => $name) {
			$language = $languages ? $languages->get((string) $name) : null;
			if(!$language instanceof Language || !$language->id) $this->errors["languages.$i"] = "Unknown language \"$name\"";
		}
		foreach($this->languages as $name) {
			if(!is_array($this->content[$name] ?? null)) $this->errors["content.$name"] = 'Missing';
		}
	}

	/** A list of documents of one language: pages, menus, collections, blocks, dataTables, sheetAndCosts, globals, documents */
	protected function docs(string $language, string $key): array {
		$docs = $this->content[$language][$key] ?? [];
		return is_array($docs) && array_is_list($docs) ? $docs : [];
	}

	/** Documents of every language, keyed by a key of theirs: [ language => [ key => doc ] ] */
	protected function byKey(string $key, callable $keyOf): array {
		$out = [];
		foreach($this->languages as $language) {
			foreach($this->docs($language, $key) as $doc) {
				if(is_array($doc) && ($k = $keyOf($doc)) !== null) $out[$language][(string) $k] = $doc;
			}
		}
		return $out;
	}

	protected function defaultLanguage(): string {
		return $this->languages[0];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Website, block types, collections                                                  */
	/* ---------------------------------------------------------------------------------- */

	protected function importWebsite(): void {
		$pages = $this->wire()->pages;
		$root = $pages->get(1);
		$existing = $root->child("name=$this->name, include=all");
		if($existing->id && !$existing instanceof WebsitePage) {
			$this->errors['website'] = "\"$this->name\" is a page that isn't a website";
			return;
		}
		$info = $this->content[$this->defaultLanguage()]['common']['website'] ?? [];
		$titles = [];
		foreach($this->languages as $language) $titles[$language] = $this->content[$language]['common']['website']['title'] ?? null;

		// Languages and page templates: the existing ones, plus what the content needs
		$languageIds = [];
		if($existing->id) foreach($existing->getUnformatted('languages') as $language) $languageIds[] = $language->id;
		foreach($this->languages as $name) $languageIds[] = $this->wire()->languages->get($name)->id;
		$templates = $existing->id ? Websites::splitNames((string) $existing->getUnformatted('templates')) : [];
		foreach($this->docs($this->defaultLanguage(), 'pages') as $doc) {
			if(!empty($doc['template'])) $templates[] = (string) $doc['template'];
		}

		$fields = [
			'languages' => array_values(array_unique($languageIds)),
			'templates' => implode(' ', array_unique($templates)),
		];
		if(!empty($info['url'])) $fields['link_url'] = (string) $info['url'];
		// Settings: website fields added in the admin
		$template = $this->wire()->templates->get('website');
		foreach((array) ($info['settings'] ?? []) as $key => $value) {
			if($template->fieldgroup->hasField((string) $key)) $fields[$key] = $value;
			else if($value !== '' && $value !== null) $this->warnings[] = "website.settings.$key: no such field on websites, skipped";
		}

		$data = ['title' => $this->mergeText($titles, $this->inherits($template, 'title')), 'fields' => $fields];
		$website = $this->upsert($root, 'website', $this->name, $data, "website $this->name");
		if(!$website) return;
		$website = $pages->get($website->id);
		if(!$website instanceof WebsitePage) {
			$this->errors['website'] = 'Not a website page';
			return;
		}
		$website->ensureContainers();
		$this->website = $website;
		// The website and its containers are active in its languages (containers are made by a
		// hook, inactive in other languages)
		if($this->languageStatusSupported()) {
			foreach(array_merge([$website], array_map(fn($name) => $website->container($name), array_keys(WebsitePage::containers))) as $page) {
				$page->of(false);
				$this->activate($page);
				if(!$this->save($page, "website $this->name")) return;
			}
		}
	}

	protected function importBlockTypes(): void {
		$container = $this->website->container('blocks');
		$byName = $this->byKey('blocks', fn($doc) => $doc['name'] ?? null);
		$template = $this->wire()->templates->get('block');
		foreach($byName[$this->defaultLanguage()] ?? [] as $name => $doc) {
			$where = "block type $name";
			if(!is_array($doc['schema'] ?? null)) {
				$this->errors[$where] = 'No schema: the content was synced without ?schema=1 (npm run sync asks for it)';
				continue;
			}
			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $byName[$language][$name]['title'] ?? null;
			$page = $container->child("name=$name, include=all");
			$new = !$page->id;
			if($new) $page = $this->wire()->pages->newPage(['template' => $template, 'parent' => $container, 'name' => $name]);
			$page->of(false);
			$this->setText($page, 'title', $this->mergeText($titles, $this->inherits($template, 'title')));
			$page->set('json_schema', json_encode($doc['schema'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
			if($this->languageStatusSupported()) $this->activate($page);
			if(!$this->save($page, $where)) return;
			$this->blockTypes[$name] = $page;
			$new ? $this->created[] = $where : $this->updated[] = $where;
		}
		// Block types of the website not in the content (used by its pages' blocks too)
		foreach($container->children('template=block, include=all') as $page) {
			if(!isset($this->blockTypes[$page->name])) $this->blockTypes[$page->name] = $page;
		}
	}

	protected function importCollections(): void {
		$container = $this->website->container('collections');
		$byName = $this->byKey('collections', fn($doc) => $doc['collection']['name'] ?? null);
		$collectionTemplate = $this->wire()->templates->get('collection');
		foreach($byName[$this->defaultLanguage()] ?? [] as $name => $doc) {
			$where = "collection $name";
			$itemTemplateName = (string) ($doc['collection']['itemTemplate'] ?? '');
			$items = is_array($doc['items'] ?? null) ? $doc['items'] : [];
			$itemTemplate = $itemTemplateName !== '' ? $this->itemTemplate($itemTemplateName, $items, $where) : null;
			if($this->errors) return;

			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $byName[$language][$name]['collection']['title'] ?? null;
			$data = ['title' => $this->mergeText($titles, $this->inherits($collectionTemplate, 'title'))];
			if($itemTemplate) $data['fields'] = ['templates' => $itemTemplate->name];
			$collection = $this->upsert($container, 'collection', $name, $data, $where);
			if(!$collection) return;
			$this->collectionIds[$name] = $collection->id;
			if(!$itemTemplate) continue;

			// Items, matched by name across languages
			$itemsByName = [];
			foreach($this->languages as $language) {
				foreach((array) ($byName[$language][$name]['items'] ?? []) as $item) {
					if(is_array($item) && !empty($item['name'])) $itemsByName[$language][$item['name']] = $item;
				}
			}
			foreach($items as $item) {
				$itemName = (string) ($item['name'] ?? '');
				if($itemName === '') continue;
				$titles = $fields = [];
				foreach($this->languages as $language) {
					$titles[$language] = $itemsByName[$language][$itemName]['title'] ?? null;
					$fields[$language] = $this->valuesOf($itemsByName[$language][$itemName] ?? []);
				}
				$data = [
					'title' => $this->mergeText($titles, $this->inherits($itemTemplate, 'title')),
					'fields' => $this->fieldValues($itemTemplate, $fields, "$where/$itemName"),
				];
				if($this->languageStatusSupported()) $data['languageStatus'] = $this->languageStatus($itemsByName, $itemName);
				if(!$this->upsert($this->wire()->pages->get($collection->id), $itemTemplate->name, $itemName, $data, "$where/$itemName")) return;
			}
		}
	}

	/**
	 * The item template of a collection; a missing one is created from existing fields. Both
	 * get the item template tag ("collections"), which item templates need.
	 */
	protected function itemTemplate(string $name, array $items, string $where): ?Template {
		$templates = $this->wire()->templates;
		$template = $templates->get($name);
		if($template) {
			if(!$template->hasTag(Websites::itemTemplateTag)) {
				$template->addTag(Websites::itemTemplateTag);
				$template->save();
				$this->created[] = "tag \"" . Websites::itemTemplateTag . "\" on template $name";
			}
			return $template;
		}
		$fields = $this->wire()->fields;
		$names = ['title'];
		foreach($items as $item) foreach(array_keys($this->valuesOf($item)) as $fieldName) $names[] = (string) $fieldName;
		$names = array_values(array_unique($names));
		$missing = array_values(array_filter($names, fn($n) => !$fields->get($n)));
		if(count($missing)) {
			$this->errors["$where.itemTemplate"] = "Template \"$name\" doesn't exist and can't be created: no field " . implode(', ', $missing) . ' (add it in the admin)';
			return null;
		}
		$fieldgroup = $this->wire(new Fieldgroup());
		$fieldgroup->name = $name;
		foreach($names as $fieldName) $fieldgroup->add($fields->get($fieldName));
		$fieldgroup->save();
		$template = $this->wire(new Template());
		$template->name = $name;
		$template->label = ucfirst(str_replace(['_', '-'], ' ', $name));
		$template->fieldgroup = $fieldgroup;
		$template->noChildren = 1;
		$template->tags = Websites::itemTemplateTag;
		$template->save();
		$this->created[] = "template $name (" . implode(', ', $names) . ')';
		return $template;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Pages                                                                              */
	/* ---------------------------------------------------------------------------------- */

	protected function importPages(): void {
		$container = $this->website->container('pages');
		$byId = $this->byKey('pages', fn($doc) => $doc['id'] ?? null);
		// Parents first; otherwise the content's order (tree order)
		$indexed = [];
		foreach(array_values($byId[$this->defaultLanguage()] ?? []) as $i => $doc) $indexed[] = [$i, $doc];
		usort($indexed, fn($a, $b) => ((int) ($a[1]['depth'] ?? 0) <=> (int) ($b[1]['depth'] ?? 0)) ?: $a[0] <=> $b[0]);
		$docs = array_column($indexed, 1);

		$names = $this->languageNamesSupported();
		foreach($docs as $doc) {
			$id = (string) $doc['id'];
			$path = $this->normalizePath((string) ($doc['path'] ?? '/'));
			$where = "page $path";
			$template = $this->wire()->templates->get((string) ($doc['template'] ?? ''));
			if(!$template) {
				$this->errors["$where.template"] = 'No template "' . ($doc['template'] ?? '') . '"';
				return;
			}
			$parentPath = $path === '/' ? null : preg_replace('#[^/]+/$#', '', $path);
			$parent = $parentPath === null || $parentPath === '/' ? $container : $this->wire()->pages->get($this->pageIds[$parentPath] ?? 0);
			if(!$parent->id) {
				$this->errors[$where] = "Its parent $parentPath isn't in the content";
				return;
			}
			$name = $path === '/' ? 'home' : basename($path);

			$titles = $fields = [];
			foreach($this->languages as $language) {
				$titles[$language] = $byId[$language][$id]['title'] ?? null;
				$fields[$language] = $this->valuesOf($byId[$language][$id] ?? []);
			}
			// A custom page: its schema now, its values once every page exists (importCustomPages())
			$custom = $template->name === Websites::customPageTemplate;
			if($custom && !is_array($doc['schema'] ?? null)) {
				$this->errors[$where] = 'No schema: the content was synced without ?schema=1 (npm run sync asks for it)';
				return;
			}
			$data = [
				'title' => $this->mergeText($titles, $this->inherits($template, 'title')),
				'fields' => $custom
					? ['json_schema' => json_encode($doc['schema'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]
					: $this->fieldValues($template, $fields, $where),
			];
			if($this->languageStatusSupported()) $data['languageStatus'] = $this->languageStatus($byId, $id);
			$page = $this->upsert($parent, $template->name, $name, $data, $where);
			if(!$page) return;
			$this->pageIds[$path] = $page->id;

			// Names per language (paths in other languages), SEO
			$page = $this->wire()->pages->get($page->id);
			$page->of(false);
			if($names && $path !== '/') {
				foreach(array_slice($this->languages, 1) as $language) {
					$other = $byId[$language][$id]['path'] ?? null;
					if($other === null) continue;
					$otherName = basename($this->normalizePath((string) $other));
					$languageId = $this->wire()->languages->get($language)->id;
					$page->set("name$languageId", $otherName !== $name ? $otherName : '');
				}
			}
			if($template->hasField('seo')) $this->setSeo($page, $byId, $id, $where);
			if(!$this->save($page, $where)) return;
		}
	}

	/**
	 * SEO title, description and image; a title equal to the page title is left blank (the
	 * API falls back to the page title)
	 */
	protected function setSeo(Page $page, array $byId, string $id, string $where): void {
		$seo = $page->getUnformatted('seo');
		if(!$seo instanceof Page) return;
		$seo->of(false);
		$titles = $descriptions = [];
		foreach($this->languages as $language) {
			$doc = $byId[$language][$id] ?? null;
			if(!$doc) { $titles[$language] = $descriptions[$language] = null; continue; }
			$title = (string) ($doc['seo']['title'] ?? '');
			$titles[$language] = $title === (string) ($doc['title'] ?? '') ? '' : $title;
			$descriptions[$language] = (string) ($doc['seo']['description'] ?? '');
		}
		$seoTemplate = $seo->template;
		$this->setText($seo, 'title', $this->mergeText($titles, $this->inherits($seoTemplate, 'title')));
		$this->setText($seo, 'summary', $this->mergeText($descriptions, $this->inherits($seoTemplate, 'summary')));
		$image = $byId[$this->defaultLanguage()][$id]['seo']['image'] ?? null;
		if(is_array($image) && !empty($image['url']) && $seo->template->hasField('image')) {
			$this->addFile($seo, 'image', $image, "$where.seo.image", true);
		}
	}

	/**
	 * A page's or collection item's own field values in the website API's format: `data`
	 * (`fields` in content synced before the API renamed it)
	 *
	 * @param array $doc
	 * @return array
	 *
	 */
	protected function valuesOf(array $doc): array {
		return (array) ($doc['data'] ?? $doc['fields'] ?? []);
	}

	/**
	 * Page fields in JsonApi's write format: text in every language, page references as IDs
	 *
	 * @param Template $template
	 * @param array $byLanguage language => fields (the public API's `fields`)
	 * @param string $where
	 * @return array
	 */
	protected function fieldValues(Template $template, array $byLanguage, string $where): array {
		$out = [];
		foreach($byLanguage[$this->defaultLanguage()] ?? [] as $name => $value) {
			$name = (string) $name;
			$field = $template->fieldgroup->getField($name, true);
			if(!$field) {
				$this->warnings[] = "$where.$name: no such field on template $template->name, skipped";
				continue;
			}
			$kind = $this->jsonApi->fieldKind($field);
			if(in_array($kind, self::textKinds, true) && $field->type instanceof FieldtypeLanguageInterface) {
				$texts = [];
				foreach($this->languages as $language) {
					$text = $byLanguage[$language][$name] ?? null;
					$texts[$language] = is_scalar($text) ? (string) $text : null;
				}
				$out[$name] = $this->mergeText($texts, $this->inherits($template, $name));
			} else if(in_array($kind, self::textKinds, true) || in_array($kind, self::copyKinds, true)) {
				$out[$name] = $value;
			} else if($kind === 'page') {
				$out[$name] = is_array($value) && array_is_list($value)
					? array_values(array_filter(array_map(fn($ref) => $this->refId($ref, "$where.$name"), $value)))
					: $this->refId($value, "$where.$name");
			} else if($value !== null && $value !== [] && $value !== '') {
				$this->warnings[] = "$where.$name: $kind fields aren't imported, skipped";
			}
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Blocks                                                                             */
	/* ---------------------------------------------------------------------------------- */

	protected function importBlocks(): void {
		$byId = $this->byKey('pages', fn($doc) => $doc['id'] ?? null);
		$languages = $this->wire()->languages;
		foreach($byId[$this->defaultLanguage()] ?? [] as $id => $doc) {
			$path = $this->normalizePath((string) ($doc['path'] ?? '/'));
			$page = $this->wire()->pages->get($this->pageIds[$path] ?? 0);
			if(!$page->id || !$page->template->hasField('blocks') || !is_array($doc['blocks'] ?? null)) continue;
			$where = "page $path";
			$page->of(false);
			$items = $page->getUnformatted('blocks');

			// Published blocks are replaced; unpublished and hidden ones stay (not in the content).
			// A dry run removes nothing: removed blocks' files would be gone after the rollback
			if(!$this->dryRun) {
				foreach($items->getArray() as $old) {
					if(!$old->isUnpublished() && !$old->isHidden()) $items->remove($old);
				}
				if(!$this->save($page, $where, 'blocks')) return;
			}

			// Each block in every language it shows in (matched by its source ID)
			$blocksByLanguage = [];
			foreach($this->languages as $language) {
				foreach((array) ($byId[$language][$id]['blocks'] ?? []) as $block) {
					if(is_array($block) && isset($block['id'])) $blocksByLanguage[$language][(string) $block['id']] = $block;
				}
			}
			foreach(array_values($doc['blocks']) as $i => $block) {
				$blockWhere = "$where.blocks.$i";
				$type = $this->blockTypes[(string) ($block['type'] ?? '')] ?? null;
				$schema = $type ? BlockSchema::schemaOf($type) : null;
				if(!$schema) {
					$this->errors[$blockWhere] = 'No block type "' . ($block['type'] ?? '') . '"';
					return;
				}
				$dataByLanguage = [];
				$shownIn = [];
				foreach($this->languages as $language) {
					$other = $blocksByLanguage[$language][(string) $block['id']] ?? null;
					$dataByLanguage[$language] = is_array($other['data'] ?? null) ? $other['data'] : null;
					if($other) $shownIn[] = $language;
				}

				$item = $items->getNewItem();
				$item->of(false);
				$item->set('block', $type);
				$item->set('json_data', '');
				if(!$this->save($item, $blockWhere)) return;
				$values = $this->blockValues($schema['fields'], $dataByLanguage, $item, $blockWhere);
				$item->set('json_data', $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '');
				// "Show in": only when the block isn't in every language
				if(count($shownIn) < count($this->languages) && $item->template->hasField('languages')) {
					$shown = $this->wire()->pages->newPageArray();
					foreach($shownIn as $language) $shown->add($languages->get($language));
					$item->set('languages', $shown);
				}
				if(!$this->save($item, $blockWhere)) return;
			}
			if(!$this->save($page, $where, 'blocks')) return;
			$this->updated[] = "$where: " . count($doc['blocks']) . ' blocks';
		}
	}

	/**
	 * Block values in their stored form (BlockSchema) from the API's values of each language;
	 * also a global's values ($item is then the global)
	 *
	 * @param array $defs Field definitions
	 * @param array $byLanguage language => values (null: not in that language)
	 */
	protected function blockValues(array $defs, array $byLanguage, Page $item, string $where): array {
		$out = [];
		foreach($defs as $def) {
			if($def['kind'] === 'tab') continue;
			$name = $def['name'];
			$values = [];
			foreach($byLanguage as $language => $data) $values[$language] = is_array($data) ? ($data[$name] ?? null) : null;
			$value = $this->blockValue($def, $values, $item, "$where.$name");
			if($value !== null && $value !== [] && $value !== '') $out[$name] = $value;
		}
		return $out;
	}

	protected function blockValue(array $def, array $values, Page $item, string $where): mixed {
		$default = $values[$this->defaultLanguage()] ?? null;
		switch($def['kind']) {
			case 'text':
			case 'textarea':
			case 'richtext':
				if(empty($def['multilanguage'])) return is_scalar($default) ? (string) $default : null;
				$texts = array_map(fn($v) => is_scalar($v) ? (string) $v : null, $values);
				$merged = array_filter($this->mergeText($texts, $this->inherits($item->template, 'json_data')), 'strlen');
				return $merged ?: null;

			case 'page':
				if(is_array($default) && array_is_list($default)) {
					return array_values(array_filter(array_map(fn($ref) => $this->refId($ref, $where), $default)));
				}
				return $this->refId($default, $where);

			case 'datatable':
				return $this->dataTableId($default, $where);

			case 'image':
			case 'file':
				if($default === null || $default === []) return null;
				$list = is_array($default) && array_is_list($default) ? $default : [$default];
				$basenames = [];
				foreach($list as $file) {
					$basename = is_array($file) ? $this->addFile($item, $def['kind'] === 'image' ? 'images' : 'files', $file, $where) : null;
					if($basename !== null) $basenames[] = $basename;
				}
				return (int) ($def['maxFiles'] ?? 0) === 1 ? ($basenames[0] ?? null) : $basenames;

			case 'group':
				$group = BlockSchema::groupDef((string) ($def['field'] ?? ''));
				if(!$group) return null;
				$objects = array_map(fn($v) => is_array($v) ? $v : null, $values);
				return $this->blockValues($group['fields'], $objects, $item, $where) ?: null;

			case 'repeater':
				if(!is_array($default)) return null;
				$rows = [];
				foreach(array_values($default) as $i => $row) {
					$rowByLanguage = [];
					foreach($values as $language => $list) $rowByLanguage[$language] = is_array($list) && is_array($list[$i] ?? null) ? $list[$i] : null;
					$rows[] = $this->blockValues($def['fields'] ?? [], $rowByLanguage, $item, "$where.$i");
				}
				return $rows;
		}
		return $default;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Documents                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Documents from `documents` documents ({ name, title, summary, body, pdf, seo }): text from
	 * every language, SEO as a page's, the default language's PDF in `pdf` and another
	 * language's in its language alternate field (`pdf_es`) when it isn't the default's (each
	 * replaced when its name or size differs; a document without one keeps the CMS's). A
	 * document missing from a language is inactive in it.
	 */
	protected function importDocuments(): void {
		$byName = $this->byKey('documents', fn($doc) => isset($doc['name']) ? $this->wire()->sanitizer->pageName((string) $doc['name']) ?: null : null);
		if(!count($byName[$this->defaultLanguage()] ?? [])) return;
		$container = $this->website->container('documents');
		if(!$container->id) {
			$this->warnings[] = 'documents: the website has no documents page (run the migrations), skipped';
			return;
		}
		if($container->isUnpublished()) $this->warnings[] = 'documents: imported, but they are turned off for this website (its documents page is unpublished)';
		$template = $this->wire()->templates->get('document');
		foreach($byName[$this->defaultLanguage()] as $name => $doc) {
			$name = (string) $name;
			$where = "document $name";
			$fields = [];
			foreach(['summary', 'body'] as $fieldName) {
				$texts = [];
				foreach($this->languages as $language) {
					$text = $byName[$language][$name][$fieldName] ?? null;
					$texts[$language] = is_scalar($text) ? (string) $text : null;
				}
				$fields[$fieldName] = $this->mergeText($texts, $this->inherits($template, $fieldName));
			}
			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $byName[$language][$name]['title'] ?? null;
			if(($titles[$this->defaultLanguage()] ?? '') === '') $titles[$this->defaultLanguage()] = ucfirst($name);
			$data = ['title' => $this->mergeText($titles, $this->inherits($template, 'title')), 'fields' => $fields];
			if($this->languageStatusSupported()) $data['languageStatus'] = $this->languageStatus($byName, $name);
			$page = $this->upsert($container, 'document', $name, $data, $where);
			if(!$page) return;

			$page = $this->wire()->pages->get($page->id);
			$page->of(false);
			$this->setSeo($page, $byName, $name, $where);
			if(!$this->save($page, $where)) return;
			// The default language's PDF in pdf; another language's in its language alternate field
			// (pdf_es), unless it's the default's (the API's fallback for a language without one)
			$defaultPdf = is_array($doc['pdf'] ?? null) ? $doc['pdf'] : null;
			foreach($this->languages as $language) {
				$isDefault = $language === $this->defaultLanguage();
				$pdf = $isDefault ? $defaultPdf : ($byName[$language][$name]['pdf'] ?? null);
				if(!is_array($pdf) || empty($pdf['url'])) continue;
				if(!$isDefault && $defaultPdf && ($defaultPdf['url'] ?? null) === $pdf['url']) continue;
				$fieldName = $isDefault || $this->wire()->languages->get($language)->isDefault() ? 'pdf' : 'pdf_' . str_replace(['-', '.'], '_', $language);
				if(!$page->template->hasField($fieldName)) {
					$this->warnings[] = "$where: no field $fieldName for the $language PDF (run the migrations), skipped";
					continue;
				}
				$current = $page->getUnformatted($fieldName);
				$current = $current instanceof Pagefiles ? $current->first() : null;
				$same = $current && $current->basename === basename((string) ($pdf['basename'] ?? $pdf['url'])) && (int) $current->filesize === (int) ($pdf['filesize'] ?? -1);
				if(!$same) $this->addFile($page, $fieldName, $pdf, "$where.$fieldName", true);
			}
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Globals                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Globals from `globals` documents ({ name, title, schema, data }): the schema from the
	 * default language's document, the values from every language's `data`, as a block's
	 * (page references by path, files uploaded to the global). After pages and data tables, so
	 * references to them resolve. A global missing from a language is inactive in it.
	 */
	protected function importGlobals(): void {
		$byName = $this->byKey('globals', fn($doc) => isset($doc['name']) ? $this->wire()->sanitizer->pageName((string) $doc['name']) ?: null : null);
		if(!count($byName[$this->defaultLanguage()] ?? [])) return;
		$container = $this->website->container('globals');
		if(!$container->id) {
			$this->warnings[] = 'globals: the website has no globals page (run the migrations), skipped';
			return;
		}
		$template = $this->wire()->templates->get('global');
		foreach($byName[$this->defaultLanguage()] as $name => $doc) {
			$where = "global $name";
			if(!is_array($doc['schema'] ?? null)) {
				$this->errors[$where] = 'No schema: the content was synced without ?schema=1 (npm run sync asks for it)';
				continue;
			}
			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $byName[$language][$name]['title'] ?? null;
			if(($titles[$this->defaultLanguage()] ?? '') === '') $titles[$this->defaultLanguage()] = ucfirst($name);
			$page = $container->child("name=$name, include=all");
			if($page->id && $page->template->name !== 'global') {
				$this->warnings[] = "$where: exists with template {$page->template->name}, kept";
				continue;
			}
			$new = !$page->id;
			if($new) $page = $this->wire()->pages->newPage(['template' => $template, 'parent' => $container, 'name' => $name]);
			$page->of(false);
			$this->setText($page, 'title', $this->mergeText($titles, $this->inherits($template, 'title')));
			$schema = $doc['schema'];
			$page->set('json_schema', json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
			if($this->languageStatusSupported()) {
				foreach($this->languageStatus($byName, $name) as $language => $on) {
					$page->set('status' . $this->wire()->languages->get($language)->id, $on ? 1 : 0);
				}
			}
			// Saved first: files are added to the saved global, and its schema is checked (stored normalized)
			if(!$this->save($page, $where)) return;
			$dataByLanguage = [];
			foreach($this->languages as $language) {
				$data = $byName[$language][$name]['data'] ?? null;
				$dataByLanguage[$language] = is_array($data) ? $data : null;
			}
			if(!$this->importSchemaValues($page, $dataByLanguage, $where)) return;
			$new ? $this->created[] = $where : $this->updated[] = $where;
		}
	}

	/**
	 * Values of custom pages (created by importPages() with their schema) from every
	 * language's `data`, as a global's
	 */
	protected function importCustomPages(): void {
		$byId = $this->byKey('pages', fn($doc) => $doc['id'] ?? null);
		foreach($byId[$this->defaultLanguage()] ?? [] as $id => $doc) {
			if(($doc['template'] ?? '') !== Websites::customPageTemplate) continue;
			$path = $this->normalizePath((string) ($doc['path'] ?? '/'));
			$where = "page $path";
			$page = $this->wire()->pages->get($this->pageIds[$path] ?? 0);
			if(!$page->id) continue;
			$page->of(false);
			$dataByLanguage = [];
			foreach($this->languages as $language) {
				$data = $byId[$language][$id]['data'] ?? null;
				$dataByLanguage[$language] = is_array($data) ? $data : null;
			}
			if(!$this->importSchemaValues($page, $dataByLanguage, $where)) return;
		}
	}

	/**
	 * A saved page's values by its own schema (global, custom page) from every language's
	 * `data`, as a block's (page references by path, files uploaded to the page). The imported
	 * values replace its own, and so do their files (not in a dry run, whose rollback wouldn't
	 * bring removed files back).
	 *
	 * @param Page $page Saved, with its schema
	 * @param array $dataByLanguage language => `data` (null: none in that language)
	 * @param string $where
	 * @return bool Saved
	 *
	 */
	protected function importSchemaValues(Page $page, array $dataByLanguage, string $where): bool {
		$defs = BlockSchema::parseSchema((string) $page->getUnformatted('json_schema'))['fields'];
		if(!$this->dryRun) {
			foreach(['images', 'files'] as $fieldName) {
				$files = $page->getUnformatted($fieldName);
				if(!$files instanceof Pagefiles || !$files->count()) continue;
				$files->removeAll();
				if(!$this->save($page, $where, $fieldName)) return false;
			}
		}
		$values = $this->blockValues($defs, $dataByLanguage, $page, $where);
		$page->set('json_data', $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '');
		return $this->save($page, $where);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Data tables                                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Data tables from `dataTables` documents ({ name, title, columns, rows }): columns from the
	 * default language's document, their labels and the rows' text merged from every language
	 * (rows matched by position). A column keeps its `multilanguage` when the table exists,
	 * else the document's, else true. Stored through JsonApi, so DataTablePage checks it.
	 */
	protected function importDataTables(): void {
		$byName = $this->byKey('dataTables', fn($doc) => isset($doc['name']) ? $this->wire()->sanitizer->pageName((string) $doc['name']) ?: null : null);
		if(!count($byName[$this->defaultLanguage()] ?? [])) return;
		$container = $this->website->container('data-tables');
		if(!$container->id) {
			$this->warnings[] = 'data tables: the website has no data-tables page (run the migrations), skipped';
			return;
		}
		if($container->isUnpublished()) $this->warnings[] = 'data tables: imported, but they are turned off for this website (its data-tables page is unpublished)';
		$template = $this->wire()->templates->get('data_table');
		$inherit = $this->inherits($template, 'json_data');
		foreach($byName[$this->defaultLanguage()] as $name => $doc) {
			$where = "data table $name";
			$existing = $container->child("name=$name, template=data_table, include=all");
			$before = [];
			if($existing instanceof DataTablePage) foreach($existing->tableData()['columns'] as $column) $before[$column['name']] = $column;
			$columnOf = fn(string $language, string $column) => current(array_filter((array) ($byName[$language][$name]['columns'] ?? []), fn($c) => is_array($c) && ($c['name'] ?? null) === $column)) ?: [];

			$columns = [];
			foreach((array) ($doc['columns'] ?? []) as $column) {
				if(!is_array($column) || !isset($column['name'])) continue;
				$columnName = (string) $column['name'];
				$type = (string) ($column['type'] ?? 'text');
				$labels = [];
				foreach($this->languages as $language) {
					$label = $columnOf($language, $columnName)['label'] ?? null;
					$labels[$language] = is_scalar($label) ? (string) $label : (is_array($label) ? (string) ($label[$language] ?? '') : null);
				}
				$def = ['name' => $columnName, 'label' => array_filter($this->mergeText($labels, $inherit), 'strlen'), 'type' => $type];
				if(in_array($type, DataTablePage::textTypes, true)) {
					$def['multilanguage'] = (bool) ($before[$columnName]['multilanguage'] ?? $column['multilanguage'] ?? true);
				}
				$columns[] = $def;
			}

			$rows = [];
			foreach(array_values((array) ($doc['rows'] ?? [])) as $i => $row) {
				if(!is_array($row)) continue;
				$values = [];
				foreach($columns as $column) {
					$value = $row[$column['name']] ?? null;
					if(!empty($column['multilanguage'])) {
						$texts = [];
						foreach($this->languages as $language) {
							$text = $byName[$language][$name]['rows'][$i][$column['name']] ?? null;
							$texts[$language] = is_scalar($text) ? (string) $text : (is_array($text) ? (string) ($text[$language] ?? '') : null);
						}
						$value = array_filter($this->mergeText($texts, $inherit), 'strlen');
					}
					if($value !== null && $value !== '' && $value !== [] && $value !== false) $values[$column['name']] = $value;
				}
				$rows[] = $values ?: new \stdClass();
			}

			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $byName[$language][$name]['title'] ?? null;
			if(($titles[$this->defaultLanguage()] ?? '') === '') $titles[$this->defaultLanguage()] = ucfirst($name);
			// Columns in json_schema, rows in json_data (DataTablePage)
			$fields = [
				'json_schema' => json_encode(['columns' => array_map(fn($c) => array_replace($c, ['label' => $c['label'] ?: new \stdClass()]), $columns)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
				'json_data' => json_encode(['rows' => $rows], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
			];
			$data = ['title' => $this->mergeText($titles, $this->inherits($template, 'title')), 'fields' => $fields];
			if($this->languageStatusSupported()) $data['languageStatus'] = $this->languageStatus($byName, $name);
			$table = $this->upsert($container, 'data_table', $name, $data, $where);
			if(!$table) return;
			$this->dataTableIds[$name] = $table->id;
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Sheet and costs                                                                    */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Sheet and costs tables from `sheetAndCosts` documents ({ name, title, columns, rows }, the
	 * public API's): each language's CSV rebuilt from its columns' labels and its rows
	 * (SheetAndCostsTablePage::fromTable()); a language whose table is the default language's
	 * (the API's fallback) stays blank. New tables are added in the documents' order (the tabs').
	 */
	protected function importSheetAndCosts(): void {
		$byName = $this->byKey('sheetAndCosts', fn($doc) => isset($doc['name']) ? $this->wire()->sanitizer->pageName((string) $doc['name']) ?: null : null);
		if(!count($byName[$this->defaultLanguage()] ?? [])) return;
		$container = $this->website->container('sheet-and-costs');
		if(!$container->id) {
			$this->warnings[] = 'sheet and costs: the website has no sheet-and-costs page (run the migrations), skipped';
			return;
		}
		if($container->isUnpublished()) $this->warnings[] = 'sheet and costs: imported, but they are turned off for this website (its sheet-and-costs page is unpublished)';
		$template = $this->wire()->templates->get('sheet_and_costs_table');
		foreach(array_keys($byName[$this->defaultLanguage()]) as $name) {
			$name = (string) $name;
			$csvs = [];
			$titles = [];
			foreach($this->languages as $language) {
				$doc = $byName[$language][$name] ?? null;
				$csvs[$language] = is_array($doc) ? SheetAndCostsTablePage::fromTable((array) ($doc['columns'] ?? []), (array) ($doc['rows'] ?? [])) : null;
				$titles[$language] = is_array($doc) ? ($doc['title'] ?? null) : null;
			}
			if(($titles[$this->defaultLanguage()] ?? '') === '') $titles[$this->defaultLanguage()] = ucfirst($name);
			$data = [
				'title' => $this->mergeText($titles, $this->inherits($template, 'title')),
				'fields' => ['csv' => $this->mergeText($csvs, $this->inherits($template, 'csv'))],
			];
			if($this->languageStatusSupported()) $data['languageStatus'] = $this->languageStatus($byName, $name);
			if(!$this->upsert($container, 'sheet_and_costs_table', $name, $data, "sheet and costs table $name")) return;
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Menus                                                                              */
	/* ---------------------------------------------------------------------------------- */

	protected function importMenus(): void {
		$container = $this->website->container('menus');
		$byName = $this->byKey('menus', fn($doc) => $doc['name'] ?? null);
		$template = $this->wire()->templates->get('menu');
		foreach($byName[$this->defaultLanguage()] ?? [] as $name => $doc) {
			$where = "menu $name";
			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $byName[$language][$name]['title'] ?? null;
			if(($titles[$this->defaultLanguage()] ?? '') === '') $titles[$this->defaultLanguage()] = ucfirst((string) $name);
			$menu = $this->upsert($container, 'menu', (string) $name, ['title' => $this->mergeText($titles, $this->inherits($template, 'title'))], $where);
			if(!$menu) return;
			// Items of every language by their source ID, for their titles
			$itemsById = [];
			foreach($this->languages as $language) {
				$walk = function(array $items) use (&$walk, &$itemsById, $language) {
					foreach($items as $item) {
						if(!is_array($item)) continue;
						if(isset($item['id'])) $itemsById[$language][(string) $item['id']] = $item;
						$walk((array) ($item['children'] ?? []));
					}
				};
				$walk((array) ($byName[$language][$name]['items'] ?? []));
			}
			if(!$this->importMenuItems($this->wire()->pages->get($menu->id), (array) ($doc['items'] ?? []), $itemsById, $where)) return;
		}
	}

	protected function importMenuItems(Page $parent, array $items, array $itemsById, string $where): bool {
		$template = $this->wire()->templates->get('menu_item');
		$used = [];
		foreach($items as $item) {
			if(!is_array($item)) continue;
			$name = $this->wire()->sanitizer->pageName((string) ($item['title'] ?? ''), true) ?: 'item';
			$base = $name;
			for($n = 2; isset($used[$name]); $n++) $name = "$base-$n";
			$used[$name] = true;
			$itemWhere = "$where/$name";

			$titles = [];
			foreach($this->languages as $language) $titles[$language] = $itemsById[$language][(string) ($item['id'] ?? '')]['title'] ?? null;
			$fields = ['new_tab' => !empty($item['newTab'])];
			if(!empty($item['page'])) {
				$fields['link_page'] = $this->refId($item['page'], $itemWhere);
				$fields['link_url'] = '';
			} else {
				$fields['link_page'] = null;
				$fields['link_url'] = (string) ($item['url'] ?? '');
			}
			$data = ['title' => $this->mergeText($titles, $this->inherits($template, 'title')), 'fields' => $fields];
			if($this->languageStatusSupported()) $data['languageStatus'] = $this->languageStatus($itemsById, (string) ($item['id'] ?? ''));
			// An existing item with the same link is this item (its name may differ)
			$selector = !empty($fields['link_page']) ? "link_page=$fields[link_page]" : ($fields['link_url'] !== '' ? 'link_url=' . $this->wire()->sanitizer->selectorValue($fields['link_url']) : '');
			$same = $selector !== '' ? $parent->child("template=menu_item, $selector, include=all") : null;
			if($same && $same->id && !isset($used[$same->name])) {
				unset($used[$name]);
				$name = $same->name;
				$used[$name] = true;
			}
			$page = $this->upsert($parent, 'menu_item', $name, $data, $itemWhere);
			if(!$page) return false;
			$children = (array) ($item['children'] ?? []);
			if(count($children) && !$this->importMenuItems($this->wire()->pages->get($page->id), $children, $itemsById, $itemWhere)) return false;
		}
		return true;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Create a page through JsonApi, or update the existing child of that name
	 *
	 * @return Page|null Null on errors (added to $this->errors)
	 */
	protected function upsert(Page $parent, string $template, string $name, array $data, string $where): ?Page {
		$existing = $parent->child("name=$name, include=all");
		// Active in every language, unless the content says otherwise
		if($this->languageStatusSupported() && !isset($data['languageStatus'])) {
			$data['languageStatus'] = array_fill_keys(array_slice($this->languages, 1), true);
		}
		try {
			if($existing->id) {
				if($existing->template->name !== $template) {
					$this->warnings[] = "$where: exists with template {$existing->template->name}, kept";
				}
				$page = $this->jsonApi->updatePage($existing, $data);
				$this->updated[] = $where;
			} else {
				$page = $this->jsonApi->createPage(['template' => $template, 'parent' => $parent->id, 'name' => $name, 'published' => true] + $data);
				$this->created[] = $where;
			}
			return $page;
		} catch(JsonApiException $e) {
			$this->fail($where, $e->getMessage(), $e->errors);
		} catch(WebsiteRuleException $e) {
			$this->fail($where, $e->getMessage(), $e->errors);
		}
		return null;
	}

	/** Save a page (or one field of it); false on errors (added to $this->errors) */
	protected function save(Page $page, string $where, string $field = ''): bool {
		try {
			$field === '' ? $this->wire()->pages->save($page) : $page->save($field);
			return true;
		} catch(WebsiteRuleException $e) {
			$this->fail($where, $e->getMessage(), $e->errors);
		} catch(WireException $e) {
			$this->fail($where, $e->getMessage(), []);
		}
		return false;
	}

	protected function fail(string $where, string $message, array $errors): void {
		if(!count($errors)) $errors = ['' => $message];
		foreach($errors as $key => $error) $this->errors[$key === '' ? $where : "$where.$key"] = (string) $error;
	}

	/**
	 * Texts of each language as a stored multi-language value: a language without the
	 * document gets blank; a text equal to the default language's is blank when the field
	 * inherits blank values (the API had filled it in)
	 *
	 * @param array $byLanguage language => text or null
	 * @return array language => text
	 */
	protected function mergeText(array $byLanguage, bool $inherit): array {
		$default = (string) ($byLanguage[$this->defaultLanguage()] ?? '');
		$out = [$this->defaultLanguage() => $default];
		foreach(array_slice($this->languages, 1) as $language) {
			$text = $byLanguage[$language] ?? null;
			$out[$language] = $text === null || ($inherit && (string) $text === $default) ? '' : (string) $text;
		}
		return $out;
	}

	/** Set a text field: every language of a multi-language field, else the default's */
	protected function setText(Page $page, string $fieldName, array $texts): void {
		$field = $this->wire()->fields->get($fieldName);
		if(!$field || !$page->template->hasField($field)) return;
		if($field->type instanceof FieldtypeLanguageInterface) {
			foreach($texts as $language => $text) $page->setLanguageValue($this->wire()->languages->get($language), $fieldName, (string) $text);
		} else {
			$page->set($fieldName, (string) ($texts[$this->defaultLanguage()] ?? ''));
		}
	}

	/** Does a blank value of this field use the default language's? (as WebsiteApi::inherits()) */
	protected function inherits(Template $template, string $fieldName): bool {
		$field = $this->wire()->fields->get($fieldName);
		if(!$field) return true;
		if($template->fieldgroup->hasFieldContext($field)) $field = $template->fieldgroup->getFieldContext($field);
		return (int) $field->get('langBlankInherit') === LanguagesPageFieldValue::langBlankInheritDefault;
	}

	protected function languageStatusSupported(): bool {
		return count($this->languages) > 1 && $this->wire()->modules->isInstalled('LanguageSupportPageNames');
	}

	protected function languageNamesSupported(): bool {
		return $this->languageStatusSupported();
	}

	/** Make a page active in every language of the import (LanguageSupportPageNames) */
	protected function activate(Page $page): void {
		foreach(array_slice($this->languages, 1) as $language) {
			$page->set('status' . $this->wire()->languages->get($language)->id, 1);
		}
	}

	/** Active in the languages whose documents have it: { es: true, de: false } */
	protected function languageStatus(array $byLanguage, string $key): array {
		$out = [];
		foreach(array_slice($this->languages, 1) as $language) $out[$language] = isset($byLanguage[$language][$key]);
		return $out;
	}

	/** ID of a referenced page ({ path }, { collection } or a data table) of this website, or null */
	protected function refId(mixed $ref, string $where): ?int {
		if(!is_array($ref)) return null;
		$id = null;
		// A data table: embedded by the API ({ name, title, columns, rows }) or { name }
		$isTable = isset($ref['columns']) || ($ref['template'] ?? null) === 'data_table' || array_keys($ref) === ['name'];
		if($isTable) return $this->dataTableId($ref, $where);
		if(!empty($ref['collection'])) {
			$name = (string) $ref['collection'];
			$id = $this->collectionIds[$name] ?? ($this->website->container('collections')->child("name=$name, include=all")->id ?: null);
		} else if(isset($ref['path'])) {
			$path = $this->normalizePath((string) $ref['path']);
			$id = $this->pageIds[$path] ?? $this->findPageId($path);
		}
		if(!$id) $this->warnings[] = "$where: no page for " . ($ref['collection'] ?? $ref['path'] ?? $ref['title'] ?? 'the reference') . ', left empty';
		return $id;
	}

	/** ID of a referenced data table ({ name, … }) of this website, or null */
	protected function dataTableId(mixed $ref, string $where): ?int {
		$name = is_array($ref) ? $this->wire()->sanitizer->pageName((string) ($ref['name'] ?? '')) : '';
		if($name === '') return null;
		$id = $this->dataTableIds[$name] ?? ($this->website->container('data-tables')->child("name=$name, template=data_table, include=all")->id ?: null);
		if(!$id) $this->warnings[] = "$where: no data table \"$name\", left empty";
		return $id;
	}

	/** A page of the website by its default-language website path, also unpublished/hidden */
	protected function findPageId(string $path): ?int {
		$page = $this->website->container('pages');
		$segments = $path === '/' ? ['home'] : explode('/', trim($path, '/'));
		foreach($segments as $segment) {
			$segment = $this->wire()->sanitizer->pageName($segment);
			$page = $segment !== '' ? $page->child("name=$segment, include=all") : $this->wire()->pages->newNullPage();
			if(!$page->id) return null;
		}
		return $page->id;
	}

	protected function normalizePath(string $path): string {
		$path = '/' . trim($path, '/') . '/';
		return $path === '//' ? '/' : $path;
	}

	/**
	 * Add a file ({ url, description }) to a file field of a page: uploaded with the content
	 * when its url is local (/images/cms/…), else downloaded. Its basename, or null
	 * (errors and warnings are added; a dry run checks an uploaded file but adds nothing)
	 *
	 * @param bool $replace Remove the field's other files first (single-image fields)
	 */
	protected function addFile(Page $page, string $fieldName, array $file, string $where, bool $replace = false): ?string {
		$url = (string) ($file['url'] ?? '');
		if(isset($this->files[$url])) {
			$source = $this->uploadedFile($page, $fieldName, $url, $where);
			if($source === null || $this->dryRun) return null;
		} else if(preg_match('#^https?://#i', $url)) {
			if($this->dryRun) {
				$this->warnings[] = "$where: $url not downloaded (dry run)";
				return null;
			}
			$source = $url;
		} else {
			if($url !== '') $this->errors[$where] = "\"$url\" isn't in the upload";
			return null;
		}
		$files = $page->getUnformatted($fieldName);
		if(!$files instanceof Pagefiles) return null;
		try {
			if($replace) $files->removeAll();
			$files->add($source);
			$added = $files->last();
			$description = $file['description'] ?? '';
			if(is_string($description) && $description !== '') $added->description = $description;
			$page->of(false);
			$page->save($fieldName);
			return $added->basename;
		} catch(\Throwable $e) {
			$this->warnings[] = "$where: \"$url\" could not be " . ($source === $url ? 'downloaded' : 'added') . ', skipped';
			return null;
		}
	}

	/**
	 * Check an uploaded file against the field it goes to and write it to a temporary file
	 *
	 * Its name is sanitized; its extension must be one the field allows, its size within the
	 * field's limit, and an image field's file a real image.
	 *
	 * @return string|null Path of the temporary file, or null (an error is added)
	 */
	protected function uploadedFile(Page $page, string $fieldName, string $url, string $where): ?string {
		$upload = $this->files[$url];
		$field = $this->wire()->fields->get($fieldName);
		if(!$field || !is_array($upload)) return null;
		if($page->template->fieldgroup->hasFieldContext($field)) $field = $page->template->fieldgroup->getFieldContext($field);

		$name = $this->wire()->sanitizer->filename(basename((string) ($upload['name'] ?? $url)), true);
		$ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
		$allowed = Websites::splitNames(strtolower((string) $field->get('extensions')));
		if($ext === '' || (count($allowed) && !in_array($ext, $allowed, true))) {
			$this->errors[$where] = "\"$url\": .$ext files aren't allowed here (" . implode(', ', $allowed) . ')';
			return null;
		}
		$data = base64_decode((string) ($upload['data'] ?? ''), true);
		if($data === false || $data === '') {
			$this->errors[$where] = "\"$url\": no file data";
			return null;
		}
		$max = (int) $field->get('maxFilesize');
		if($max > 0 && strlen($data) > $max) {
			$this->errors[$where] = "\"$url\": larger than this field allows (" . wireBytesStr($max) . ')';
			return null;
		}
		if($field->type instanceof FieldtypeImage && $ext !== 'svg' && @getimagesizefromstring($data) === false) {
			$this->errors[$where] = "\"$url\": not an image";
			return null;
		}
		// One folder per file: files of several pages may share a name
		$this->tempDir ??= $this->wire()->files->tempDir('WebsiteImport');
		$dir = $this->tempDir->get() . md5($url) . '/';
		$this->wire()->files->mkdir($dir, true);
		file_put_contents($dir . $name, $data);
		return $dir . $name;
	}
}
