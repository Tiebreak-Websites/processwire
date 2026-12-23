<?php namespace ProcessWire;

/**
 * One-off migration (2026-12-23): collections from item templates to schemas
 *
 * A collection had an item template of its own (named in its `templates` field) with a
 * ProcessWire field per value. Now its items' fields are its json_schema (CollectionPage) and
 * every item is a `collection_item` with its values in json_data. Run by the Multisite module's
 * migrations/afterData.php while the `collection` template still has the `templates` field:
 *
 * 1. Each collection gets a schema from its item template: labels, help text, required and
 *    widths as they were. Its items keep their IDs, names, titles, status and order; their
 *    values move to json_data.
 * 2. Item templates without pages (they are tagged "collections") are deleted, then the fields
 *    made for them that no template uses.
 * 3. `templates` leaves the `collection` template, so this doesn't run again.
 *
 * Text, numbers, checkboxes, options, dates, emails, addresses, page references and data tables
 * are converted. A collection whose items hold anything else (files, repeaters, field groups) is
 * refused, before anything changes: convert those by hand, then run the migrations again.
 *
 */
class CollectionTemplatesMigration extends Wire {

	/** Tag item templates and the fields made for them had */
	const tag = 'collections';

	/** Kinds whose values are converted */
	const kinds = ['text', 'textarea', 'richtext', 'integer', 'decimal', 'checkbox', 'toggle', 'options', 'datetime', 'email', 'url', 'page', 'datatable'];

	/** @var string[] What was done */
	public array $log = [];

	/**
	 * @return bool Done (false: refused, see the log)
	 */
	public function run(): bool {
		$pages = $this->wire()->pages;
		$templates = $this->wire()->templates;
		$collections = [];
		foreach($pages->find('template=collection, include=all, check_access=0') as $collection) {
			/** @var CollectionPage $collection */
			$name = Websites::splitNames((string) $collection->getUnformatted('templates'))[0] ?? '';
			$template = $name === '' ? null : $templates->get($name);
			if(!$template) continue; // no items: a developer adds its fields
			[$defs, $unsupported] = $this->definitions($template);
			$items = $pages->findIDs("parent=$collection->id, include=all, check_access=0");
			if(count($unsupported) && count($items)) {
				$this->log[] = "Refused: items of collection $collection->path have fields that aren't converted (" . implode(', ', $unsupported) . '). Nothing changed.';
				return false;
			}
			$collections[] = [$collection, $template, $defs, $items];
		}
		foreach($collections as [$collection, $template, $defs, $items]) $this->convert($collection, $template, $defs, $items);
		$this->deleteItemTemplates();
		$this->wire()->modules->get('RockMigrations')->removeFieldFromTemplate('templates', 'collection');
		$this->log[] = 'Collections hold their items\' fields in json_schema now';
		return true;
	}

	/**
	 * An item template's fields as field definitions (BlockSchema)
	 *
	 * @return array [ definitions, names of fields that aren't converted ]
	 *
	 */
	protected function definitions(Template $template): array {
		$defs = [];
		$unsupported = [];
		foreach($template->fieldgroup as $field) {
			/** @var Field $field */
			if($field->type instanceof FieldtypeFieldsetOpen || in_array($field->name, ['title', Websites::defaultInactiveField], true)) continue;
			$def = BlockSchema::fieldDef($template->fieldgroup->getFieldContext($field) ?: $field);
			if($def && $def['kind'] === 'page' && ($def['templates'] ?? []) === ['data_table'] && !$def['multiple']) {
				$def['kind'] = 'datatable';
				unset($def['templates'], $def['multiple']);
			}
			if($def && in_array($def['kind'], self::kinds, true)) $defs[] = $def;
			else $unsupported[] = $field->name;
		}
		return [$defs, $unsupported];
	}

	/**
	 * One collection: its schema, then its items
	 */
	protected function convert(CollectionPage $collection, Template $template, array $defs, array $itemIds): void {
		$pages = $this->wire()->pages;
		$title = $template->fieldgroup->getFieldContext('title');
		$collection->of(false);
		$collection->set('json_schema', json_encode(array_filter([
			'itemLabel' => (string) $template->label,
			'titleLabel' => $title && $title->getLabel() !== $this->wire()->fields->get('title')->getLabel() ? (string) $title->getLabel() : '',
		]) + ['fields' => $defs], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		$pages->save($collection, ['quiet' => true]);

		$itemTemplate = $this->wire()->templates->get(Websites::collectionItemTemplate);
		foreach($itemIds as $id) {
			$item = $pages->getFresh($id);
			if($item->template->name === $itemTemplate->name) continue;
			$item->of(false);
			$values = [];
			foreach($defs as $def) {
				$value = $this->value($def, $item->getUnformatted($def['name']));
				if($value !== null && $value !== '' && $value !== []) $values[$def['name']] = $value;
			}
			// The old template says its items can't change template: only for the admin's form
			$template->noChangeTemplate = 0;
			$item->template = $itemTemplate;
			$item->set('json_data', $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '');
			try {
				$pages->save($item, ['quiet' => true]);
			} catch(WebsiteRuleException $e) {
				// E.g. a required field that was empty: kept as it is, the CMS asks for it on the next save
				$this->log[] = "Item $item->path needs a look: " . $e->getMessage();
				$pages->save($item, ['quiet' => true, 'noHooks' => true]);
			}
		}
		$this->log[] = "Converted collection $collection->path: " . count($defs) . ' fields, ' . count($itemIds) . ' items';
	}

	/**
	 * A field's value in the form json_data stores (Websites::checkValues() normalizes it on save)
	 */
	protected function value(array $def, mixed $value): mixed {
		if($value instanceof LanguagesPageFieldValue) {
			$out = [];
			foreach($this->wire()->languages as $language) {
				$text = (string) $value->getLanguageValue($language);
				if($text !== '') $out[$language->name] = $text;
			}
			return $out;
		}
		if($value instanceof SelectableOptionArray) {
			$list = [];
			foreach($value as $option) $list[] = (string) ($option->value !== '' ? $option->value : $option->title);
			return !empty($def['multiple']) ? $list : ($list[0] ?? null);
		}
		if($value instanceof PageArray) return $value->explode('id');
		if($value instanceof Page) return $value->id ?: null;
		if($def['kind'] === 'datetime') return $value ? date('c', (int) $value) : null;
		if($def['kind'] === 'checkbox' || $def['kind'] === 'toggle') return (bool) (int) $value;
		return is_scalar($value) ? $value : null;
	}

	/**
	 * Delete the item templates without pages, then the fields made for them and the core fields
	 * of the former `record` item template, when no template uses them
	 */
	protected function deleteItemTemplates(): void {
		$rm = $this->wire()->modules->get('RockMigrations');
		foreach($this->wire()->templates->find('') as $template) {
			/** @var Template $template */
			if(!$template->hasTag(self::tag)) continue;
			if($this->wire()->pages->count("template=$template->name, include=all, check_access=0")) {
				$this->log[] = "Kept template $template->name: pages use it";
				continue;
			}
			$rm->deleteTemplate($template->name, true);
			$this->log[] = "Deleted item template $template->name";
		}
		// Repeaters first: they hold other fields
		$fields = [];
		foreach($this->wire()->fields as $field) if($field->hasTag(self::tag)) $fields[$field->name] = $field->type instanceof FieldtypeRepeater;
		arsort($fields);
		foreach(array_merge(array_keys($fields), ['key', 'value']) as $name) {
			$field = $this->wire()->fields->get($name);
			if(!$field) continue;
			if($field->numFieldgroups()) {
				$this->log[] = "Kept field $name: a template uses it";
				continue;
			}
			$rm->deleteField($name, true);
			$this->log[] = "Deleted field $name";
		}
	}
}
