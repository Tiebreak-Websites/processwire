<?php namespace ProcessWire;

/**
 * The differences between a page's content now and a revision, for people to read
 * (WebsiteRevisions::compare())
 *
 * Both sides are in JsonApi's write format: the page's values now (JsonApi::exportValues()) and
 * the revision's values as a restore would write them (WebsiteRevisions::prepare()). Values
 * become plain text (rich text without tags, references as titles, block values by their
 * schema's labels), one row per language of multi-language values, and only rows that differ
 * are kept:
 *
 *   [ { name, label, rows: [ { label, language, now, revision } ], items: null, reordered: false },
 *     { name: "json_data", label, rows: [], items: [ { label, position, status, rows } ], reordered } ]
 *
 * A blocks page's blocks (its json_data, PageBlocks) and repeater items are matched by ID: `changed` (in both, values differ), `back`
 * (deleted since: the restore adds it again), `removed` (added since: the restore removes it).
 * `position` is the item's place after the restore (1, 2…), null for removed items.
 * `reordered`: the restore changes the order of the items both sides have. Files and images
 * are never compared: a restore leaves them as they are.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class WebsiteRevisionsCompare extends Wire {

	/** @var array<string, string> Language name => title */
	protected array $languageTitles = [];

	/** The page compared (its website's block types name a blocks page's blocks) */
	public ?Page $page = null;

	/**
	 * Fields that differ, in the template's order
	 *
	 * @param Template $template The page's template
	 * @param array $now Values now
	 * @param array $revision Values a restore writes (only fields it writes are compared)
	 * @return array[]
	 *
	 */
	public function fields(Template $template, array $now, array $revision): array {
		$out = [];
		foreach($template->fieldgroup as $field) {
			/** @var Field $field */
			$name = $field->name;
			if(!array_key_exists($name, $revision)) continue;
			$label = $this->fieldLabel($template, $field);
			if($name === 'json_data' && $template->name === PageBlocks::template) {
				// A blocks page's blocks: as items, matched by their ids
				$diff = $this->items(null, $this->blockItems((string) ($now[$name] ?? '')), $this->blockItems((string) ($revision[$name] ?? '')));
				if(count($diff['items']) || $diff['reordered']) {
					$out[] = ['name' => $name, 'label' => $label, 'rows' => [], 'items' => $diff['items'], 'reordered' => $diff['reordered']];
				}
				continue;
			}
			if($name === 'json_data' && $template->hasField('json_schema') && $this->page) {
				// A custom page's values: by its schema's labels
				$schema = $this->pageSchema(array_key_exists('json_schema', $revision) ? $revision['json_schema'] : $this->page->getUnformatted('json_schema'));
				$nowRows = $revisionRows = [];
				$this->blockRows($schema['fields'], $this->decode($now[$name] ?? ''), '', 'json_data.', $nowRows);
				$this->blockRows($schema['fields'], $this->decode($revision[$name]), '', 'json_data.', $revisionRows);
				$rows = $this->diff($nowRows, $revisionRows);
				if(count($rows)) $out[] = ['name' => $name, 'label' => $label, 'rows' => $rows, 'items' => null, 'reordered' => false];
				continue;
			}
			if($this->kind($field) === 'repeater') {
				$diff = $this->items($field, (array) ($now[$name] ?? []), (array) ($revision[$name] ?? []));
				if(count($diff['items']) || $diff['reordered']) {
					$out[] = ['name' => $name, 'label' => $label, 'rows' => [], 'items' => $diff['items'], 'reordered' => $diff['reordered']];
				}
				continue;
			}
			$rows = $this->diff($this->rows($template, [$name => $now[$name] ?? null]), $this->rows($template, [$name => $revision[$name]]));
			if(count($rows)) $out[] = ['name' => $name, 'label' => $label, 'rows' => $rows, 'items' => null, 'reordered' => false];
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Repeater items                                                                      */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * @return array { items, reordered }
	 */
	protected function items(?Field $field, array $now, array $revision): array {
		// Repeater items' other fields by their template; blocks have none
		$template = $field ? $field->type->getRepeaterTemplate($field) : null;
		$nowById = [];
		foreach($now as $item) if(is_array($item) && isset($item['id'])) $nowById[(int) $item['id']] = $item;

		$items = [];
		$kept = [];
		foreach(array_values($revision) as $i => $item) {
			if(!is_array($item)) continue;
			$id = (int) ($item['id'] ?? 0);
			$revisionRows = $this->itemRows($template, $item);
			if($id && isset($nowById[$id])) {
				$kept[] = $id;
				$rows = $this->diff($this->itemRows($template, $nowById[$id]), $revisionRows);
				if(count($rows)) $items[] = ['label' => $this->itemLabel($item, $i), 'position' => $i + 1, 'status' => 'changed', 'rows' => $rows];
			} else {
				$items[] = ['label' => $this->itemLabel($item, $i), 'position' => $i + 1, 'status' => 'back', 'rows' => $this->diff([], $this->contentRows($revisionRows))];
			}
		}
		$nowOrder = [];
		foreach(array_values($now) as $i => $item) {
			if(!is_array($item)) continue;
			$id = (int) ($item['id'] ?? 0);
			if(in_array($id, $kept, true)) {
				$nowOrder[] = $id;
				continue;
			}
			$items[] = ['label' => $this->itemLabel($item, $i), 'position' => null, 'status' => 'removed', 'rows' => $this->diff($this->contentRows($this->itemRows($template, $item)), [])];
		}
		return ['items' => $items, 'reordered' => $nowOrder !== $kept];
	}

	/**
	 * A repeater item's rows: its fields, its status, and a block's values by its schema
	 *
	 * @return array<string, array> Path => { label, language, text }
	 */
	protected function itemRows(?Template $template, array $item): array {
		$fields = (array) ($item['fields'] ?? []);
		$rows = [];
		if(array_key_exists('published', $item)) {
			$rows['published'] = ['label' => $this->_('Published'), 'language' => null, 'text' => $item['published'] ? $this->_('Yes') : $this->_('No')];
		}
		$schema = $this->blockSchema($fields);
		if($schema !== null && array_key_exists('json_data', $fields)) {
			$values = is_string($fields['json_data']) && trim($fields['json_data']) !== '' ? json_decode($fields['json_data'], true) : [];
			$this->blockRows($schema['fields'], is_array($values) ? $values : [], '', 'json_data.', $rows);
			unset($fields['json_data']);
		}
		if(array_key_exists('shownIn', $item)) {
			$names = array_map(fn($name) => $this->languageTitle((string) $name), (array) $item['shownIn']);
			$rows['languages'] = ['label' => $this->_('Show in'), 'language' => null, 'text' => count($names) ? implode(', ', $names) : $this->_('All languages')];
		}
		return $template ? $rows + $this->rows($template, $fields) : $rows;
	}

	/**
	 * Rows of an item that is only on one side, without what its label and status say: the
	 * block type (its label) and "Published: Yes" (only "No" is worth showing)
	 *
	 * @param array<string, array> $rows
	 * @return array<string, array>
	 */
	protected function contentRows(array $rows): array {
		unset($rows['block']);
		if(($rows['languages']['text'] ?? '') === $this->_('All languages')) unset($rows['languages']);
		if(($rows['published']['text'] ?? '') === $this->_('Yes')) unset($rows['published']);
		return $rows;
	}

	/**
	 * A repeater item's name in the list: a block's type, else "Item 3"
	 */
	protected function itemLabel(array $item, int $index): string {
		$type = $this->blockType((array) ($item['fields'] ?? []));
		if($type) return (string) ($type->getUnformatted('title') ?: $type->name);
		return sprintf($this->_('Item %d'), $index + 1);
	}

	protected function blockType(array $fields): ?Page {
		if(!array_key_exists('block', $fields) || !array_key_exists('json_data', $fields)) return null;
		$ref = $fields['block'];
		if($ref instanceof Page) return $ref->id ? $ref : null;
		$id = (int) (is_array($ref) ? ($ref['id'] ?? 0) : $ref);
		$type = $id > 0 ? $this->wire()->pages->get("id=$id, include=all") : null;
		return $type && $type->id ? $type : null;
	}

	protected function blockSchema(array $fields): ?array {
		$type = $this->blockType($fields);
		return $type ? BlockSchema::schemaOf($type) : null;
	}

	/**
	 * A blocks page's blocks (json_data) as items: { id, published, shownIn, fields: { block, json_data } }
	 *
	 * @return array[]
	 */
	protected function blockItems(string $json): array {
		$website = $this->page ? Websites::instance()->websiteOf($this->page) : null;
		$types = $website ? PageBlocks::types($website) : [];
		$out = [];
		foreach(PageBlocks::decode($json) as $block) {
			$out[] = [
				'id' => (int) ($block['id'] ?? 0),
				'published' => ($block['published'] ?? true) !== false,
				'shownIn' => (array) ($block['languages'] ?? []),
				'fields' => [
					'block' => $types[(string) ($block['type'] ?? '')] ?? new NullPage(),
					'json_data' => json_encode($block['data'] ?? new \stdClass(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
				],
			];
		}
		return $out;
	}

	/** A custom page's schema ({ fields: [] } when invalid) */
	protected function pageSchema(mixed $json): array {
		try {
			return BlockSchema::parseSchema(is_string($json) ? $json : json_encode($json ?? ['fields' => []]));
		} catch(WebsiteRuleException) {
			return ['fields' => []];
		}
	}

	/** Decoded values of a json_data value (a JSON string or already decoded) */
	protected function decode(mixed $json): array {
		if(is_array($json)) return $json;
		$values = is_string($json) && trim($json) !== '' ? json_decode($json, true) : [];
		return is_array($values) ? $values : [];
	}

	/**
	 * Rows of a block's values (json_data), labelled by its schema; images and files left out
	 *
	 * @param array<string, array> $rows
	 */
	protected function blockRows(array $defs, array $values, string $labelPrefix, string $path, array &$rows): void {
		foreach($defs as $def) {
			$kind = (string) ($def['kind'] ?? '');
			$name = (string) ($def['name'] ?? '');
			if($name === '' || in_array($kind, ['tab', 'image', 'file'], true)) continue;
			$label = $labelPrefix . ((string) ($def['label'] ?? '') ?: $name);
			$value = $values[$name] ?? null;
			switch($kind) {
				case 'group':
					$group = BlockSchema::groupDef((string) ($def['field'] ?? ''));
					if($group) $this->blockRows($group['fields'], is_array($value) ? $value : [], "$label › ", "$path$name.", $rows);
					break;
				case 'repeater':
					foreach(is_array($value) && array_is_list($value) ? $value : [] as $i => $row) {
						$this->blockRows($def['fields'] ?? [], is_array($row) ? $row : [], sprintf('%s %d › ', $label, $i + 1), "$path$name.$i.", $rows);
					}
					break;
				case 'page':
				case 'datatable':
					$this->addRows($rows, "$path$name", $label, $this->pageTitles($value));
					break;
				case 'options':
					$titles = [];
					foreach((array) ($def['options'] ?? []) as $option) $titles[(string) ($option['value'] ?? '')] = (string) ($option['title'] ?? '');
					$chosen = array_map(fn($v) => $titles[(string) $v] ?? (string) $v, is_array($value) ? $value : ($value === null ? [] : [$value]));
					$this->addRows($rows, "$path$name", $label, implode(', ', $chosen));
					break;
				case 'checkbox':
				case 'toggle':
					$this->addRows($rows, "$path$name", $label, $value === null ? null : ($value ? $this->_('Yes') : $this->_('No')));
					break;
				case 'richtext':
					$this->addRows($rows, "$path$name", $label, $this->mapText($value, fn($s) => $this->plainText($s)));
					break;
				default:
					$this->addRows($rows, "$path$name", $label, is_scalar($value) || is_array($value) ? $value : null);
			}
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Page fields                                                                         */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Rows of field values (FieldsetPage values flattened as "SEO › Title")
	 *
	 * @return array<string, array> Path => { label, language, text }
	 */
	protected function rows(Template $template, array $values, string $labelPrefix = '', string $path = ''): array {
		$rows = [];
		foreach($values as $name => $value) {
			$field = $template->fieldgroup->getField((string) $name, true);
			if(!$field) continue;
			$kind = $this->kind($field);
			if(in_array($kind, WebsiteRevisions::without, true)) continue;
			$label = $labelPrefix . $this->fieldLabel($template, $field);
			$key = $path . $name;
			switch($kind) {
				case 'fieldsetPage':
					$rows += $this->rows($field->type->getRepeaterTemplate($field), (array) ($value['fields'] ?? []), "$label › ", "$key.");
					break;
				case 'repeater':
					// Nested in an item: each item's rows as "Label 2 › Field"
					$itemTemplate = $field->type->getRepeaterTemplate($field);
					foreach(is_array($value) ? array_values($value) : [] as $i => $item) {
						foreach($this->itemRows($itemTemplate, is_array($item) ? $item : []) as $k => $row) {
							$rows["$key.$i.$k"] = ['label' => sprintf('%s %d › %s', $label, $i + 1, $row['label'])] + $row;
						}
					}
					break;
				case 'page':
					$this->addRows($rows, $key, $label, $this->pageTitles($value));
					break;
				case 'options':
					$list = is_array($value) && array_is_list($value) ? $value : ($value === null ? [] : [$value]);
					$titles = [];
					foreach($field->type->getOptions($field) as $option) $titles[(int) $option->id] = (string) $option->title;
					$chosen = array_map(fn($o) => is_array($o) ? (string) ($o['title'] ?? $titles[(int) ($o['id'] ?? 0)] ?? '') : ($titles[(int) $o] ?? (string) $o), $list);
					$this->addRows($rows, $key, $label, implode(', ', $chosen));
					break;
				case 'checkbox':
					$this->addRows($rows, $key, $label, $value ? $this->_('Yes') : $this->_('No'));
					break;
				case 'toggle':
					$this->addRows($rows, $key, $label, $value === null ? null : ($value === 'other' ? $this->_('Other') : ($value ? $this->_('Yes') : $this->_('No'))));
					break;
				case 'richtext':
					$this->addRows($rows, $key, $label, $this->mapText($value, fn($s) => $this->plainText($s)));
					break;
				default:
					$this->addRows($rows, $key, $label, is_scalar($value) || is_array($value) ? $value : null);
			}
		}
		return $rows;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Rows that differ between two sets: { label, language, now, revision }
	 *
	 * @param array<string, array> $now
	 * @param array<string, array> $revision
	 * @return array[]
	 */
	protected function diff(array $now, array $revision): array {
		$out = [];
		foreach(array_unique(array_merge(array_keys($revision), array_keys($now))) as $key) {
			$a = $now[$key]['text'] ?? null;
			$b = $revision[$key]['text'] ?? null;
			if($a === $b) continue;
			$row = $revision[$key] ?? $now[$key];
			$out[] = ['label' => $row['label'], 'language' => $row['language'], 'now' => $a, 'revision' => $b];
		}
		return $out;
	}

	/**
	 * Add a value's rows: one per language for { language: text }, else one
	 *
	 * Empty values are left out (a row missing on one side is shown as empty).
	 *
	 * @param array<string, array> $rows
	 */
	protected function addRows(array &$rows, string $key, string $label, mixed $value): void {
		if(is_array($value) && !array_is_list($value)) {
			$single = count($value) < 2;
			foreach($value as $language => $text) {
				$text = $this->text($text);
				if($text === null) continue;
				$rows["$key:$language"] = ['label' => $label, 'language' => $single ? null : $this->languageTitle((string) $language), 'text' => $text];
			}
			return;
		}
		$text = $this->text($value);
		if($text !== null) $rows[$key] = ['label' => $label, 'language' => null, 'text' => $text];
	}

	protected function text(mixed $value): ?string {
		if($value === null || $value === '' || $value === []) return null;
		if(is_bool($value)) return $value ? $this->_('Yes') : $this->_('No');
		if(is_scalar($value)) return trim((string) $value) === '' ? null : (string) $value;
		return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
	}

	/**
	 * Apply a function to a text or to each language's text
	 */
	protected function mapText(mixed $value, callable $fn): mixed {
		if(is_array($value) && !array_is_list($value)) return array_map(fn($v) => is_string($v) ? $fn($v) : $v, $value);
		return is_string($value) ? $fn($value) : $value;
	}

	/**
	 * Rich text as plain text, a line per paragraph
	 */
	protected function plainText(string $html): string {
		$text = preg_replace('#<(br|/p|/h[1-6]|/li|/div|/blockquote)\b[^>]*>#i', "\n", $html);
		$text = html_entity_decode(strip_tags((string) $text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
		return trim((string) preg_replace("/\n{3,}/", "\n\n", (string) preg_replace("/[ \t]+\n/", "\n", $text)));
	}

	/**
	 * Titles of referenced pages, from IDs or { id } objects
	 */
	protected function pageTitles(mixed $value): ?string {
		$list = is_array($value) && array_is_list($value) ? $value : ($value === null || $value === '' ? [] : [$value]);
		$titles = [];
		foreach($list as $ref) {
			$id = (int) (is_array($ref) ? ($ref['id'] ?? 0) : $ref);
			$page = $id > 0 ? $this->wire()->pages->get("id=$id, include=all") : null;
			$titles[] = $page && $page->id ? (string) ($page->getUnformatted('title') ?: $page->name) : sprintf($this->_('Page %d (deleted)'), $id);
		}
		return count($titles) ? implode(', ', $titles) : null;
	}

	protected function languageTitle(string $name): string {
		if(!isset($this->languageTitles[$name])) {
			$language = $this->wire()->languages?->get($name);
			$this->languageTitles[$name] = $language && $language->id ? ((string) $language->get('title') ?: $name) : $name;
		}
		return $this->languageTitles[$name];
	}

	protected function fieldLabel(Template $template, Field $field): string {
		$context = $template->fieldgroup->getFieldContext($field) ?: $field;
		return (string) ($context->getLabel() ?: $field->name);
	}

	protected function kind(Field $field): string {
		/** @var JsonApi $jsonApi */
		$jsonApi = $this->wire()->modules->get('JsonApi');
		return $jsonApi->fieldKind($field);
	}
}
