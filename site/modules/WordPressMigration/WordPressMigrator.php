<?php namespace ProcessWire;

/**
 * WordPressMigrator: carries out a migration plan (WordPressPlan) on an empty website, with
 * the content of the scan (WordPressScan)
 *
 * Order: the website's languages, collection item templates and their fields, block types,
 * pages and documents, collection items, blocks, globals, menus. Files of the WordPress site
 * (its uploads) are downloaded once into the work folder and added from there; files elsewhere
 * are left out (links to them in text stay as they are).
 *
 * No transaction: templates and fields can't be rolled back, and pages rolled back would leave
 * their files behind. When something fails, the report says where; reset the website
 * (WordPressMigrator::reset()) and migrate again.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class WordPressMigrator extends Wire {

	protected array $plan;
	protected array $scan;
	protected WebsitePage $website;
	protected WordPressClient $client;
	protected WordPressPlan $helper;

	/** Folder for downloaded files (one subfolder per URL) */
	protected string $filesDir;

	/** @var callable|null */
	protected $log;

	/** @var array<string, Language> WordPress language code => language */
	protected array $languages = [];
	protected string $default;

	/** @var array<int, int> WordPress page ID (any language) => ProcessWire page ID (blocks pages) */
	protected array $pageIds = [];

	/** @var array<string, int> WordPress path (no language prefix) => ProcessWire page ID */
	protected array $paths = [];

	/** @var array<string, Page> Block type name => block type page */
	protected array $blockTypes = [];

	/** @var array<string, CollectionPage> */
	protected array $collections = [];

	/** @var array<string, string> URL => local file */
	protected array $downloaded = [];

	protected array $counts = [];
	protected array $warnings = [];
	protected array $errors = [];

	/** @var array<string, int> Skipped files by reason, reported once each */
	protected array $skippedFiles = [];

	/** Links in text to WordPress uploads (kept as they are) */
	protected int $uploadLinks = 0;

	public function __construct(array $plan, array $scan, WebsitePage $website, WordPressClient $client, string $filesDir, ?callable $log = null) {
		parent::__construct();
		$this->plan = $plan;
		$this->scan = $scan;
		$this->website = $website;
		$this->client = $client;
		$this->filesDir = rtrim($filesDir, '/') . '/';
		$this->log = $log;
		$this->default = (string) $plan['defaultLanguage'];
	}

	protected function log(string $message): void {
		if($this->log) ($this->log)($message);
	}

	/**
	 * Migrate
	 *
	 * @return array { website, started, finished, counts, warnings, errors }
	 */
	public function run(): array {
		$started = date('c');
		if(count($this->plan['errors'] ?? [])) {
			$this->errors['plan'] = 'The plan has errors: fix them first';
		} else if(!self::isEmpty($this->website)) {
			$this->errors['website'] = "Website {$this->website->name} isn't empty: reset it first";
		} else {
			$this->helper = $this->wire(new WordPressPlan($this->scan));
			$this->wire()->files->mkdir($this->filesDir, true);
			try {
				foreach(['setupWebsite', 'createCollections', 'createBlockTypes', 'createPages', 'createCollectionItems', 'createBlocks', 'createGlobals', 'createMenus', 'applyDates'] as $step) {
					$this->log($step);
					$this->$step();
					if(count($this->errors)) break;
				}
			} catch(\Throwable $e) {
				$this->errors['exception'] = $e->getMessage() . ' (' . basename($e->getFile()) . ':' . $e->getLine() . ')';
			}
		}
		foreach($this->skippedFiles as $reason => $count) $this->warnings[] = "$count file" . ($count === 1 ? '' : 's') . " skipped: $reason";
		if($this->uploadLinks) $this->warnings[] = "$this->uploadLinks link" . ($this->uploadLinks === 1 ? '' : 's') . ' in text point to WordPress uploads and were kept as they are';
		return [
			'website' => $this->website->name,
			'started' => $started,
			'finished' => date('c'),
			'counts' => $this->counts,
			'warnings' => $this->warnings,
			'errors' => (object) $this->errors,
		];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Website, empty, reset                                                              */
	/* ---------------------------------------------------------------------------------- */

	/** Has the website no content: nothing in any of its containers? */
	public static function isEmpty(WebsitePage $website): bool {
		foreach(array_keys(WebsitePage::containers) as $name) {
			$container = $website->container($name);
			if($container->id && $container->numChildren('include=all')) return false;
		}
		return true;
	}

	/**
	 * Delete everything in the website's containers (pages, documents, menus, data tables,
	 * collections and their items, globals, block types). The website page, its containers and
	 * its settings stay; templates and fields stay.
	 *
	 * @return int Pages deleted (top level of each container)
	 */
	public static function reset(WebsitePage $website): int {
		$pages = $website->wire()->pages;
		$deleted = 0;
		// Blocks refer to block types, so pages go first; block types last
		foreach(['pages', 'documents', 'menus', 'collections', 'globals', 'data-tables', 'blocks'] as $name) {
			$container = $website->container($name);
			if(!$container->id) continue;
			foreach($container->children('include=all') as $child) {
				$pages->delete($child, true);
				$deleted++;
			}
		}
		return $deleted;
	}

	protected function setupWebsite(): void {
		$languages = $this->wire()->languages;
		$website = $this->website;
		$website->of(false);
		$list = $this->wire()->pages->newPageArray();
		foreach($this->plan['languages'] as $code => $name) {
			$language = $languages->get($name);
			$this->languages[$code] = $language;
			$list->add($language);
		}
		$website->set('languages', $list);
		$templates = Websites::splitNames((string) $website->getUnformatted('templates'));
		if(!in_array('blocks-page', $templates, true)) $website->set('templates', implode(' ', [...$templates, 'blocks-page']));
		$website->save();
		foreach(array_keys(WebsitePage::containers) as $name) $website->activateInAllLanguages($website->container($name));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Collections: item templates and fields                                             */
	/* ---------------------------------------------------------------------------------- */

	protected function createCollections(): void {
		/** @var CollectionBuilder $builder */
		$builder = $this->wire()->modules->get('CollectionBuilder');
		$templates = $this->wire()->templates;
		foreach($this->plan['collections'] as $name => $plan) {
			$where = "collection $name";
			$existing = $templates->get($plan['itemTemplate']);
			try {
				$collection = $builder->create($this->website, $plan['title'], $name, $plan['itemTemplate'], $plan['itemLabel'], (bool) $existing);
			} catch(WebsiteRuleException $e) {
				$this->fail($where, $e);
				return;
			}
			if($existing) {
				// Shared with other collections: used as it is, so it must have every planned field
				// (changing it through the builder would remove fields it doesn't list, values included)
				$missing = array_values(array_filter(array_column($this->itemDefs($plan), 'name'), fn($n) => !$existing->hasField($n)));
				if(count($missing)) {
					$this->errors["$where.itemTemplate"] = "Item template {$plan['itemTemplate']} exists without the fields " . implode(', ', $missing) . ': add them to it in the admin, or choose another item template name in the decisions file';
					return;
				}
			} else {
				try {
					$builder->update($collection, ['fields' => $this->itemDefs($plan)]);
				} catch(WebsiteRuleException $e) {
					$this->fail("$where.fields", $e);
					return;
				}
			}
			$template = $templates->get($plan['itemTemplate']);
			// PDFs per language: the language alternate fields (pdf_de), when the migrations made them
			if($template->hasField('pdf')) {
				$after = 'pdf';
				foreach($this->languages as $language) {
					if($language->isDefault()) continue;
					$alt = $this->wire()->fields->get('pdf_' . str_replace(['-', '.'], '_', $language->name));
					if(!$alt) {
						$this->warnings[] = "$where: no field pdf_{$language->name} (run the migrations after adding the language): its PDFs in $language->name are left out";
						continue;
					}
					if(!$template->hasField($alt)) {
						$template->fieldgroup->insertAfter($alt, $template->fieldgroup->getField($after));
						$template->fieldgroup->save();
					}
					$after = $alt->name;
				}
			}
			Websites::instance()->addDefaultInactive($template);
			$collection = $this->wire()->pages->get($collection->id);
			$collection->of(false);
			$this->activate($collection);
			if(!$this->save($collection, $where)) return;
			$this->collections[$name] = $collection;
			$this->count($existing ? 'collections (existing item template)' : 'collections');
		}
	}

	/** CollectionBuilder field definitions of a planned collection: title first */
	protected function itemDefs(array $plan): array {
		$defs = [['name' => 'title', 'kind' => 'text', 'label' => 'Title']];
		$post = $plan['post'] ?? [];
		if(!empty($post['summary'])) $defs[] = ['name' => 'summary', 'kind' => 'textarea', 'label' => 'Summary'];
		if(!empty($post['body'])) $defs[] = ['name' => 'body', 'kind' => 'richtext', 'label' => 'Body'];
		foreach($plan['fields'] as $node) {
			if($node['field'] === 'title') continue;
			$defs[] = $this->itemDef($node);
		}
		return $defs;
	}

	protected function itemDef(array $node): array {
		$def = ['name' => $node['field'], 'kind' => $node['kind'], 'label' => $node['label']];
		if(!empty($node['new'])) $def['new'] = true;
		foreach(['multilanguage', 'options', 'multiple', 'templates', 'maxFiles', 'maxItems', 'field'] as $key) {
			if(array_key_exists($key, $node)) $def[$key] = $node[$key];
		}
		if($node['kind'] === 'repeater') $def['fields'] = array_map(fn($sub) => $this->itemDef($sub), $node['fields']);
		return $def;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Block types                                                                        */
	/* ---------------------------------------------------------------------------------- */

	protected function createBlockTypes(): void {
		$container = $this->website->container('blocks');
		foreach($this->plan['blockTypes'] as $name => $type) {
			$page = $this->wire()->pages->newPage(['template' => 'block', 'parent' => $container, 'name' => $name]);
			$page->of(false);
			$this->setTexts($page, 'title', [$this->default => $type['title']]);
			$page->set('json_schema', $this->json(['fields' => WordPressPlan::schemaFields($type['fields'])]));
			$this->activate($page);
			if(!$this->save($page, "block type $name")) return;
			$this->blockTypes[$name] = $page;
			$this->count('block types');
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Pages and documents                                                                */
	/* ---------------------------------------------------------------------------------- */

	/** @var array<int, array> Blocks pages to fill: [ page ID, instance, template entry ] */
	protected array $blockPages = [];

	protected function createPages(): void {
		$skip = array_flip($this->plan['skip']['pages']);
		$instances = [];
		foreach($this->helper->translationGroups('post_page', $this->scan['pages']) as $instance) {
			$page = $this->helper->primary($instance);
			$template = (string) ($page['template'] ?? '') ?: 'default';
			if(isset($skip[(string) $page['slug']]) || !isset($this->plan['pageTemplates'][$template])) continue;
			$instances[(int) $page['id']] = $instance;
		}
		// Parents first, then WordPress's order
		$depth = function(array $page) use ($instances, &$depth): int {
			$parent = (int) ($page['parent'] ?? 0);
			return $parent && isset($instances[$parent]) ? 1 + $depth($this->helper->primary($instances[$parent])) : 0;
		};
		$sorted = array_values($instances);
		usort($sorted, function($a, $b) use ($depth) {
			$pa = $this->helper->primary($a);
			$pb = $this->helper->primary($b);
			// The home page first
			return ($depth($pa) <=> $depth($pb)) ?: ((($pb['slug'] ?? '') === 'home') <=> (($pa['slug'] ?? '') === 'home'))
				?: ((int) $pa['menu_order'] <=> (int) $pb['menu_order']) ?: ((int) $pa['id'] <=> (int) $pb['id']);
		});

		$documentNames = [];
		foreach($sorted as $instance) {
			$wp = $this->helper->primary($instance);
			$slug = (string) $wp['slug'];
			$template = (string) ($wp['template'] ?? '') ?: 'default';
			$entry = $this->plan['pageTemplates'][$template];
			$where = "page $slug";

			if($entry['kind'] === 'document') {
				$container = $this->website->container('documents');
				$name = $this->uniqueName($slug, $documentNames);
				$page = $this->wire()->pages->newPage(['template' => 'document', 'parent' => $container, 'name' => $name]);
				$page->of(false);
				$this->setTitle($page, $instance);
				$body = $entry['document']['body'] ?? null;
				if($body) $this->setTexts($page, 'body', $this->texts($instance, ['acf', ...$body]));
			} else {
				$parentId = (int) ($wp['parent'] ?? 0);
				$parent = $parentId && isset($this->pageIds[$parentId]) ? $this->wire()->pages->get($this->pageIds[$parentId]) : $this->website->container('pages');
				if($parentId && !isset($this->pageIds[$parentId])) $this->warnings[] = "$where: its parent isn't a page here (a document or skipped), so it's at the top";
				$page = $this->wire()->pages->newPage(['template' => 'blocks-page', 'parent' => $parent, 'name' => $slug]);
				$page->of(false);
				$this->setTitle($page, $instance);
			}
			$this->setStatus($page, $instance);
			$this->setNames($page, $instance);
			if(!empty($entry['seo']) && $page->template->hasField('seo')) $this->setSeo($page, $instance, $entry['seo']);
			if(!$this->save($page, $where)) return;
			$this->setDates($page, $wp);

			if($entry['kind'] === 'document') {
				$this->count('documents');
				continue;
			}
			$this->count('pages');
			foreach($instance as $code => $item) {
				$this->pageIds[(int) $item['id']] = $page->id;
				$this->paths[$this->wpPath((string) ($item['link'] ?? ''), $code)] = $page->id;
			}
			if($slug === 'home') $this->paths['/'] = $page->id;
			$this->blockPages[] = [$page->id, $instance, $entry];
		}
	}

	protected function setTitle(Page $page, array $instance): void {
		$titles = [];
		foreach($instance as $code => $item) $titles[$code] = $this->decode((string) ($item['title']['rendered'] ?? $item['title'] ?? ''));
		// Only in other languages: their title is the default's too (the page is inactive in the default)
		if(!isset($instance[$this->default])) $titles[$this->default] = reset($titles);
		$this->setTexts($page, 'title', $titles);
	}

	/**
	 * Published when the default language's item is; active in the languages that have it;
	 * inactive in the default language when it hasn't
	 */
	protected function setStatus(Page $page, array $instance): void {
		$primary = $this->helper->primary($instance);
		if(($primary['status'] ?? 'publish') !== 'publish') $page->addStatus(Page::statusUnpublished);
		foreach($this->languages as $code => $language) {
			if($language->isDefault()) continue;
			$on = isset($instance[$code]) && ($instance[$code]['status'] ?? 'publish') === 'publish';
			$page->set("status$language->id", $on ? 1 : 0);
		}
		if(!isset($instance[$this->default]) && $page->template->hasField(Websites::defaultInactiveField)) {
			$page->set(Websites::defaultInactiveField, 1);
		}
	}

	/** Page names in other languages, when their slug differs */
	protected function setNames(Page $page, array $instance): void {
		foreach($this->languages as $code => $language) {
			if($language->isDefault() || !isset($instance[$code])) continue;
			$slug = $this->wire()->sanitizer->pageName((string) $instance[$code]['slug'], true);
			if($slug !== '' && $slug !== $page->name) $page->set("name$language->id", $slug);
		}
	}

	protected function setSeo(Page $page, array $instance, array $map): void {
		$seo = $page->getUnformatted('seo');
		if(!$seo instanceof Page) return;
		$seo->of(false);
		$this->setTexts($seo, 'title', $this->texts($instance, ['acf', ...$map['title']]));
		$this->setTexts($seo, 'summary', $this->texts($instance, ['acf', ...$map['description']]));
	}

	/** @var array<int, array> Pages, documents and collection items => the WordPress item whose dates they get */
	protected array $dates = [];

	/**
	 * Give a page, document or collection item the dates of a WordPress item (`date`,
	 * `modified`): recorded here, written by applyDates() after the last save, which would set
	 * `modified` to now
	 */
	protected function setDates(Page $page, array $wp): void {
		if($page->id) $this->dates[$page->id] = $wp;
	}

	/**
	 * The last step: created and published = the WordPress item's date, modified = its
	 * modified date, written in the database (saving a page sets them to now). The UTC dates
	 * (`date_gmt`, `modified_gmt`) when the scan has them, otherwise the local ones (`date`,
	 * the WordPress site's time zone) read in ProcessWire's.
	 */
	protected function applyDates(): void {
		$query = $this->wire()->database->prepare('UPDATE pages SET created=:c, published=:p, modified=:m WHERE id=:id');
		$timeOf = function(array $wp, string $key): int {
			$gmt = (string) ($wp["{$key}_gmt"] ?? '');
			return ($gmt !== '' ? strtotime("$gmt UTC") : strtotime((string) ($wp[$key] ?? ''))) ?: 0;
		};
		foreach($this->dates as $id => $wp) {
			$time = $timeOf($wp, 'date');
			if(!$time) continue;
			$modified = max($time, $timeOf($wp, 'modified'));
			$query->execute([':c' => date('Y-m-d H:i:s', $time), ':p' => date('Y-m-d H:i:s', $time), ':m' => date('Y-m-d H:i:s', $modified), ':id' => $id]);
		}
		$this->wire()->pages->uncacheAll();
		// The website API's cached responses were built with the dates of the saves
		WebsiteApi::clearCache($this->website);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Collection items                                                                   */
	/* ---------------------------------------------------------------------------------- */

	/** @var array<string, array<string, int>> Repeater collections: "{wp page id}.{row}" => item ID */
	protected array $rowItems = [];

	protected function createCollectionItems(): void {
		foreach($this->plan['collections'] as $name => $plan) {
			$collection = $this->collections[$name];
			if(isset($plan['source']['postType'])) {
				$type = $plan['source']['postType'];
				$skip = array_flip($this->plan['skip']['posts']);
				$names = [];
				foreach($this->helper->translationGroups("post_$type", $this->scan['posts'][$type] ?? []) as $instance) {
					$wp = $this->helper->primary($instance);
					if(isset($skip["$type/{$wp['slug']}"])) continue;
					if(!$this->createItem($collection, $plan, $instance, fn($item) => $item['acf'] ?? [], (string) $wp['slug'], $names, $wp)) return;
				}
				continue;
			}
			// From a repeater of a block: "template.block.field" — rows of every page with that template
			$template = explode('.', $plan['source']['repeater'])[0];
			$path = array_slice(explode('.', $plan['source']['repeater']), 1);
			$names = [];
			foreach($this->blockPages as [$pageId, $instance, $entry]) {
				$wp = $this->helper->primary($instance);
				if(((string) ($wp['template'] ?? '') ?: 'default') !== $template) continue;
				$rows = $this->get($wp['acf'] ?? null, $path);
				if(!is_array($rows)) continue;
				foreach(array_keys(array_values($rows)) as $i) {
					$rowInstance = [];
					foreach($instance as $code => $item) {
						$list = $this->get($item['acf'] ?? null, $path);
						if(is_array($list) && isset(array_values($list)[$i])) $rowInstance[$code] = ['row' => array_values($list)[$i], 'status' => $item['status'] ?? 'publish'];
					}
					if(!count($rowInstance)) continue;
					$title = (string) ($this->get(reset($rowInstance)['row'], ['title']) ?? '');
					$id = $this->createItem($collection, $plan, $rowInstance, fn($item) => $item['row'], $title ?: "$name-" . ($i + 1), $names);
					if(!$id) return;
					// A row has no dates of its own: the WordPress page's
					$this->dates[$id] = $wp;
					$this->rowItems["{$wp['id']}." . implode('.', $path)][$i] = $id;
				}
			}
		}
	}

	/**
	 * One collection item: title, the planned fields, the post's summary and body
	 *
	 * @param callable $fieldsOf fn(array $item): array the object the nodes' `from` paths start at
	 * @return int|null Its ID, null on errors
	 */
	protected function createItem(CollectionPage $collection, array $plan, array $instance, callable $fieldsOf, string $name, array &$names, ?array $post = null): ?int {
		$name = $this->uniqueName($this->wire()->sanitizer->pageName($name, true) ?: 'item', $names);
		$where = "collection {$collection->name}/$name";
		$item = $this->wire()->pages->newPage(['template' => $plan['itemTemplate'], 'parent' => $collection, 'name' => $name]);
		$item->of(false);
		$objects = array_map(fn($i) => $fieldsOf($i), $instance);
		// Only in other languages: its texts are the default's too (it's inactive in the default)
		if(!isset($objects[$this->default])) $objects[$this->default] = reset($objects);

		$titleNode = current(array_filter($plan['fields'], fn($n) => $n['field'] === 'title'));
		if($post) $this->setTitle($item, $instance);
		else if($titleNode) $this->setTexts($item, 'title', $this->nodeTexts($titleNode, $objects));
		if($post) {
			if(!empty($plan['post']['summary']) && $item->template->hasField('summary')) {
				$texts = [];
				foreach($instance as $code => $wp) $texts[$code] = trim(html_entity_decode(strip_tags((string) ($wp['excerpt']['rendered'] ?? '')), ENT_QUOTES | ENT_HTML5));
				$this->setTexts($item, 'summary', $texts);
			}
			if(!empty($plan['post']['body']) && $item->template->hasField('body')) {
				$texts = [];
				foreach($instance as $code => $wp) $texts[$code] = (string) ($wp['content']['rendered'] ?? '');
				$this->setTexts($item, 'body', $texts);
			}
		}
		if($post) $this->setStatus($item, $instance);
		else $this->setStatus($item, array_map(fn($i) => ['status' => $i['status']], $instance));
		if(!$this->save($item, $where)) return null;
		if($post) $this->setDates($item, $post);

		foreach($plan['fields'] as $node) {
			if($node['field'] === 'title') continue;
			$this->setItemField($item, $node, $objects, $where);
		}
		if(!$this->save($item, $where)) return null;
		$this->count("items ($collection->name)");
		return $item->id;
	}

	/**
	 * A field of a collection item (or of a repeater item in it) from the ACF values
	 *
	 * @param array $objects language => the ACF object the node's `from` starts at
	 */
	protected function setItemField(Page $item, array $node, array $objects, string $where): void {
		$fieldName = $node['field'];
		$at = "$where.$fieldName";
		if(!$item->template->hasField($fieldName)) return;
		$default = $this->get($objects[$this->default] ?? null, $node['from']);
		switch($node['kind']) {
			case 'text':
			case 'textarea':
			case 'richtext':
				$this->setTexts($item, $fieldName, $this->nodeTexts($node, $objects));
				return;
			case 'image':
			case 'file':
				$list = $this->fileList($default);
				if(!count($list)) return;
				$this->addFiles($item, $fieldName, $list, $objects, $node, $at);
				// Other languages' PDFs, in the language alternate fields
				if($fieldName === 'pdf') {
					foreach($this->languages as $code => $language) {
						if($language->isDefault()) continue;
						$other = $this->fileList($this->get($objects[$code] ?? null, $node['from']));
						$alt = 'pdf_' . str_replace(['-', '.'], '_', $language->name);
						if(!count($other) || $other[0]['url'] === $list[0]['url'] || !$item->template->hasField($alt)) continue;
						$this->addFiles($item, $alt, $other, [], $node, "$at.$code");
					}
				}
				return;
			case 'repeater':
				if(!is_array($default)) return;
				$repeater = $item->getUnformatted($fieldName);
				if(!$repeater instanceof RepeaterPageArray) return;
				foreach(array_keys(array_values($default)) as $i) {
					$rowObjects = [];
					foreach($objects as $code => $object) {
						$rows = $this->get($object, $node['from']);
						if(is_array($rows) && isset(array_values($rows)[$i])) $rowObjects[$code] = array_values($rows)[$i];
					}
					$row = $repeater->getNewItem();
					$row->of(false);
					foreach($node['fields'] as $sub) $this->setItemField($row, $sub + ['field' => $sub['field'] ?? $sub['name']], $rowObjects, "$at.$i");
					$row->save();
				}
				$item->save($fieldName);
				return;
			case 'group':
				$group = $item->getUnformatted($fieldName);
				if(!$group instanceof Page || !is_array($default)) return;
				$group->of(false);
				$link = $this->link($objects, $node);
				$this->setTexts($group, 'title', $link['title']);
				$group->set('link_page', $link['link_page']);
				$this->setTexts($group, 'link_url', $link['link_url']);
				$group->set('new_tab', $link['new_tab'] ? 1 : 0);
				return;
			case 'page':
				$ids = array_filter(array_map(fn($id) => $this->pageIds[(int) $id] ?? null, $this->ids($default)));
				$item->set($fieldName, $node['multiple'] ? array_values($ids) : (reset($ids) ?: null));
				return;
			case 'toggle':
			case 'checkbox':
				$item->set($fieldName, $default ? 1 : 0);
				return;
			case 'datetime':
				$time = $this->time($default, (string) ($node['format'] ?? ''));
				if($time) $item->set($fieldName, $time);
				return;
			default:
				if($default !== null && $default !== '' && $default !== false) $item->set($fieldName, $default);
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Blocks                                                                             */
	/* ---------------------------------------------------------------------------------- */

	protected function createBlocks(): void {
		foreach($this->blockPages as [$pageId, $instance, $entry]) {
			$page = $this->wire()->pages->get($pageId);
			$page->of(false);
			$wp = $this->helper->primary($instance);
			$where = "page {$wp['slug']}";
			$items = $page->getUnformatted('blocks');
			foreach($entry['blocks'] as $i => $block) {
				$type = $this->blockTypes[$block['type']] ?? null;
				if(!$type) continue;
				$objects = [];
				foreach($instance as $code => $item) {
					$acf = $item['acf'] ?? null;
					$objects[$code] = $block['whole'] ? $acf : $this->get($acf, $block['from']);
				}
				if(!isset($objects[$this->default])) $objects[$this->default] = reset($objects);
				$blockWhere = "$where.blocks.$i ({$block['type']})";
				$item = $items->getNewItem();
				$item->of(false);
				$item->set('block', $type);
				$item->set('json_data', '');
				if(!$this->save($item, $blockWhere)) return;
				$this->context = ['page' => $wp, 'block' => implode('.', $block['from'])];
				$values = $this->values($this->plan['blockTypes'][$block['type']]['fields'], $objects, $item, $blockWhere);
				if(!count($values)) {
					$items->remove($item);
					$this->wire()->pages->delete($item);
					continue;
				}
				$item->set('json_data', $this->json($values));
				if(!$this->save($item, $blockWhere)) return;
				$this->count('blocks');
			}
			if(!$this->save($page, $where, 'blocks')) return;
		}
	}

	/** @var array Where values come from, for data table names: { page, block } */
	protected array $context = [];

	/**
	 * Values of nodes in their stored form (BlockSchema), from the ACF objects of each language
	 *
	 * @param array $nodes
	 * @param array $objects language => the ACF object the nodes' `from` paths start at
	 * @param Page $holder The block or global (its images and files fields get the files)
	 */
	protected function values(array $nodes, array $objects, Page $holder, string $where): array {
		$out = [];
		foreach($nodes as $node) {
			$value = $this->value($node, $objects, $holder, "$where.{$node['name']}");
			if($value === null || $value === '' || $value === [] || $value === false) continue;
			$out[$node['name']] = $value;
		}
		return $out;
	}

	protected function value(array $node, array $objects, Page $holder, string $where): mixed {
		$default = $this->get($objects[$this->default] ?? null, $node['from']);
		switch($node['kind']) {
			case 'text':
			case 'textarea':
			case 'richtext':
				$texts = $this->nodeTexts($node, $objects);
				return !empty($node['multilanguage']) ? ($this->mergeTexts($texts) ?: null) : ($texts[$this->default] ?? null);
			case 'url':
			case 'email':
				return is_scalar($default) && (string) $default !== '' ? (string) $default : null;
			case 'decimal':
				return is_numeric($default) ? $default + 0 : null;
			case 'toggle':
				return $default === null ? null : (bool) $default;
			case 'options':
				$allowed = array_column($node['options'], 'value');
				$list = array_values(array_filter(array_map('strval', is_array($default) ? $default : [$default]), fn($v) => in_array($v, $allowed, true)));
				return !empty($node['multiple']) ? $list : ($list[0] ?? null);
			case 'datetime':
				$time = $this->time($default, (string) ($node['format'] ?? ''));
				return $time ? date('c', $time) : null;
			case 'group':
				if(!is_array($default) || (string) ($default['url'] ?? '') === '' && (string) ($default['title'] ?? '') === '') return null;
				$link = $this->link($objects, $node);
				$out = ['title' => $this->mergeTexts($link['title']) ?: null, 'new_tab' => $link['new_tab']];
				if($link['link_page']) $out['link_page'] = $link['link_page'];
				else if($urls = $this->mergeTexts($link['link_url'])) $out['link_url'] = $urls;
				return array_filter($out, fn($v) => $v !== null);
			case 'image':
			case 'file':
				$list = $this->fileList($default);
				if(!count($list)) return null;
				$basenames = $this->addFiles($holder, $node['kind'] === 'image' ? 'images' : 'files', $list, $objects, $node, $where);
				return (int) ($node['maxFiles'] ?? 0) === 1 ? ($basenames[0] ?? null) : $basenames;
			case 'page':
				if(!empty($node['collection'])) {
					$ids = array_values($this->rowItems[($this->context['page']['id'] ?? '') . '.' . $this->context['block'] . '.' . implode('.', $node['from'])] ?? []);
					return $ids ?: null;
				}
				$ids = array_values(array_filter(array_map(fn($id) => $this->pageIds[(int) $id] ?? null, $this->ids($default))));
				if(count($ids) < count($this->ids($default))) $this->warnings[] = "$where: a page it refers to isn't a page here, left out";
				return !empty($node['multiple']) ? $ids : ($ids[0] ?? null);
			case 'datatable':
				return $node['table'] === 'acf' ? $this->tableFromAcf($node, $objects, $where) : $this->tableFromRows($node, $objects, $where);
			case 'repeater':
				if(!is_array($default)) return null;
				$rows = [];
				foreach(array_keys(array_values($default)) as $i) {
					$rowObjects = [];
					foreach($objects as $code => $object) {
						$list = $this->get($object, $node['from']);
						$rowObjects[$code] = is_array($list) ? (array_values($list)[$i] ?? null) : null;
					}
					$saved = $this->context;
					$this->context['block'] .= '.' . implode('.', $node['from']) . ".$i";
					$rows[] = (object) $this->values($node['fields'], $rowObjects, $holder, "$where.$i");
					$this->context = $saved;
				}
				return $rows;
		}
		return null;
	}

	/** A link's parts: title per language, a page of the website or an address, new tab */
	protected function link(array $objects, array $node): array {
		$default = $this->get($objects[$this->default] ?? null, $node['from']);
		$titles = $urls = [];
		foreach($objects as $code => $object) {
			$link = $this->get($object, $node['from']);
			$titles[$code] = is_array($link) ? $this->decode((string) ($link['title'] ?? '')) : '';
			$urls[$code] = is_array($link) ? (string) ($link['url'] ?? '') : (is_string($link) ? $link : '');
		}
		$url = $urls[$this->default] ?? '';
		$pageId = $url !== '' ? $this->pageOf($url, $this->default) : null;
		// A page of the website in the default language and the same page (or none) in the others
		if($pageId) {
			foreach($urls as $code => $other) {
				if($other !== '' && $other !== $url && $this->pageOf($other, $code) !== $pageId) { $pageId = null; break; }
			}
		}
		return [
			'title' => $titles,
			'link_page' => $pageId,
			// The address in each language (link_url is translatable)
			'link_url' => $pageId ? [] : $urls,
			'new_tab' => is_array($default) && ($default['target'] ?? '') === '_blank',
		];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Data tables                                                                        */
	/* ---------------------------------------------------------------------------------- */

	protected array $tableNames = [];

	/** An ACF table field ({ use_header, header: [{ c }], body: [[{ c }]] }): a data table */
	protected function tableFromAcf(array $node, array $objects, string $where): ?int {
		$default = $this->get($objects[$this->default] ?? null, $node['from']);
		if(!is_array($default) || !is_array($default['body'] ?? null)) return null;
		$header = is_array($default['header'] ?? null) ? $default['header'] : [];
		$width = max(count($header), max(array_map(fn($r) => is_array($r) ? count($r) : 0, $default['body']) ?: [0]));
		$columns = [];
		$used = [];
		for($c = 0; $c < $width; $c++) {
			$labels = [];
			foreach($objects as $code => $object) {
				$table = $this->get($object, $node['from']);
				$labels[$code] = $this->cellText($table['header'][$c]['c'] ?? '');
			}
			$name = $this->helper->pwName($labels[$this->default] ?? '') ?: "column_" . ($c + 1);
			if($name === 'f_') $name = 'column_' . ($c + 1);
			$name = $this->uniqueName(substr($name, 0, 40), $used, '_');
			$columns[] = ['name' => $name, 'label' => $this->mergeTexts($labels) ?: (object) [], 'type' => 'textarea', 'multilanguage' => true];
		}
		$rows = [];
		foreach(array_values($default['body']) as $r => $row) {
			$values = [];
			foreach($columns as $c => $column) {
				$texts = [];
				foreach($objects as $code => $object) {
					$table = $this->get($object, $node['from']);
					$texts[$code] = $this->cellText($table['body'][$r][$c]['c'] ?? '');
				}
				$merged = $this->mergeTexts($texts);
				if($merged) $values[$column['name']] = $merged;
			}
			$rows[] = $values ?: (object) [];
		}
		if($this->hasTags($default)) $this->warnings[] = "$where: a table with formatting (bold, links): data tables hold plain text, line breaks are kept";
		return $this->createTable($node, $columns, $rows, $where);
	}

	/** A repeater in a repeater: a data table, its sub-fields the columns */
	protected function tableFromRows(array $node, array $objects, string $where): ?int {
		$default = $this->get($objects[$this->default] ?? null, $node['from']);
		if(!is_array($default) || !count($default)) return null;
		$types = ['text' => 'textarea', 'textarea' => 'textarea', 'richtext' => 'textarea', 'decimal' => 'number', 'toggle' => 'checkbox', 'url' => 'url', 'email' => 'text', 'options' => 'text'];
		$columns = [];
		foreach($node['columns'] as $column) {
			$type = $types[$column['kind']];
			$columns[] = ['name' => $column['name'], 'label' => [$this->plan['languages'][$this->default] => $column['label']], 'type' => $type] + (in_array($type, DataTablePage::textTypes, true) ? ['multilanguage' => in_array($column['kind'], ['text', 'textarea', 'richtext'], true)] : []);
		}
		$rows = [];
		foreach(array_keys(array_values($default)) as $i) {
			$values = [];
			foreach($node['columns'] as $c => $column) {
				$texts = [];
				foreach($objects as $code => $object) {
					$list = $this->get($object, $node['from']);
					$texts[$code] = is_array($list) ? $this->get(array_values($list)[$i] ?? null, $column['from']) : null;
				}
				$value = $texts[$this->default] ?? null;
				$type = $columns[$c]['type'];
				if(!empty($columns[$c]['multilanguage'])) $value = $this->mergeTexts(array_map(fn($t) => $this->cellText(is_scalar($t) ? (string) $t : ''), $texts)) ?: null;
				else if($type === 'checkbox') $value = (bool) $value ?: null;
				else if($type === 'number') $value = is_numeric($value) ? $value + 0 : null;
				if($value !== null && $value !== '') $values[$column['name']] = $value;
			}
			$rows[] = $values ?: (object) [];
		}
		return $this->createTable($node, $columns, $rows, $where);
	}

	protected function createTable(array $node, array $columns, array $rows, string $where): ?int {
		$page = (string) ($this->context['page']['slug'] ?? 'table');
		$name = $this->uniqueName($this->wire()->sanitizer->pageName("$page-" . str_replace('.', '-', $this->context['block'] ?? '') . "-{$node['name']}", true), $this->tableNames);
		$table = $this->wire()->pages->newPage(['template' => 'data_table', 'parent' => $this->website->container('data-tables'), 'name' => $name]);
		$table->of(false);
		$pageTitle = $this->context['page']['title'] ?? $page;
		$title = $this->decode((string) (is_array($pageTitle) ? ($pageTitle['rendered'] ?? $page) : $pageTitle)) . ': ' . $node['label'];
		$this->setTexts($table, 'title', [$this->default => $title]);
		$table->set('json_schema', $this->json(['columns' => $columns]));
		$table->set('json_data', $this->json(['rows' => $rows]));
		$this->activate($table);
		if(!$this->save($table, "$where (data table $name)")) return null;
		$this->count('data tables');
		return $table->id;
	}

	/** A table cell's text: line breaks kept, tags removed */
	protected function cellText(mixed $html): string {
		if(!is_scalar($html)) return '';
		$text = preg_replace('#<br\s*/?>#i', "\n", (string) $html);
		$text = preg_replace('#</(p|div|li)>#i', "\n", $text);
		return trim(html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5));
	}

	protected function hasTags(mixed $value): bool {
		$json = json_encode($value);
		return (bool) preg_match('#<(?!br)[a-z]#i', html_entity_decode((string) $json));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Globals                                                                            */
	/* ---------------------------------------------------------------------------------- */

	protected function createGlobals(): void {
		$container = $this->website->container('globals');
		$options = [];
		foreach(array_keys($this->languages) as $code) $options[$code] = is_array($this->scan['options'][$code] ?? null) ? $this->scan['options'][$code] : null;
		foreach($this->plan['globals'] as $name => $global) {
			$where = "global $name";
			$page = $this->wire()->pages->newPage(['template' => 'global', 'parent' => $container, 'name' => $name]);
			$page->of(false);
			$this->setTexts($page, 'title', [$this->default => $global['title']]);
			$page->set('json_schema', $this->json(['fields' => WordPressPlan::schemaFields($global['fields'])]));
			$this->activate($page);
			if(!$this->save($page, $where)) return;
			$this->context = ['page' => ['slug' => $name, 'title' => $global['title']], 'block' => ''];
			$values = $this->values($global['fields'], $options, $page, $where);
			$page->set('json_data', $values ? $this->json($values) : '');
			if(!$this->save($page, $where)) return;
			$this->count('globals');
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Menus                                                                              */
	/* ---------------------------------------------------------------------------------- */

	protected function createMenus(): void {
		// Menu item ID => its translation group, from WPML
		$tridOf = [];
		foreach((array) ($this->scan['translations']['post_nav_menu_item'] ?? []) as $group) {
			foreach((array) ($group['translations'] ?? []) as $info) $tridOf[(int) (is_array($info) ? $info['id'] : $info)] = (int) $group['trid'];
		}
		// Items of each language by translation group
		$byTrid = [];
		foreach($this->languages as $code => $language) {
			foreach((array) ($this->scan['menus'][$code] ?? []) as $menu) {
				$walk = function(array $items) use (&$walk, &$byTrid, $code, $tridOf) {
					foreach($items as $item) {
						$trid = $tridOf[(int) $item['id']] ?? -(int) $item['id'];
						$byTrid[$trid][$code] = $item;
						$walk((array) ($item['submenu'] ?? []));
					}
				};
				$walk((array) ($menu['items'] ?? []));
			}
		}
		$this->matchMenuTranslations($byTrid, $tridOf);
		$container = $this->website->container('menus');
		foreach((array) ($this->scan['menus'][$this->default] ?? []) as $menu) {
			$name = $this->wire()->sanitizer->pageName((string) $menu['slug'], true);
			$where = "menu $name";
			$page = $this->wire()->pages->newPage(['template' => 'menu', 'parent' => $container, 'name' => $name]);
			$page->of(false);
			$this->setTexts($page, 'title', [$this->default => $this->decode((string) ($menu['name'] ?? $name))]);
			$this->activate($page);
			if(!$this->save($page, $where)) return;
			if(!$this->createMenuItems($page, (array) ($menu['items'] ?? []), $byTrid, $tridOf, $where)) return;
			$this->menuPages[(string) $menu['slug']] = $page->id;
			$this->count('menus');
		}
		$this->createLanguageMenuItems($byTrid, $tridOf);
	}

	/**
	 * Menu items of other languages that WPML doesn't link to a default language item (menus
	 * translated on their own) are matched to one, level by level in the same menu: by the page
	 * or address they link to, and items without a link (submenu labels) by the links of their
	 * children. A matched item is a translation (its title in that language); the rest stay
	 * items of their language only.
	 */
	protected function matchMenuTranslations(array &$byTrid, array &$tridOf): void {
		$trid = fn(array $item) => $tridOf[(int) $item['id']] ?? -(int) $item['id'];
		$key = function(array $item, string $code): ?string {
			$href = trim((string) ($item['href'] ?? ''));
			if($href === '' || $href === '#' || $href === '/#') return null;
			$pageId = $this->pageOf($href, $code);
			return $pageId ? "page:$pageId" : 'url:' . $this->helper->localUrl($href);
		};
		$childKeys = function(array $item, string $code) use ($key): array {
			return array_values(array_filter(array_map(fn($child) => $key($child, $code), (array) ($item['submenu'] ?? []))));
		};
		$match = function(array $defaults, array $items, string $code) use (&$match, &$byTrid, &$tridOf, $trid, $key, $childKeys) {
			$used = [];
			$link = function(array $item, int $found) use (&$match, &$byTrid, &$tridOf, &$used, $defaults, $trid, $code) {
				$used[$found] = true;
				$default = $defaults[$found];
				$old = $trid($item);
				$new = $trid($default);
				if($old !== $new) {
					unset($byTrid[$old][$code]);
					if(empty($byTrid[$old])) unset($byTrid[$old]);
					$tridOf[(int) $item['id']] = $new;
					$byTrid[$new][$code] = $item;
				}
				$match((array) ($default['submenu'] ?? []), (array) ($item['submenu'] ?? []), $code);
			};
			$left = [];
			foreach($items as $item) {
				$found = null;
				// Linked by WPML
				foreach($defaults as $i => $default) {
					if(!isset($used[$i]) && $trid($default) === $trid($item)) { $found = $i; break; }
				}
				$itemKey = $key($item, $code);
				if($found === null && $itemKey !== null) {
					foreach($defaults as $i => $default) {
						if(!isset($used[$i]) && $key($default, $this->default) === $itemKey) { $found = $i; break; }
					}
				}
				if($found === null && $itemKey === null) {
					// A label: the default label with the most children in common
					$best = 0;
					$mine = $childKeys($item, $code);
					foreach($defaults as $i => $default) {
						if(isset($used[$i]) || $key($default, $this->default) !== null) continue;
						$common = count(array_intersect($mine, $childKeys($default, $this->default)));
						if($common > $best) { $best = $common; $found = $i; }
					}
				}
				if($found === null) { $left[] = $item; continue; }
				$link($item, $found);
			}
			// The same address in another language (a PDF per language: …_EN.pdf, …_DE.pdf): the
			// most similar address on the same host, once language codes are taken out
			foreach($left as $item) {
				$href = (string) ($item['href'] ?? '');
				if($key($item, $code) === null) continue;
				$best = 0;
				$found = null;
				foreach($defaults as $i => $default) {
					$other = (string) ($default['href'] ?? '');
					if(isset($used[$i]) || $key($default, $this->default) === null || parse_url($other, PHP_URL_HOST) !== parse_url($href, PHP_URL_HOST)) continue;
					similar_text($this->withoutLanguage($other), $this->withoutLanguage($href), $percent);
					if($percent >= 80 && $percent > $best) { $best = $percent; $found = $i; }
				}
				if($found !== null) $link($item, $found);
			}
		};
		$defaults = [];
		foreach((array) ($this->scan['menus'][$this->default] ?? []) as $menu) $defaults[(string) $menu['slug']] = (array) ($menu['items'] ?? []);
		foreach(array_keys($this->languages) as $code) {
			if($code === $this->default) continue;
			foreach((array) ($this->scan['menus'][$code] ?? []) as $menu) {
				$slug = (string) $menu['slug'];
				if(isset($defaults[$slug])) $match($defaults[$slug], (array) ($menu['items'] ?? []), $code);
			}
		}
	}

	/** An address in lowercase without language codes (en, en-us, de, de_de, swe…) */
	protected function withoutLanguage(string $url): string {
		$tokens = [];
		foreach($this->scan['languages'] as $language) {
			$tokens[] = strtolower((string) $language['code']);
			$locale = strtolower((string) ($language['locale'] ?? ''));
			if($locale !== '') array_push($tokens, $locale, str_replace('_', '-', $locale), ...explode('_', $locale));
			$english = strtolower((string) ($language['english_name'] ?? ''));
			if(strlen($english) >= 3) $tokens[] = substr($english, 0, 3);
		}
		$tokens = array_unique(array_filter($tokens));
		usort($tokens, fn($a, $b) => strlen($b) <=> strlen($a));
		$pattern = '~(?<=[/_.=-])(' . implode('|', array_map(fn($t) => preg_quote($t, '~'), $tokens)) . ')(?=[/_.?&#-]|$)~';
		return (string) preg_replace($pattern, '', strtolower($url));
	}

	/** @var array<string, int> Menu slug => menu page ID */
	protected array $menuPages = [];

	/** @var array<int, int> WordPress menu item ID (any language) => menu item page ID */
	protected array $menuItemIds = [];

	/**
	 * Items of other languages that aren't translations of a default language item (WPML menus
	 * translated on their own): added to the same menu, active only in their language. Needs the
	 * default_inactive field on menu_item (else they'd show in the default language): without it
	 * they are left out, with a warning.
	 */
	protected function createLanguageMenuItems(array $byTrid, array $tridOf): void {
		$canHide = (bool) $this->wire()->templates->get('menu_item')?->hasField(Websites::defaultInactiveField);
		$left = 0;
		foreach($this->languages as $code => $language) {
			if($language->isDefault()) continue;
			foreach((array) ($this->scan['menus'][$code] ?? []) as $menu) {
				$menuId = $this->menuPages[(string) $menu['slug']] ?? null;
				$walk = function(array $items, int $parentId) use (&$walk, &$left, $code, $language, $canHide, $byTrid, $tridOf, $menu) {
					$names = [];
					foreach($items as $item) {
						$trid = $tridOf[(int) $item['id']] ?? -(int) $item['id'];
						if(isset($byTrid[$trid][$this->default])) {
							// A translation of a default item: already there, its children may not be
							$walk((array) ($item['submenu'] ?? []), $this->menuItemIds[(int) $item['id']] ?? $parentId);
							continue;
						}
						if(!$canHide || !$parentId) {
							$left++;
							continue;
						}
						$parent = $this->wire()->pages->get($parentId);
						foreach($parent->children('include=all') as $child) $names[$child->name] = true;
						$title = $this->decode((string) ($item['title'] ?? ''));
						$name = $this->uniqueName($this->wire()->sanitizer->pageName("$title-$code", true) ?: "item-$code", $names);
						$page = $this->wire()->pages->newPage(['template' => 'menu_item', 'parent' => $parent, 'name' => $name]);
						$page->of(false);
						$this->setTexts($page, 'title', [$this->default => $title, $code => $title]);
						$href = (string) ($item['href'] ?? '');
						$pageId = $href !== '' ? $this->pageOf($href, $code) : null;
						$page->set('link_page', $pageId);
						$this->setTexts($page, 'link_url', $pageId ? [] : [$this->default => $href, $code => $href]);
						$page->set('new_tab', ($item['target'] ?? '') === '_blank' ? 1 : 0);
						$page->set(Websites::defaultInactiveField, 1);
						foreach($this->languages as $other) if(!$other->isDefault()) $page->set("status$other->id", $other->id === $language->id ? 1 : 0);
						if(!$this->save($page, "menu {$menu['slug']}/$name")) return;
						$this->menuItemIds[(int) $item['id']] = $page->id;
						$this->count("menu items ($code only)");
						$walk((array) ($item['submenu'] ?? []), $page->id);
					}
				};
				$walk((array) ($menu['items'] ?? []), (int) $menuId);
			}
		}
		if($left) $this->warnings[] = "menus: $left item" . ($left === 1 ? '' : 's') . " only in other languages (WPML menus translated on their own) left out: menu items can't be inactive in the default language yet (add the default_inactive field to the menu_item template)";
	}

	protected function createMenuItems(Page $parent, array $items, array $byTrid, array $tridOf, string $where): bool {
		$names = [];
		foreach($items as $item) {
			$trid = $tridOf[(int) $item['id']] ?? -(int) $item['id'];
			$translations = $byTrid[$trid] ?? [$this->default => $item];
			$title = $this->decode((string) ($item['title'] ?? ''));
			$name = $this->uniqueName($this->wire()->sanitizer->pageName($title, true) ?: 'item', $names);
			$itemWhere = "$where/$name";
			$page = $this->wire()->pages->newPage(['template' => 'menu_item', 'parent' => $parent, 'name' => $name]);
			$page->of(false);
			$titles = [];
			foreach($translations as $code => $other) $titles[$code] = $this->decode((string) ($other['title'] ?? ''));
			$this->setTexts($page, 'title', $titles);
			$href = (string) ($item['href'] ?? '');
			$pageId = $href !== '' ? $this->pageOf($href, $this->default) : null;
			$page->set('link_page', $pageId);
			$page->set('new_tab', ($item['target'] ?? '') === '_blank' ? 1 : 0);
			// Its address in each language (link_url is translatable); none when it links to a page
			$hrefs = [];
			foreach($translations as $code => $other) $hrefs[$code] = (string) ($other['href'] ?? '');
			$this->setTexts($page, 'link_url', $pageId ? [] : $hrefs + [$this->default => $href]);
			foreach($this->languages as $code => $language) {
				if($language->isDefault()) continue;
				$page->set("status$language->id", isset($translations[$code]) ? 1 : 0);
				if($pageId && isset($hrefs[$code]) && $this->pageOf($hrefs[$code], $code) !== $pageId) {
					$this->warnings[] = "$itemWhere: links to a page, but to {$hrefs[$code]} in $code: kept the page (a menu item's page is the same in every language)";
				}
			}
			if(!$this->save($page, $itemWhere)) return false;
			foreach($translations as $other) $this->menuItemIds[(int) $other['id']] = $page->id;
			$children = (array) ($item['submenu'] ?? []);
			if(count($children) && !$this->createMenuItems($page, $children, $byTrid, $tridOf, $itemWhere)) return false;
		}
		return true;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Files                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/** ACF image/file values as [{ url, alt }]: a URL, an array with url, an attachment ID, a list of those */
	protected function fileList(mixed $value): array {
		if($value === null || $value === false || $value === '' || $value === []) return [];
		$list = is_array($value) && array_is_list($value) ? $value : [$value];
		$out = [];
		foreach($list as $file) {
			if(is_string($file) && $file !== '') $out[] = ['url' => $file, 'alt' => null];
			else if(is_array($file) && !empty($file['url'])) $out[] = ['url' => (string) $file['url'], 'alt' => $file['alt'] ?? null];
			else if(is_int($file) || ctype_digit((string) $file)) $this->skippedFiles['an attachment ID instead of a URL (set the ACF field to return the URL)'] = ($this->skippedFiles['an attachment ID instead of a URL (set the ACF field to return the URL)'] ?? 0) + 1;
		}
		return $out;
	}

	/**
	 * Add files to a file field (downloaded once); their descriptions from the node's `alt`
	 *
	 * @return string[] Basenames added
	 */
	protected function addFiles(Page $page, string $fieldName, array $list, array $objects, array $node, string $where): array {
		$files = $page->getUnformatted($fieldName);
		$field = $this->wire()->fields->get($fieldName);
		if(!$files instanceof Pagefiles || !$field) return [];
		if($page->template->fieldgroup->hasFieldContext($field)) $field = $page->template->fieldgroup->getFieldContext($field);
		$allowed = Websites::splitNames(strtolower((string) $field->get('extensions')));
		$out = [];
		foreach($list as $file) {
			$url = $file['url'];
			if(!$this->isUpload($url)) {
				$this->skippedFiles["not on the WordPress site (a file field can't hold an address), e.g. $url"] = ($this->skippedFiles["not on the WordPress site (a file field can't hold an address), e.g. $url"] ?? 0) + 1;
				continue;
			}
			$ext = strtolower(pathinfo((string) parse_url($url, PHP_URL_PATH), PATHINFO_EXTENSION));
			if(count($allowed) && !in_array($ext, $allowed, true)) {
				$reason = ".$ext isn't allowed in the $fieldName field (" . implode(' ', $allowed) . ')';
				$this->skippedFiles[$reason] = ($this->skippedFiles[$reason] ?? 0) + 1;
				continue;
			}
			$local = $this->download($url, $where);
			if($local === null) continue;
			try {
				// The same file twice in one block: added once
				$existing = $this->existingFile($files, $local);
				if($existing) {
					$out[] = $existing->basename;
					continue;
				}
				$files->add($local);
				$added = $files->last();
				$this->describe($added, $file, $objects, $node);
				$page->save($fieldName);
				$out[] = $added->basename;
				$this->count('files');
			} catch(\Throwable $e) {
				$this->warnings[] = "$where: $url could not be added (" . $e->getMessage() . ')';
			}
		}
		return $out;
	}

	protected function existingFile(Pagefiles $files, string $local): ?Pagefile {
		$size = filesize($local);
		$name = strtolower($this->wire()->sanitizer->filename(basename($local), true));
		foreach($files as $file) {
			if((int) $file->filesize === (int) $size && strtolower($file->basename) === $name) return $file;
		}
		return null;
	}

	/** A file's description: its alt text (ACF array) or the node's `alt` field, per language */
	protected function describe(Pagefile $file, array $source, array $objects, array $node): void {
		$texts = [];
		if(!empty($node['alt'])) {
			foreach($objects as $code => $object) $texts[$code] = (string) ($this->get($object, $node['alt']) ?? '');
		} else if(is_string($source['alt'] ?? null)) {
			$texts[$this->default] = $source['alt'];
		}
		foreach($texts as $code => $text) {
			if($text === '' || !isset($this->languages[$code])) continue;
			$language = $this->languages[$code];
			if($language->isDefault()) $file->description = $text;
			else if($text !== ($texts[$this->default] ?? null)) $file->description($language, $text);
		}
	}

	/** Is a URL a file of the WordPress site (its uploads)? */
	protected function isUpload(string $url): bool {
		$host = parse_url($this->scan['url'], PHP_URL_HOST);
		return parse_url($url, PHP_URL_HOST) === $host && str_contains($url, '/wp-content/uploads/');
	}

	/** Download a file once into the work folder; its local path, or null */
	protected function download(string $url, string $where): ?string {
		if(isset($this->downloaded[$url])) return $this->downloaded[$url];
		$name = $this->wire()->sanitizer->filename(basename((string) parse_url($url, PHP_URL_PATH)), true) ?: 'file';
		$dir = $this->filesDir . md5($url) . '/';
		$path = $dir . $name;
		if(!is_file($path)) {
			$this->wire()->files->mkdir($dir, true);
			try {
				$this->client->download($url, $path);
			} catch(WireException $e) {
				$this->warnings[] = "$where: " . $e->getMessage();
				return null;
			}
		}
		return $this->downloaded[$url] = $path;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/** A value at a path of keys in arrays, or null */
	protected function get(mixed $object, array $path): mixed {
		foreach($path as $key) {
			if(!is_array($object)) return null;
			$object = $object[$key] ?? null;
		}
		return $object;
	}

	/** Texts of an instance at a path in each language's item */
	protected function texts(array $instance, array $path): array {
		$out = [];
		foreach($instance as $code => $item) {
			$text = $this->get($item, $path);
			$out[$code] = is_scalar($text) ? (string) $text : '';
		}
		if(!isset($out[$this->default])) $out[$this->default] = (string) reset($out);
		return $out;
	}

	/** A text node's value in each language (code => text) */
	protected function nodeTexts(array $node, array $objects): array {
		$out = [];
		foreach($objects as $code => $object) {
			$text = $this->get($object, $node['from']);
			$text = is_scalar($text) ? (string) $text : '';
			if($text !== '' && $this->isUploadLink($text)) $this->uploadLinks += substr_count($text, '/wp-content/uploads/');
			$out[$code] = $text;
		}
		return $out;
	}

	protected function isUploadLink(string $text): bool {
		return str_contains($text, '/wp-content/uploads/') && (str_contains($text, 'href=') || str_contains($text, 'src='));
	}

	/**
	 * Texts by WordPress language as stored block text: { language name: text }; the default's
	 * always, another language's when it differs (blank inherits the default's)
	 */
	protected function mergeTexts(array $texts): array {
		$out = [];
		$default = (string) ($texts[$this->default] ?? '');
		foreach($this->plan['languages'] as $code => $name) {
			$text = (string) ($texts[$code] ?? '');
			if($text === '' || ($code !== $this->default && $text === $default)) continue;
			$out[$name] = $text;
		}
		return $out;
	}

	/** Set a text field of a page in each language (code => text), blank when equal to the default */
	protected function setTexts(Page $page, string $fieldName, array $texts): void {
		if(!$page->template->hasField($fieldName)) return;
		$field = $this->wire()->fields->get($fieldName);
		$default = (string) ($texts[$this->default] ?? '');
		if(!$field->type instanceof FieldtypeLanguageInterface) {
			$page->set($fieldName, $default);
			return;
		}
		foreach($this->languages as $code => $language) {
			$text = $language->isDefault() ? $default : (string) ($texts[$code] ?? '');
			if(!$language->isDefault() && $text === $default) $text = '';
			$page->setLanguageValue($language, $fieldName, $text);
		}
	}

	/** The page of this website a WordPress link points to, or null */
	protected function pageOf(string $url, string $code): ?int {
		if($url === '' || str_starts_with($url, '#') || str_starts_with($url, 'mailto:') || str_starts_with($url, 'tel:')) return null;
		$host = parse_url($url, PHP_URL_HOST);
		if($host !== null) {
			$siteHost = parse_url($this->scan['url'], PHP_URL_HOST);
			if($host !== $siteHost) return null;
		}
		if(parse_url($url, PHP_URL_QUERY) !== null || parse_url($url, PHP_URL_FRAGMENT) !== null) return null;
		return $this->paths[$this->wpPath($url, $code)] ?? null;
	}

	/** A WordPress page link as a path without the site's base and the language prefix: /about-us/ */
	protected function wpPath(string $url, string $code): string {
		$path = (string) parse_url($url, PHP_URL_PATH);
		$base = rtrim((string) parse_url(preg_replace('#/wp-json/?$#', '', rtrim($this->scan['url'], '/')), PHP_URL_PATH), '/');
		if($base !== '' && str_starts_with($path, "$base/")) $path = substr($path, strlen($base));
		foreach($this->scan['languages'] as $language) {
			$prefix = rtrim((string) ($language['url_prefix'] ?? ''), '/');
			if($prefix !== '' && ($path === $prefix || str_starts_with($path, "$prefix/"))) {
				$path = substr($path, strlen($prefix));
				break;
			}
		}
		$path = '/' . trim($path, '/') . '/';
		return $path === '//' ? '/' : $path;
	}

	/** WordPress post IDs in a post_object / relationship value */
	protected function ids(mixed $value): array {
		if($value === null || $value === false || $value === '') return [];
		$list = is_array($value) && array_is_list($value) ? $value : [$value];
		return array_values(array_filter(array_map(fn($v) => is_array($v) ? (int) ($v['ID'] ?? $v['id'] ?? 0) : (int) $v, $list)));
	}

	/** A timestamp from an ACF date value in its return format */
	protected function time(mixed $value, string $format): ?int {
		if(!is_scalar($value) || (string) $value === '') return null;
		if($format !== '') {
			$date = \DateTime::createFromFormat($format, (string) $value);
			if($date) return $date->getTimestamp();
		}
		return strtotime((string) $value) ?: null;
	}

	protected function decode(string $text): string {
		return html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
	}

	protected function uniqueName(string $name, array &$used, string $glue = '-'): string {
		$name = $name !== '' ? $name : 'item';
		$base = $name;
		for($n = 2; isset($used[$name]); $n++) $name = "$base$glue$n";
		$used[$name] = true;
		return $name;
	}

	/** Active in every language of the website */
	protected function activate(Page $page): void {
		foreach($this->languages as $language) if(!$language->isDefault()) $page->set("status$language->id", 1);
	}

	protected function json(array $data): string {
		return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
	}

	protected function count(string $what): void {
		$this->counts[$what] = ($this->counts[$what] ?? 0) + 1;
	}

	protected function save(Page $page, string $where, string $field = ''): bool {
		try {
			$field === '' ? $this->wire()->pages->save($page) : $page->save($field);
			return true;
		} catch(WebsiteRuleException $e) {
			$this->fail($where, $e);
		} catch(WireException $e) {
			$this->errors[$where] = $e->getMessage();
		}
		return false;
	}

	protected function fail(string $where, WebsiteRuleException $e): void {
		$errors = $e->errors ?: ['' => $e->getMessage()];
		foreach($errors as $key => $error) $this->errors[$key === '' ? $where : "$where.$key"] = (string) $error;
	}
}
