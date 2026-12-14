<?php namespace ProcessWire;

/**
 * WordPressPlan: turns a scan of a WordPress site (WordPressScan) into a migration plan, by
 * rules, adjusted by an optional decisions file
 *
 * The plan says what the website will be made of; WordPressMigrator carries it out. It holds
 * structure only, no content: block types and their fields, which ACF fields feed which block,
 * collections, documents, globals and what is skipped. Each converted field ("node") records
 * where its value comes from in the ACF data (`from`, a path of keys).
 *
 * Rules (each can be changed in the decisions file, see API.md):
 *
 * - Each ACF group at the top of a page template's field group is a block (`seo` is the page's
 *   SEO). Block types are named after the ACF field and shared by the templates that use it.
 * - Templates whose content is one rich text (plus titles and links) are documents.
 * - Custom post types (and posts) are collections, with document-like items (title, summary,
 *   body, pdf) when their fields are one rich text and one file.
 * - Every options page group a site administrator can see is a global.
 * - ACF links are `button` field groups; ACF tables and repeaters inside repeaters are data
 *   tables; a repeater whose rows hold a repeater is a collection.
 * - WordPress's own sample page and post are skipped.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class WordPressPlan extends Wire {

	/** ACF types that are layout only */
	const layoutTypes = ['tab', 'message', 'accordion'];

	/** ACF types with options */
	const optionTypes = ['select', 'radio', 'button_group', 'checkbox'];

	/** WordPress's defaults on a new site */
	const samplePages = ['sample-page'];
	const samplePosts = ['hello-world'];

	/** Fields a collection item can't use (core CMS fields) */
	const reservedFields = ['json_data', 'json_schema', 'blocks', 'templates', 'websites', 'languages', 'columns', 'block'];

	protected array $scan;
	protected array $decisions;
	protected ?WebsitePage $website;

	protected string $default = '';

	/** @var string[] WordPress language codes, the default first */
	protected array $codes = [];

	protected array $plan = [];
	protected array $warnings = [];
	protected array $errors = [];

	/** @var array Questions for whoever decides: { path, question, proposal } */
	protected array $flags = [];

	/** @var array<string, array> Block types being built: name => { title, fields, templates } */
	protected array $blockTypes = [];

	/** @var array<string, array> Collections: name => { … } */
	protected array $collections = [];

	/** @var array<string, bool> Links and addresses that differ per language somewhere: "{block type}|{path}" */
	protected array $varies = [];

	/** First pass: only collects $varies */
	protected bool $prepass = false;

	/** The block type or global being converted, for $varies */
	protected string $currentType = '';

	/** @var array<string, string> Field kind of existing ProcessWire fields (CollectionFields), by name */
	protected array $fieldKinds = [];

	/**
	 * @param array $scan WordPressScan::run()
	 * @param array $decisions The decisions file, decoded (see API.md)
	 * @param WebsitePage|null $website The target website (for checks); null: no checks
	 */
	public function __construct(array $scan, array $decisions = [], ?WebsitePage $website = null) {
		parent::__construct();
		$this->scan = $scan;
		$this->decisions = $decisions;
		$this->website = $website;
		$this->default = (string) $scan['defaultLanguage'];
		$this->codes = [$this->default];
		foreach($scan['languages'] as $language) {
			$code = (string) $language['code'];
			if($code !== $this->default) $this->codes[] = $code;
		}
	}

	/**
	 * Build the plan
	 *
	 * @return array { version, url, languages, defaultLanguage, website, pageTemplates, blockTypes, collections, globals, documents, skip, flags, warnings, errors }
	 */
	public function build(): array {
		$this->plan = [
			'version' => 1,
			'url' => $this->scan['url'],
			'scanned' => $this->scan['fetched'] ?? null,
			'website' => $this->website?->name,
			'defaultLanguage' => $this->default,
			'languages' => $this->languages(),
			'pageTemplates' => [],
			'blockTypes' => [],
			'collections' => [],
			'globals' => [],
			'skip' => ['pages' => [], 'posts' => []],
		];
		// Two passes over the pages: an address (ACF url field) that differs per language on one page
		// is translatable text in every block of its type, so a block type has one schema
		$state = [$this->plan, $this->warnings, $this->flags, $this->collections];
		$this->prepass = true;
		$this->pageTemplates();
		$this->prepass = false;
		[$this->plan, $this->warnings, $this->flags, $this->collections] = $state;
		$this->blockTypes = [];
		$this->pageTemplates();
		$this->postTypes();
		$this->globals();
		$this->plan['blockTypes'] = $this->blockTypes;
		$this->plan['collections'] = $this->collections;
		$this->plan['flags'] = $this->flags;
		$this->plan['warnings'] = $this->warnings;
		$this->plan['errors'] = $this->errors;
		$this->check();
		$this->plan['errors'] = $this->errors;
		return $this->plan;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Languages                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * WordPress language code => ProcessWire language name, the default first. The default
	 * language is the website's default (its first language), else ProcessWire's.
	 */
	protected function languages(): array {
		$map = [];
		$languages = $this->wire()->languages;
		$chosen = (array) ($this->decisions['languages'] ?? []);
		$websiteDefault = $this->website ? ($this->website->languageNames()[0] ?? null) : null;
		foreach($this->codes as $code) {
			$name = (string) ($chosen[$code] ?? ($code === $this->default ? ($websiteDefault ?: ($languages ? $languages->getDefault()->name : 'default')) : $code));
			$language = $languages ? $languages->get($name) : null;
			if(!$language instanceof Language || !$language->id) {
				$this->errors["languages.$code"] = "ProcessWire has no language \"$name\" for WordPress's \"$code\": add it (Setup → Languages, name \"$name\"), then run the migrations (language alternate fields), or map it in the decisions file (\"languages\": { \"$code\": \"…\" })";
			}
			$map[$code] = $name;
		}
		return $map;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Pages and block types                                                              */
	/* ---------------------------------------------------------------------------------- */

	protected function pageTemplates(): array {
		// Field groups by page template ('default' = WordPress's default template, '' in the API)
		$groupsByTemplate = [];
		foreach($this->scan['fieldGroups'] as $group) {
			if(isset($group['active']) && !$group['active']) continue;
			foreach($this->locationValues($group, 'page_template') as $template) $groupsByTemplate[$template][] = $group;
		}
		foreach($groupsByTemplate as &$groups) usort($groups, fn($a, $b) => (int) $a['menu_order'] <=> (int) $b['menu_order']);
		unset($groups);

		// Pages per template, with their translations
		$pageGroups = $this->translationGroups('post_page', $this->scan['pages']);
		$byTemplate = [];
		foreach($pageGroups as $instance) {
			$page = $this->primary($instance);
			$slug = (string) $page['slug'];
			if($this->skipped("page:$slug")) {
				$this->plan['skip']['pages'][] = $slug;
				continue;
			}
			if(in_array($slug, self::samplePages, true) && !$this->kept("page:$slug")) {
				$this->plan['skip']['pages'][] = $slug;
				$this->warnings[] = "page $slug: WordPress's sample page, skipped (keep it with \"keep\": [\"page:$slug\"])";
				continue;
			}
			$template = (string) ($page['template'] ?? '') ?: 'default';
			$byTemplate[$template][] = $instance;
		}

		$documentTemplates = isset($this->decisions['documents']['templates']) ? (array) $this->decisions['documents']['templates'] : null;
		foreach($byTemplate as $template => $instances) {
			$where = "template $template";
			if($this->skipped("template:$template")) {
				foreach($instances as $instance) $this->plan['skip']['pages'][] = (string) $this->primary($instance)['slug'];
				continue;
			}
			$groups = $groupsByTemplate[$template] ?? [];
			if(!count($groups)) $this->warnings[] = "$where: no ACF field group, pages get only their title";
			$fields = [];
			foreach($groups as $group) foreach((array) $group['fields'] as $field) $fields[] = $field;

			// Samples: the ACF values of each page of this template, per language
			$samples = array_map(fn($instance) => array_map(fn($page) => is_array($page) ? ($page['acf'] ?? null) : null, $instance), $instances);
			$entry = ['pages' => count($instances), 'seo' => null, 'blocks' => [], 'kind' => 'blocks'];

			$content = [];
			foreach($fields as $field) {
				$name = (string) ($field['name'] ?? '');
				if($name === '' || in_array($field['type'], self::layoutTypes, true)) continue;
				if($name === 'seo' && $field['type'] === 'group') {
					$entry['seo'] = ['title' => ['seo', 'title'], 'description' => ['seo', 'description']];
					continue;
				}
				if($this->skipped("field:$template.$name")) {
					$entry['skipped'][] = $name;
					continue;
				}
				$content[] = $field;
			}

			$isDocument = $documentTemplates !== null ? in_array($template, $documentTemplates, true) : $this->looksLikeDocument($content);
			if($isDocument) {
				$entry['kind'] = 'document';
				$entry['document'] = $this->documentMap($content, $where);
				if($documentTemplates === null) $this->flags[] = ['path' => "documents.templates", 'question' => "Template \"$template\" (" . count($instances) . " pages) is one rich text: documents?", 'proposal' => 'documents'];
				$this->plan['pageTemplates'][$template] = $entry;
				continue;
			}

			foreach($content as $field) {
				$name = (string) $field['name'];
				$childSamples = $this->childSamples($samples, $name);
				$typeName = $this->blockTypeName($template, $name);
				$this->currentType = $typeName;
				if($field['type'] === 'group' || $field['type'] === 'clone') {
					$nodes = $this->convert((array) $field['sub_fields'], $childSamples, [], 0, "$template.$name", 'block');
				} else {
					// A field on its own at the top: a block with that one field
					$nodes = $this->convert([$field], $samples, [], 0, "$template.$name", 'block');
				}
				$typeName = $this->addBlockType($typeName, (string) ($field['label'] ?: $name), $nodes, $template, "$template.$name");
				$entry['blocks'][] = ['from' => [$name], 'type' => $typeName, 'whole' => !($field['type'] === 'group' || $field['type'] === 'clone')];
			}
			$this->plan['pageTemplates'][$template] = $entry;
		}
		return $this->plan['pageTemplates'];
	}

	/** A page template is a document when its content is one rich text and otherwise only text and links */
	protected function looksLikeDocument(array $fields): bool {
		$richtext = 0;
		$walk = function(array $fields) use (&$walk, &$richtext): bool {
			foreach($fields as $field) {
				$type = (string) ($field['type'] ?? '');
				if(in_array($type, self::layoutTypes, true)) continue;
				if($type === 'group' || $type === 'clone') { if(!$walk((array) $field['sub_fields'])) return false; continue; }
				if($type === 'wysiwyg') { $richtext++; continue; }
				if(!in_array($type, ['text', 'link'], true)) return false;
			}
			return true;
		};
		return $walk($fields) && $richtext === 1;
	}

	/** Where a document's body comes from, and which other values are left out */
	protected function documentMap(array $fields, string $where): array {
		$out = ['body' => null, 'dropped' => []];
		$walk = function(array $fields, array $path) use (&$walk, &$out) {
			foreach($fields as $field) {
				$name = (string) ($field['name'] ?? '');
				if($name === '' || in_array($field['type'], self::layoutTypes, true)) continue;
				if($field['type'] === 'group' || $field['type'] === 'clone') { $walk((array) $field['sub_fields'], [...$path, $name]); continue; }
				if($field['type'] === 'wysiwyg') $out['body'] = [...$path, $name];
				else $out['dropped'][] = implode('.', [...$path, $name]);
			}
		};
		$walk($fields, []);
		if(count($out['dropped'])) $this->warnings[] = "$where: documents keep their title and rich text; left out: " . implode(', ', $out['dropped']) . ' (titles equal to the page title, back links)';
		return $out;
	}

	/** Block type name for a template's field: the decisions' ("template.field" or "field"), else the field's */
	protected function blockTypeName(string $template, string $field): string {
		$chosen = $this->decisions['blockTypes']["$template.$field"] ?? $this->decisions['blockTypes'][$field] ?? null;
		$name = is_string($chosen) ? $chosen : (is_array($chosen) && isset($chosen['name']) ? (string) $chosen['name'] : $field);
		return $this->pwName($name);
	}

	/**
	 * Add a block type, or merge the fields into the one of that name. Fields of the same name
	 * and kind are merged (repeaters recursively); a different kind makes a block type of its
	 * own, "{name}_{template}".
	 *
	 * @return string The block type's name
	 */
	protected function addBlockType(string $name, string $title, array $nodes, string $template, string $where): string {
		$chosen = $this->decisions['blockTypes'][$name] ?? null;
		if(is_array($chosen) && isset($chosen['title'])) $title = (string) $chosen['title'];
		$nodes = $this->applyLabels($name, $nodes);
		if(!isset($this->blockTypes[$name])) {
			$this->blockTypes[$name] = ['title' => $title, 'fields' => $nodes, 'templates' => [$template]];
			return $name;
		}
		// The block type of that name, else one of its variants made before ("{name}_{template}")
		foreach([$name, ...($this->blockTypes[$name]['variants'] ?? [])] as $candidate) {
			$merged = $this->mergeNodes($this->blockTypes[$candidate]['fields'], $nodes);
			if($merged === null) continue;
			$this->blockTypes[$candidate]['fields'] = $merged;
			$this->blockTypes[$candidate]['templates'][] = $template;
			return $candidate;
		}
		$other = $this->pwName("{$name}_$template");
		$this->warnings[] = "$where: fields differ in kind from block type \"$name\", made block type \"$other\" (or name it in the decisions file: \"blockTypes\": { \"$template.{$this->lastSegment($where)}\": \"…\" })";
		$this->blockTypes[$other] = ['title' => "$title ($template)", 'fields' => $nodes, 'templates' => [$template]];
		$this->blockTypes[$name]['variants'][] = $other;
		return $other;
	}

	/** Two field lists merged by name, or null when a name has two kinds */
	protected function mergeNodes(array $a, array $b): ?array {
		$byName = [];
		foreach($a as $i => $node) $byName[$node['name']] = $i;
		foreach($b as $node) {
			if(!isset($byName[$node['name']])) {
				$a[] = $node;
				$byName[$node['name']] = count($a) - 1;
				continue;
			}
			$existing = $a[$byName[$node['name']]];
			if($existing['kind'] !== $node['kind'] || ($existing['from'] ?? null) !== ($node['from'] ?? null)) return null;
			if($node['kind'] === 'repeater') {
				$sub = $this->mergeNodes($existing['fields'], $node['fields']);
				if($sub === null) return null;
				$a[$byName[$node['name']]]['fields'] = $sub;
			}
		}
		return $a;
	}

	protected function applyLabels(string $type, array $nodes): array {
		foreach($nodes as $i => $node) {
			$label = $this->decisions['labels']["$type.{$node['name']}"] ?? null;
			if(is_string($label)) $nodes[$i]['label'] = $label;
		}
		return $nodes;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Field conversion                                                                   */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * ACF field definitions as nodes: block field definitions plus where each value comes from
	 *
	 * @param array $fields ACF field definitions of one level
	 * @param array $samples Values of this level: list of instances, each language => object
	 * @param array $path Keys from the level's object to these fields (groups are flattened)
	 * @param int $depth 0: a block's or item's fields; 1: a repeater's
	 * @param string $where For messages: "template.block.field"
	 * @param string $context 'block' (block types, globals) or 'item' (collection items: real fields)
	 * @param string $prefix Name prefix of flattened groups
	 * @param string $labelPrefix
	 * @return array
	 */
	protected function convert(array $fields, array $samples, array $path, int $depth, string $where, string $context, string $prefix = '', string $labelPrefix = ''): array {
		$nodes = [];
		foreach($fields as $field) {
			$acfName = (string) ($field['name'] ?? '');
			$type = (string) ($field['type'] ?? '');
			if($acfName === '' || in_array($type, self::layoutTypes, true)) continue;
			$at = "$where.$acfName";
			if($this->skipped("field:$at")) continue;
			$from = [...$path, $acfName];
			$values = $this->childSamples($samples, $acfName, $path);
			$name = $this->pwName($prefix . $acfName);
			$label = $labelPrefix . ((string) ($field['label'] ?? '') ?: $acfName);
			$node = ['name' => $name, 'label' => $label, 'from' => $from, 'acf' => $type];
			// ACF's instructions → the field's description (shown under its label, or in a switch's card)
			$instructions = trim(strip_tags((string) ($field['instructions'] ?? '')));
			if($instructions !== '') $node['description'] = $instructions;
			$sample = $this->sample($values);
			if($sample !== null) $node['sample'] = $sample;

			switch($type) {
				case 'group':
				case 'clone':
					// Field groups of a block are FieldsetPage fields, made in the admin: flattened instead
					array_push($nodes, ...$this->convert((array) $field['sub_fields'], $samples, $from, $depth, $at, $context, "{$prefix}{$acfName}_", "$label: "));
					continue 2;

				case 'text':
				case 'textarea':
				case 'wysiwyg':
					$node['kind'] = ['text' => 'text', 'textarea' => 'textarea', 'wysiwyg' => 'richtext'][$type];
					$node['multilanguage'] = true;
					break;

				case 'email':
					$node['kind'] = 'email';
					break;

				case 'url':
				case 'oembed':
					// Addresses that differ per language are translatable text
					if($this->varies($at, $values)) {
						$node['kind'] = 'text';
						$node['multilanguage'] = true;
						$node['notes'] = 'An address (one per language)';
					} else {
						$node['kind'] = 'url';
					}
					break;

				case 'number':
				case 'range':
					$node['kind'] = 'decimal';
					break;

				case 'true_false':
					$node['kind'] = 'toggle';
					break;

				case 'select':
				case 'radio':
				case 'button_group':
				case 'checkbox':
					$choices = (array) ($field['choices'] ?? []);
					if(!count($choices)) {
						$node['kind'] = 'text';
						$node['multilanguage'] = false;
						break;
					}
					$node['kind'] = 'options';
					$node['options'] = array_map(fn($value, $title) => ['value' => (string) $value, 'title' => (string) $title], array_keys($choices), $choices);
					$node['multiple'] = $type === 'checkbox' || !empty($field['multiple']);
					break;

				case 'date_picker':
				case 'date_time_picker':
				case 'time_picker':
					$node['kind'] = 'datetime';
					$node['format'] = (string) ($field['return_format'] ?? '');
					break;

				case 'color_picker':
					$node['kind'] = 'text';
					$node['multilanguage'] = false;
					break;

				case 'link':
					// The button group: label and address per language, a page, new tab
					$node['kind'] = 'group';
					$node['field'] = 'button';
					break;

				case 'image':
				case 'gallery':
					$node['kind'] = 'image';
					$node['maxFiles'] = $type === 'image' ? 1 : 0;
					break;

				case 'file':
					$node['kind'] = 'file';
					$node['maxFiles'] = 1;
					$node['pdf'] = str_contains(strtolower((string) ($field['mime_types'] ?? '')), 'pdf') || str_contains($acfName, 'pdf');
					break;

				case 'post_object':
				case 'page_link':
				case 'relationship':
					$node['kind'] = 'page';
					$node['multiple'] = $type === 'relationship' || !empty($field['multiple']);
					break;

				case 'table':
					if($context === 'item') {
						$this->warnings[] = "$at: a table in a collection item, skipped";
						continue 2;
					}
					$node['kind'] = 'datatable';
					$node['table'] = 'acf';
					break;

				case 'repeater':
					$node = $this->convertRepeater($field, $node, $values, $depth, $at, $context);
					if($node === null) continue 2;
					break;

				default:
					$this->warnings[] = "$at: ACF $type fields aren't migrated, skipped";
					continue 2;
			}
			$nodes[] = $node;
		}
		return $this->mergeAlts($nodes);
	}

	/**
	 * A repeater: a repeater (top level), a data table (in a repeater) or a collection (its rows
	 * hold a repeater, or the decisions say so)
	 */
	protected function convertRepeater(array $field, array $node, array $values, int $depth, string $at, string $context): ?array {
		$rowSamples = $this->rowSamples($values);
		$subFields = (array) $field['sub_fields'];
		$hasRepeater = count(array_filter($subFields, fn($f) => ($f['type'] ?? '') === 'repeater')) > 0;
		$decision = $this->decisions['collections'][$at] ?? null;

		// A collection of its own: the rows are items, the block refers to them
		if($context === 'block' && $depth === 0 && ($decision !== null ? $decision !== false : $hasRepeater)) {
			$chosen = is_array($decision) ? $decision : [];
			$name = $this->wire()->sanitizer->pageName((string) ($chosen['name'] ?? $node['name']), true);
			$itemTemplate = (string) ($chosen['itemTemplate'] ?? $this->pwName($node['name']) . '_item');
			if($decision === null) $this->flags[] = ['path' => "collections.$at", 'question' => "\"$at\" is a list of things with their own lists: a collection?", 'proposal' => "collection \"$name\", item template \"$itemTemplate\""];
			$this->collections[$name] = [
				'title' => (string) ($chosen['title'] ?? $node['label']),
				'itemTemplate' => $itemTemplate,
				'itemLabel' => (string) ($chosen['itemLabel'] ?? $node['label']),
				'source' => ['repeater' => $at],
				'fields' => $this->itemFields($this->convert($subFields, $rowSamples, [], 0, $at, 'item'), $itemTemplate, (array) ($chosen['fields'] ?? []), $at),
			];
			$node['kind'] = 'page';
			$node['multiple'] = true;
			$node['templates'] = [$itemTemplate];
			$node['collection'] = $name;
			return $node;
		}
		if($depth > 0) {
			if($context === 'item') {
				$this->warnings[] = "$at: a repeater inside a repeater of a collection item, skipped";
				return null;
			}
			// A repeater in a repeater: a data table per row
			$columns = array_values(array_filter($this->convert($subFields, $rowSamples, [], 1, $at, $context), fn($c) => in_array($c['kind'], ['text', 'textarea', 'richtext', 'decimal', 'toggle', 'url', 'email', 'options'], true)));
			if(count($columns) < count(array_filter($subFields, fn($f) => !in_array($f['type'] ?? '', self::layoutTypes, true)))) {
				$this->warnings[] = "$at: a repeater inside a repeater becomes a data table: only its text, number, checkbox and address fields are kept";
			}
			if($decision === null) $this->flags[] = ['path' => "collections.$at", 'question' => "\"$at\" is a list inside a list: a data table per row (proposal), or should its parent list be a collection?", 'proposal' => 'data table'];
			$node['kind'] = 'datatable';
			$node['table'] = 'rows';
			$node['columns'] = $columns;
			return $node;
		}
		$node['kind'] = 'repeater';
		$node['fields'] = $this->convert($subFields, $rowSamples, [], 1, $at, $context);
		if(!count($node['fields'])) {
			$this->warnings[] = "$at: a repeater without fields that can be migrated, skipped";
			return null;
		}
		if(!empty($field['max'])) $node['maxItems'] = (int) $field['max'];
		return $node;
	}

	/**
	 * An image's alternative text (a text field "{image}_alt", "image_alt" or "alt" next to it)
	 * becomes the image's description
	 */
	protected function mergeAlts(array $nodes): array {
		$byName = [];
		foreach($nodes as $i => $node) $byName[$node['name']] = $i;
		$remove = [];
		foreach($nodes as $i => $node) {
			if($node['kind'] !== 'image') continue;
			foreach(["{$node['name']}_alt", 'alt'] as $altName) {
				$j = $byName[$altName] ?? null;
				if($j === null || isset($remove[$j]) || !in_array($nodes[$j]['kind'], ['text', 'textarea'], true)) continue;
				$nodes[$i]['alt'] = $nodes[$j]['from'];
				$remove[$j] = true;
				break;
			}
		}
		return array_values(array_filter($nodes, fn($i) => !isset($remove[$i]), ARRAY_FILTER_USE_KEY));
	}

	/**
	 * Collection item fields: each node gets the ProcessWire field it is stored in (`field`),
	 * an existing one of the same name and kind, or a new one (`new`). The decisions' map
	 * (ACF name => field name) comes first; `title` is the page title.
	 */
	protected function itemFields(array $nodes, string $itemTemplate, array $map, string $where): array {
		$out = [];
		foreach($nodes as $node) {
			$acfName = (string) end($node['from']);
			$chosen = $map[$acfName] ?? null;
			if($chosen === false) continue;
			$fieldName = is_string($chosen) ? $chosen : $node['name'];
			if($fieldName === 'title') {
				if(!in_array($node['kind'], ['text', 'textarea'], true)) $fieldName = "{$itemTemplate}_title";
				else { $node['field'] = 'title'; $out[] = $node; continue; }
			}
			$kind = $this->fieldKind($fieldName);
			$want = $node['kind'] === 'group' ? 'group' : $node['kind'];
			if($kind !== null && ($kind !== $want || in_array($fieldName, self::reservedFields, true) || ($want === 'repeater'))) {
				// Taken by a field of another kind (or a repeater with fields of its own)
				$templateField = $this->wire()->templates->get($itemTemplate)?->hasField($fieldName);
				if(!$templateField) {
					$fieldName = $this->pwName("{$itemTemplate}_{$node['name']}");
					$kind = $this->fieldKind($fieldName);
				}
			}
			$node['field'] = $fieldName;
			$node['new'] = $kind === null;
			if($node['kind'] === 'repeater') {
				foreach($node['fields'] as $j => $sub) {
					$subName = $sub['name'] === 'title' ? 'title' : $sub['name'];
					$subKind = $this->fieldKind($subName);
					if($subName !== 'title' && $subKind !== null && $subKind !== $sub['kind']) $subName = $this->pwName("{$fieldName}_{$sub['name']}");
					$node['fields'][$j]['field'] = $subName;
					$node['fields'][$j]['new'] = $subName !== 'title' && $this->fieldKind($subName) === null;
				}
			}
			$out[] = $node;
		}
		return $out;
	}

	/** The kind of an existing ProcessWire field (as collections see it), or null */
	protected function fieldKind(string $name): ?string {
		if(array_key_exists($name, $this->fieldKinds)) return $this->fieldKinds[$name];
		$field = $this->wire()->fields->get($name);
		if(!$field) return $this->fieldKinds[$name] = null;
		/** @var CollectionBuilder $builder */
		$builder = $this->wire()->modules->get('CollectionBuilder');
		$def = $builder->fields()->def($field);
		return $this->fieldKinds[$name] = (string) ($def['kind'] ?? 'other');
	}

	/* ---------------------------------------------------------------------------------- */
	/* Post types and globals                                                             */
	/* ---------------------------------------------------------------------------------- */

	protected function postTypes(): void {
		$groupsByType = [];
		foreach($this->scan['fieldGroups'] as $group) {
			foreach($this->locationValues($group, 'post_type') as $type) $groupsByType[$type][] = $group;
		}
		foreach($this->scan['types'] as $type => $info) {
			$where = "post type $type";
			if($this->skipped("postType:$type")) continue;
			$instances = $this->translationGroups("post_$type", $this->scan['posts'][$type] ?? []);
			$instances = array_values(array_filter($instances, function($instance) use ($type) {
				$slug = (string) $this->primary($instance)['slug'];
				if($type === 'post' && in_array($slug, self::samplePosts, true) && !$this->kept("post:$slug")) {
					$this->plan['skip']['posts'][] = "$type/$slug";
					return false;
				}
				return true;
			}));
			if(!count($instances)) continue;

			$chosen = $this->decisions['collections'][$type] ?? null;
			if($chosen === false) continue;
			$chosen = is_array($chosen) ? $chosen : [];
			$fields = [];
			foreach($groupsByType[$type] ?? [] as $group) foreach((array) $group['fields'] as $field) $fields[] = $field;
			$samples = array_map(fn($instance) => array_map(fn($item) => is_array($item) ? ($item['acf'] ?? null) : null, $instance), $instances);
			$name = $this->wire()->sanitizer->pageName((string) ($chosen['name'] ?? $info['label']), true) ?: $type;
			$itemTemplate = (string) ($chosen['itemTemplate'] ?? $this->pwName($type) . '_item');
			$nodes = $this->convert($fields, $samples, [], 0, $type, 'item');

			// Document-like items (one rich text, at most one file): title, summary, body, pdf
			$richtexts = array_filter($nodes, fn($n) => $n['kind'] === 'richtext');
			$files = array_filter($nodes, fn($n) => $n['kind'] === 'file');
			$documentLike = count($richtexts) <= 1 && count($files) <= 1 && count($nodes) === count($richtexts) + count($files);
			$map = (array) ($chosen['fields'] ?? []);
			if($documentLike) {
				foreach($richtexts as $n) $map[(string) end($n['from'])] ??= 'body';
				foreach($files as $n) $map[(string) end($n['from'])] ??= !empty($n['pdf']) ? 'pdf' : 'files';
			}
			$itemFields = $this->itemFields($nodes, $itemTemplate, $map, $type);
			$this->collections[$name] = [
				'title' => (string) ($chosen['title'] ?? $info['label']),
				'itemTemplate' => $itemTemplate,
				'itemLabel' => (string) ($chosen['itemLabel'] ?? rtrim((string) $info['label'], 's')),
				'source' => ['postType' => $type],
				// The post's own excerpt and content: summary and body when no ACF field fills them
				'post' => ['summary' => $documentLike || $this->fieldKind('summary') === 'textarea', 'body' => !in_array('body', array_column($itemFields, 'field'), true)],
				'fields' => $itemFields,
				'items' => count($instances),
			];
			if(!isset($this->decisions['collections'][$type])) {
				$this->flags[] = ['path' => "collections.$type", 'question' => "Post type \"$type\" (" . count($instances) . " items): collection \"$name\" with item template \"$itemTemplate\"" . ($documentLike ? ' (title, summary, body, pdf)' : '') . '?', 'proposal' => 'collection'];
			}
		}
	}

	/**
	 * Every field of the options pages a site administrator sees: a global each (an ACF group's
	 * fields are the global's fields; another field is a global with that one field). Globals
	 * without values in any language are skipped.
	 */
	protected function globals(): void {
		$visible = array_map(fn($p) => (string) $p['menu_slug'], (array) $this->scan['optionsPages']);
		$options = $this->scan['options'] ?? [];
		foreach($this->scan['fieldGroups'] as $group) {
			$pages = $this->locationValues($group, 'options_page');
			if(!count($pages)) continue;
			if(!count(array_intersect($pages, $visible))) {
				$this->warnings[] = "options group \"{$group['title']}\": on an options page site administrators don't see (" . implode(', ', $pages) . '), skipped';
				continue;
			}
			foreach((array) $group['fields'] as $field) {
				$acfName = (string) ($field['name'] ?? '');
				if($acfName === '' || in_array($field['type'], self::layoutTypes, true)) continue;
				if($this->skipped("global:$acfName")) continue;
				$chosen = $this->decisions['globals'][$acfName] ?? null;
				if($chosen === false) continue;
				$chosen = is_array($chosen) ? $chosen : [];
				$instance = [];
				foreach($this->codes as $code) $instance[$code] = is_array($options[$code] ?? null) ? $options[$code] : null;
				$values = $this->childSamples([$instance], $acfName);
				if($this->sample($values) === null) {
					$this->warnings[] = "options field \"$acfName\": empty in every language, skipped";
					continue;
				}
				$isGroup = $field['type'] === 'group' || $field['type'] === 'clone';
				$this->currentType = "global:$acfName";
				$nodes = $isGroup
					? $this->convert((array) $field['sub_fields'], [$instance], [$acfName], 0, "options.$acfName", 'block')
					: $this->convert([$field], [$instance], [], 0, 'options', 'block');
				$name = $this->wire()->sanitizer->pageName((string) ($chosen['name'] ?? str_replace('_', '-', $acfName)), true);
				$this->plan['globals'][$name] = [
					'title' => (string) ($chosen['title'] ?? ($field['label'] ?: $acfName)),
					'fields' => $this->applyLabels($name, $nodes),
				];
			}
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Checks                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/** Every schema must pass BlockSchema; the website must be empty */
	protected function check(): void {
		foreach($this->plan['blockTypes'] as $name => $type) {
			try {
				BlockSchema::parseSchema(json_encode(['fields' => self::schemaFields($type['fields'])]));
			} catch(WebsiteRuleException $e) {
				$this->errors["blockTypes.$name"] = $e->getMessage();
			}
		}
		foreach($this->plan['globals'] as $name => $global) {
			try {
				BlockSchema::parseSchema(json_encode(['fields' => self::schemaFields($global['fields'])]));
			} catch(WebsiteRuleException $e) {
				$this->errors["globals.$name"] = $e->getMessage();
			}
		}
		if($this->website && !WordPressMigrator::isEmpty($this->website)) {
			$this->warnings[] = "website {$this->website->name} isn't empty: reset it before migrating";
		}
	}

	/**
	 * Nodes as block schema field definitions (what BlockSchema stores)
	 */
	public static function schemaFields(array $nodes): array {
		$keys = array_flip(['name', 'kind', 'label', 'description', 'notes', 'multilanguage', 'options', 'multiple', 'templates', 'maxFiles', 'maxItems', 'field']);
		$out = [];
		foreach($nodes as $node) {
			$def = array_intersect_key($node, $keys);
			if($node['kind'] === 'repeater') $def['fields'] = self::schemaFields($node['fields']);
			$out[] = $def;
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Report                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The plan as a short Markdown report: what will be made, the questions (flags), warnings
	 * and errors. Meant to be read by people and agents deciding the structure; no content
	 * beyond one short sample per field.
	 */
	public static function report(array $plan): string {
		$lines = [];
		$lines[] = "# WordPress migration plan: {$plan['url']}";
		$lines[] = '';
		$lines[] = 'Website: ' . ($plan['website'] ?? '–') . ' · scanned ' . ($plan['scanned'] ?? '–');
		$lines[] = 'Languages: ' . implode(', ', array_map(fn($code, $name) => "$code → $name", array_keys($plan['languages']), $plan['languages']));
		$lines[] = '';
		if(count($plan['errors'])) {
			$lines[] = '## Errors (nothing can be migrated until they are fixed)';
			foreach($plan['errors'] as $key => $error) $lines[] = "- $key: $error";
			$lines[] = '';
		}
		$lines[] = '## Page templates';
		foreach($plan['pageTemplates'] as $template => $entry) {
			if($entry['kind'] === 'document') {
				$lines[] = "- **$template** ({$entry['pages']} pages) → documents (body from " . implode('.', (array) ($entry['document']['body'] ?? [])) . ')';
			} else {
				$blocks = array_map(fn($b) => implode('.', $b['from']) . ($b['type'] !== end($b['from']) ? " (type {$b['type']})" : ''), $entry['blocks']);
				$lines[] = "- **$template** ({$entry['pages']} pages) → blocks-page: " . (implode(', ', $blocks) ?: 'no blocks') . (!empty($entry['skipped']) ? ' · skipped: ' . implode(', ', $entry['skipped']) : '');
			}
		}
		$lines[] = '';
		$lines[] = '## Block types';
		foreach($plan['blockTypes'] as $name => $type) {
			$lines[] = "- **$name** \"{$type['title']}\" (templates: " . implode(', ', array_unique($type['templates'])) . ')';
			foreach(self::nodeLines($type['fields']) as $line) $lines[] = "  $line";
		}
		$lines[] = '';
		$lines[] = '## Collections';
		foreach($plan['collections'] as $name => $collection) {
			$source = isset($collection['source']['postType']) ? "post type {$collection['source']['postType']}" : "repeater {$collection['source']['repeater']}";
			$lines[] = "- **$name** \"{$collection['title']}\", item template `{$collection['itemTemplate']}` \"{$collection['itemLabel']}\" (from $source" . (isset($collection['items']) ? ", {$collection['items']} items" : '') . ')';
			foreach(self::nodeLines($collection['fields'], true) as $line) $lines[] = "  $line";
		}
		if(!count($plan['collections'])) $lines[] = '- none';
		$lines[] = '';
		$lines[] = '## Globals';
		foreach($plan['globals'] as $name => $global) {
			$lines[] = "- **$name** \"{$global['title']}\"";
			foreach(self::nodeLines($global['fields']) as $line) $lines[] = "  $line";
		}
		$lines[] = '';
		$skipped = array_merge($plan['skip']['pages'], $plan['skip']['posts']);
		if(count($skipped)) {
			$lines[] = '## Skipped';
			$lines[] = '- ' . implode(', ', $skipped);
			$lines[] = '';
		}
		if(count($plan['flags'])) {
			$lines[] = '## Questions (answer in the decisions file)';
			foreach($plan['flags'] as $flag) $lines[] = "- `{$flag['path']}`: {$flag['question']} Proposal: {$flag['proposal']}.";
			$lines[] = '';
		}
		if(count($plan['warnings'])) {
			$lines[] = '## Warnings';
			foreach($plan['warnings'] as $warning) $lines[] = "- $warning";
			$lines[] = '';
		}
		return implode("\n", $lines);
	}

	/** One line per node: name kind (settings) "sample" */
	protected static function nodeLines(array $nodes, bool $item = false, int $depth = 0): array {
		$lines = [];
		foreach($nodes as $node) {
			$kind = $node['kind'];
			if($kind === 'group') $kind = "group:{$node['field']}";
			if($kind === 'page' && !empty($node['collection'])) $kind = "page → collection {$node['collection']}";
			if($kind === 'datatable') $kind = 'datatable (' . ($node['table'] === 'acf' ? 'ACF table' : 'rows: ' . implode(', ', array_column($node['columns'] ?? [], 'name'))) . ')';
			if(($node['maxFiles'] ?? null) === 0) $kind .= '[]';
			$extra = [];
			if($item) $extra[] = 'field ' . ($node['field'] ?? '?') . (!empty($node['new']) ? ' (new)' : '');
			if(!empty($node['alt'])) $extra[] = 'alt from ' . implode('.', $node['alt']);
			if(implode('.', $node['from'] ?? []) !== $node['name']) $extra[] = 'from ' . implode('.', $node['from'] ?? []);
			$sample = isset($node['sample']) ? ' "' . $node['sample'] . '"' : '';
			$lines[] = str_repeat('  ', $depth) . "- {$node['name']}: $kind" . (count($extra) ? ' (' . implode(', ', $extra) . ')' : '') . $sample;
			if($node['kind'] === 'repeater') array_push($lines, ...self::nodeLines($node['fields'], $item, $depth + 1));
		}
		return $lines;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/** Values of a location rule's param in a field group (page templates: '' and default = 'default') */
	protected function locationValues(array $group, string $param): array {
		$out = [];
		foreach((array) ($group['location'] ?? []) as $and) {
			foreach((array) $and as $rule) {
				if(($rule['param'] ?? '') !== $param || ($rule['operator'] ?? '') !== '==') continue;
				$value = (string) ($rule['value'] ?? '');
				$out[] = $param === 'page_template' && $value === '' ? 'default' : $value;
			}
		}
		return array_values(array_unique($out));
	}

	/**
	 * Items grouped by translation: a list of instances, each language => item. Items in no
	 * translation group are an instance of their own.
	 *
	 * @param string $elementType WPML element type: post_page, post_announcement
	 * @param array $itemsByLanguage language => items
	 */
	public function translationGroups(string $elementType, array $itemsByLanguage): array {
		$byId = [];
		foreach($itemsByLanguage as $language => $items) {
			foreach((array) $items as $item) {
				if(is_array($item) && isset($item['id'])) $byId[(int) $item['id']] ??= $item;
			}
		}
		$out = [];
		$seen = [];
		foreach((array) ($this->scan['translations'][$elementType] ?? []) as $group) {
			$instance = [];
			foreach((array) ($group['translations'] ?? []) as $language => $info) {
				$id = (int) (is_array($info) ? ($info['id'] ?? 0) : $info);
				if(!isset($byId[$id]) || !in_array($language, $this->codes, true)) continue;
				$instance[$language] = $byId[$id];
				$seen[$id] = true;
			}
			if(count($instance)) $out[] = $instance;
		}
		foreach($itemsByLanguage as $language => $items) {
			foreach((array) $items as $item) {
				$id = (int) ($item['id'] ?? 0);
				if(isset($seen[$id])) continue;
				$seen[$id] = true;
				$out[] = [$language => $item];
			}
		}
		return $out;
	}

	/** The item of an instance in the default language, else its first */
	public function primary(array $instance): array {
		return $instance[$this->default] ?? reset($instance);
	}

	/** Samples one level down: each instance's language => object[$name] (after $path) */
	protected function childSamples(array $samples, string $name, array $path = []): array {
		return array_map(function($instance) use ($name, $path) {
			return array_map(function($object) use ($name, $path) {
				foreach([...$path, $name] as $key) {
					if(!is_array($object)) return null;
					$object = $object[$key] ?? null;
				}
				return $object;
			}, $instance);
		}, $samples);
	}

	/** A repeater's rows as samples: one instance per row, matched by position across languages */
	protected function rowSamples(array $samples): array {
		$out = [];
		foreach($samples as $instance) {
			$rows = $instance[$this->default] ?? reset($instance);
			if(!is_array($rows)) continue;
			foreach(array_keys(array_values($rows)) as $i) {
				$out[] = array_map(fn($list) => is_array($list) ? (array_values($list)[$i] ?? null) : null, $instance);
			}
		}
		return $out;
	}

	/**
	 * Does a link or address differ per language, here or (second pass) anywhere in the same
	 * block type?
	 */
	protected function varies(string $at, array $samples, ?string $key = null): bool {
		$segments = explode('.', $at);
		$id = $this->currentType . '|' . implode('.', array_slice($segments, str_starts_with($this->currentType, 'global:') ? 1 : 2));
		$varies = $this->variesByLanguage($samples, $key);
		if($this->prepass) {
			if($varies) $this->varies[$id] = true;
			return $varies;
		}
		return $varies || isset($this->varies[$id]);
	}

	/** Do the non-empty values of some instance differ between languages? (a key of them, e.g. "url") */
	protected function variesByLanguage(array $samples, ?string $key = null): bool {
		foreach($samples as $instance) {
			$seen = null;
			foreach($instance as $code => $value) {
				if($key !== null) $value = is_array($value) ? ($value[$key] ?? null) : null;
				if($value === null || $value === '' || $value === false) continue;
				// Links to the site's pages in another language differ only by the language prefix
				$value = is_string($value) ? $this->localUrl($value) : $value;
				if($seen !== null && $seen !== $value) return true;
				$seen = $value;
			}
		}
		return false;
	}

	/** A URL of the WordPress site without its host, base path and language prefix; other URLs as they are */
	public function localUrl(string $url): string {
		$site = preg_replace('#/wp-json/?$#', '', rtrim((string) $this->scan['url'], '/'));
		$host = parse_url($url, PHP_URL_HOST);
		if($host !== null && $host !== parse_url($site, PHP_URL_HOST)) return $url;
		if(str_contains($url, '/wp-content/')) return $url;
		$path = (string) parse_url($url, PHP_URL_PATH);
		$base = rtrim((string) parse_url($site, PHP_URL_PATH), '/');
		if($host !== null && $base !== '' && str_starts_with($path, "$base/")) $path = substr($path, strlen($base));
		foreach($this->scan['languages'] as $language) {
			$prefix = rtrim((string) ($language['url_prefix'] ?? ''), '/');
			if($prefix !== '' && ($path === $prefix || str_starts_with($path, "$prefix/"))) {
				$path = substr($path, strlen($prefix)) ?: '/';
				break;
			}
		}
		$query = parse_url($url, PHP_URL_QUERY);
		$fragment = parse_url($url, PHP_URL_FRAGMENT);
		return '/' . ltrim($path, '/') . ($query !== null ? "?$query" : '') . ($fragment !== null ? "#$fragment" : '');
	}

	/** A short sample of the first non-empty value (default language first) */
	protected function sample(array $samples): ?string {
		foreach($samples as $instance) {
			foreach([$this->default, ...array_keys($instance)] as $language) {
				$value = $instance[$language] ?? null;
				if($value === null || $value === '' || $value === false || $value === []) continue;
				if(is_array($value)) {
					if(array_is_list($value)) return count($value) . ' items';
					if(isset($value['url'])) return (string) ($value['title'] ?? '') . ' → ' . $value['url'];
					if(isset($value['body'])) return 'table';
					$value = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
				}
				$text = trim(preg_replace('/\s+/', ' ', strip_tags(html_entity_decode((string) $value))));
				if($text === '') continue;
				return mb_strlen($text) > 60 ? mb_substr($text, 0, 57) . '…' : $text;
			}
		}
		return null;
	}

	/** A name ProcessWire and block schemas accept: [a-z][a-z0-9_]{0,63} */
	public function pwName(string $name): string {
		$name = strtolower(preg_replace('/[^a-z0-9_]+/i', '_', $name));
		$name = trim(preg_replace('/_+/', '_', $name), '_');
		if($name === '' || !preg_match('/^[a-z]/', $name)) $name = "f_$name";
		return substr($name, 0, 64);
	}

	protected function lastSegment(string $where): string {
		$parts = explode('.', $where);
		return (string) end($parts);
	}

	protected function skipped(string $key): bool {
		return in_array($key, (array) ($this->decisions['skip'] ?? []), true);
	}

	protected function kept(string $key): bool {
		return in_array($key, (array) ($this->decisions['keep'] ?? []), true);
	}
}
