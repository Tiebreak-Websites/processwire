<?php namespace ProcessWire;

/**
 * Fields of a template as field definitions, and back (CollectionBuilder)
 *
 * Definitions use the block builder's format (site/modules/Multisite/classes/BlockSchema.php: name, kind, label,
 * description, notes, required, columnWidth, multilanguage, maxlength, min, max, options,
 * multiple, templates, maxFiles, maxItems, fields, field), so the CMS edits collection
 * fields with the same builder. Here every definition is a real ProcessWire field:
 *
 * - `new: true`: create the field (a field of that name must not exist). Its kind and
 *   whether it is translatable never change after that.
 * - Otherwise the field must exist with that kind, or another text kind (text, textarea,
 *   richtext) when no other template uses it: its fieldtype changes and its values are
 *   converted between plain text and HTML (changeTextKind()). Label, description, notes, required and
 *   width are set for this template only (ProcessWire's field context). The field's own
 *   settings (max length, options, min/max, page templates, files, a repeater's fields)
 *   change only when no other template uses it (`shared` is empty).
 * - `multilanguage` on a file or image field: a file per language. Its language alternates
 *   (`pdf_de`, `pdf_es`: LanguageAlternates) are added after it, created when missing; off,
 *   they are removed from the template. They are never listed on their own: read() folds them
 *   into their field, available() leaves them out.
 * - `tab`: a ProcessWire tab (FieldsetTabOpen); its close field is placed before the next tab
 *   or at the end. `group`: an existing FieldsetPage field. `other`: a field the builder
 *   can't edit (a fieldset, comments…), kept where it is listed.
 *
 * Fields left out are removed from the template, with their values on its pages. Fields
 * themselves are never deleted: they are the shared field library of all websites.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class CollectionFields extends Wire {

	/** Kinds the builder can create (as in the block builder) */
	const newKinds = [
		'text', 'textarea', 'richtext', 'integer', 'decimal', 'checkbox', 'toggle', 'options',
		'datetime', 'email', 'url', 'page', 'image', 'file', 'repeater', 'tab',
	];

	/** Core fields of the CMS structure: never offered or added */
	const coreFields = [
		'json_data', 'json_schema', 'block', 'blocks', 'templates', 'columns', 'languages', 'websites',
		'api_key', 'api_keys', 'api_key_name', 'api_key_hint', 'api_key_expires', 'api_key_used', 'accent_color', 'pass', 'roles', 'permissions', 'admin_theme', 'process',
	];

	const textKinds = ['text', 'textarea', 'richtext'];

	const namePattern = '/^[a-z][a-z0-9_]{0,63}$/';

	const imageExtensions = 'gif jpg jpeg png svg webp avif';

	const fileExtensions = 'pdf doc docx xls xlsx ppt pptx odt ods csv txt rtf zip mp3 mp4 webm';

	/** Field names checked by check() and not yet created, so names are unique in one request */
	protected array $reserved = [];

	protected ?LanguageAlternates $alternates = null;

	/** Language alternates of file and image fields */
	public function alternates(): LanguageAlternates {
		return $this->alternates ??= $this->wire(new LanguageAlternates());
	}

	/* ---------------------------------------------------------------------------------- */
	/* Reading                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The fields of a template as definitions, in order, each with `type` (its Fieldtype)
	 * and `shared` (other templates using the field)
	 *
	 * @param Template $template
	 * @return array[]
	 *
	 */
	public function read(Template $template): array {
		$fieldgroup = $template->fieldgroup;
		// Language alternates are their field's value in a language: one field, per language
		$perLanguage = $this->alternates()->of($template);
		$alternateNames = array_merge([], ...array_values($perLanguage));
		$out = [];
		foreach($fieldgroup as $field) {
			/** @var Field $field */
			if($this->isTabClose($field) || in_array($field->name, $alternateNames, true)) continue;
			$ctx = $fieldgroup->getFieldContext($field) ?: $field;
			$def = $this->def($ctx);
			if($def['kind'] === 'image' || $def['kind'] === 'file') $def['multilanguage'] = isset($perLanguage[$field->name]);
			$def['type'] = $field->type->className();
			$def['shared'] = $this->sharedWith($field, $template);
			if($def['kind'] === 'repeater') {
				$repeaterTemplate = $field->type->getRepeaterTemplate($field);
				$def['fields'] = $this->read($repeaterTemplate);
			}
			$out[] = $def;
		}
		return $out;
	}

	/**
	 * One field as a definition (kind `tab` for tabs, `other` for fields the builder can't edit)
	 *
	 * @param Field $field The field, in its template context
	 * @return array
	 *
	 */
	public function def(Field $field): array {
		if($field->type instanceof FieldtypeFieldsetTabOpen) {
			return ['name' => $field->name, 'kind' => 'tab', 'label' => $field->getLabel() ?: $field->name];
		}
		$def = BlockSchema::fieldDef($field);
		if($def) {
			if($def['kind'] === 'group') {
				// A group's own fields are edited in ProcessWire (it is shared): just the list
				$group = BlockSchema::groupDef($field->name);
				$def['groupFields'] = $group ? array_map(fn($f) => $f['label'], $group['fields']) : [];
			}
			return $def;
		}
		return ['name' => $field->name, 'kind' => 'other', 'label' => $field->getLabel() ?: $field->name];
	}

	/**
	 * Existing fields a collection may use: every field of a kind the builder knows, except
	 * system and core fields
	 *
	 * @return array[] Definitions with `type`, `usedBy` (names of templates using it)
	 *
	 */
	public function available(): array {
		$out = [];
		foreach($this->wire()->fields as $field) {
			/** @var Field $field */
			if(!$this->isOffered($field) || $field->name === 'title') continue;
			// A language alternate (pdf_de) comes with its field (Per language)
			if($this->alternates()->parentOf($field->name)) continue;
			$def = $this->def($field);
			if($def['kind'] === 'other') continue;
			$def['type'] = $field->type->className();
			$def['usedBy'] = array_values(array_filter(
				array_map(fn($t) => $t->name, $field->getTemplates()->getArray()),
				fn($name) => !str_starts_with($name, 'field-'),
			));
			$out[] = $def;
		}
		usort($out, fn($a, $b) => strcasecmp($a['label'], $b['label']));
		return $out;
	}

	/**
	 * May the builder offer or add this field?
	 */
	public function isOffered(Field $field): bool {
		if($field->flags & Field::flagSystem) return false;
		if(in_array($field->name, self::coreFields, true)) return false;
		if($field->type instanceof FieldtypeFieldsetClose) return false;
		return true;
	}

	/**
	 * Names of the other templates (not repeater templates) that use a field
	 *
	 * @param Field $field
	 * @param Template $template
	 * @return string[]
	 *
	 */
	public function sharedWith(Field $field, Template $template): array {
		$out = [];
		foreach($field->getTemplates() as $t) {
			/** @var Template $t */
			if($t->id === $template->id) continue;
			$out[] = $t->name;
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Checking                                                                           */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Check definitions before anything is changed
	 *
	 * Schema changes can't be rolled back (they change database tables), so everything is
	 * checked first and nothing is changed when there is an error.
	 *
	 * @param array $defs
	 * @param Template|null $template The template they are for (null: a new one)
	 * @param string $path Error key prefix ("fields")
	 * @param int $depth 0: a template's fields; 1: a repeater's
	 * @return array<string, string> Errors keyed by path ("fields.2.name")
	 *
	 */
	public function check(array $defs, ?Template $template, string $path = 'fields', int $depth = 0): array {
		$fields = $this->wire()->fields;
		$errors = [];
		$seen = [];
		if($depth === 0) $this->reserved = [];
		foreach(array_values($defs) as $i => $def) {
			$at = "$path.$i";
			if(!is_array($def)) {
				$errors[$at] = 'Must be a field definition';
				continue;
			}
			$name = (string) ($def['name'] ?? '');
			$kind = (string) ($def['kind'] ?? '');
			$new = !empty($def['new']);
			if(isset($seen[$name])) {
				$errors["$at.name"] = "Another field is named \"$name\"";
				continue;
			}
			$seen[$name] = true;

			if($new) {
				$parent = $this->alternates()->parentOf($name);
				if(!preg_match(self::namePattern, $name)) {
					$errors["$at.name"] = 'Lowercase letters, digits and _, starting with a letter';
				} else if($parent) {
					$errors["$at.name"] = "\"$name\" is the name of \"$parent->name\" in another language: turn on “File per language” on \"$parent->name\", or choose another name";
				} else if($fields->get($name) || $fields->isNative($name) || isset($this->reserved[$name])) {
					$errors["$at.name"] = "A field named \"$name\" exists: add it from the existing fields, or choose another name";
				} else if($kind === 'tab' && $fields->get($name . FieldtypeFieldsetOpen::fieldsetCloseIdentifier)) {
					$errors["$at.name"] = "A field named \"{$name}_END\" exists: choose another name";
				}
				if(!in_array($kind, self::newKinds, true)) {
					$errors["$at.kind"] = $kind === 'group'
						? 'Field groups are made in ProcessWire: add an existing one'
						: 'Unknown kind';
					continue;
				}
				$this->reserved[$name] = true;
			} else {
				$field = $name !== '' ? $fields->get($name) : null;
				if(!$field) {
					$errors["$at.name"] = "There is no field \"$name\"";
					continue;
				}
				if($name !== 'title' && !$this->isOffered($field)) {
					$errors["$at.name"] = "\"$name\" is a core field and can't be used here";
					continue;
				}
				$actual = $this->def($field)['kind'];
				if($actual === 'other' && (!$template || !$template->fieldgroup->hasField($field))) {
					$errors["$at.name"] = "\"$name\" can't be edited in the CMS: add it in ProcessWire";
					continue;
				}
				if($kind !== $actual) {
					$switch = $this->textKindSwitch($field, $actual, $kind, $template);
					if($switch !== null) {
						$errors["$at.kind"] = $switch;
						continue;
					}
				}
			}

			if($depth > 0 && in_array($kind, ['tab', 'repeater'], true)) {
				$errors["$at.kind"] = $kind === 'tab' ? 'No tabs in a repeater' : 'No repeaters in a repeater';
				continue;
			}
			if($kind === 'other' || $kind === 'tab' || $kind === 'group') continue;

			$width = $def['columnWidth'] ?? null;
			if($width !== null && (!is_numeric($width) || $width < 10 || $width > 100)) {
				$errors["$at.columnWidth"] = 'From 10 to 100';
			}
			if(($kind === 'image' || $kind === 'file') && !empty($def['multilanguage'])) {
				$conflict = $this->alternates()->conflict($name, $kind === 'image' ? 'FieldtypeImage' : 'FieldtypeFile');
				if($new && $conflict === null) {
					foreach($this->alternates()->names($name) as $altName) {
						if($fields->get($altName) || isset($this->reserved[$altName])) $conflict = "A field named \"$altName\" exists: choose another name";
					}
				}
				if($conflict !== null) $errors["$at.multilanguage"] = $conflict;
			}
			if(!$new && !$this->settingsEditable($fields->get($name), $template)) continue;

			// Settings of the field itself: new fields and fields only this template uses
			if($kind === 'options') {
				$values = [];
				foreach((array) ($def['options'] ?? []) as $option) {
					$value = trim((string) ($option['value'] ?? ''));
					if($value === '') continue;
					if(str_contains($value, '|') || str_contains($value, '=')) {
						$errors["$at.options"] = 'Option values can\'t contain | or =';
					}
					if(isset($values[$value])) $errors["$at.options"] = "Two options have the value \"$value\"";
					$values[$value] = true;
				}
				if(!$values) $errors["$at.options"] = 'Add at least one option';
			}
			if($kind === 'page') {
				foreach((array) ($def['templates'] ?? []) as $templateName) {
					if(!$this->wire()->templates->get((string) $templateName)) $errors["$at.templates"] = "There is no template \"$templateName\"";
				}
			}
			if($kind === 'repeater') {
				$sub = is_array($def['fields'] ?? null) ? $def['fields'] : [];
				if(!$sub) $errors["$at.fields"] = 'A repeater needs fields';
				$field = $new ? null : $fields->get($name);
				$repeaterTemplate = $field ? $field->type->getRepeaterTemplate($field) : null;
				$errors += $this->check($sub, $repeaterTemplate, "$at.fields", 1);
			}
		}
		return $errors;
	}

	/**
	 * Why an existing field can't change from one kind to another, or null when it can: between
	 * text, textarea and richtext, when no other template uses it (not `title`)
	 *
	 * @param Field $field
	 * @param string $from Its kind
	 * @param string $to The kind asked for
	 * @param Template|null $template
	 * @return string|null
	 *
	 */
	protected function textKindSwitch(Field $field, string $from, string $to, ?Template $template): ?string {
		$fixed = "\"$field->name\" is a field of kind $from";
		if(!in_array($from, self::textKinds, true) || !in_array($to, self::textKinds, true)) return $fixed;
		if($field->name === 'title') return '"title" stays a text field';
		if(!$this->textFieldtype($field, $to)) return "$fixed: its fieldtype can't change in the CMS";
		if(!$this->settingsEditable($field, $template)) {
			return "$fixed and other templates use it: change it in ProcessWire";
		}
		return null;
	}

	/**
	 * The core fieldtype a text field gets for a text kind (keeping whether it is translatable),
	 * or null when its fieldtype isn't one of the core text fieldtypes
	 */
	protected function textFieldtype(Field $field, string $kind): ?string {
		$types = [
			'FieldtypeText' => false, 'FieldtypeTextLanguage' => true,
			'FieldtypeTextarea' => false, 'FieldtypeTextareaLanguage' => true,
		];
		$class = $field->type->className();
		if(!isset($types[$class])) return null;
		$language = $types[$class] ? 'Language' : '';
		return ($kind === 'text' ? 'FieldtypeText' : 'FieldtypeTextarea') . $language;
	}

	/**
	 * Change an existing field from one text kind to another (check() allowed it): its
	 * fieldtype (text ↔ textarea, ProcessWire keeps the values) and input settings, and its
	 * values on every page converted between plain text and HTML (BlockSchema::convertText())
	 *
	 * @param Field $field
	 * @param array $def Its definition, with the new kind
	 *
	 */
	protected function changeTextKind(Field $field, array $def): void {
		$from = $this->def($field)['kind'];
		$to = (string) $def['kind'];
		$type = $this->textFieldtype($field, $to);
		if($from === $to || !$type) return;
		if($field->type->className() !== $type) {
			// ProcessWire copies the values to the new type's table and clears the field's
			// settings: they come back (language fallback, text formatters, tags, max length)
			$settings = $field->getArray();
			$field->type = $this->wire()->modules->get($type);
			$field->save();
			$field = $this->wire()->fields->get($field->id);
			foreach($settings as $key => $value) {
				if($field->get($key) === null) $field->set($key, $value);
			}
		}
		switch($to) {
			case 'text':
				$field->set('inputfieldClass', '');
				break;
			case 'textarea':
				$field->set('inputfieldClass', 'InputfieldTextarea');
				$field->set('contentType', FieldtypeTextarea::contentTypeUnknown);
				$field->set('rows', 5);
				break;
			case 'richtext':
				$field->set('inputfieldClass', 'InputfieldTinyMCE');
				$field->set('contentType', FieldtypeTextarea::contentTypeHTML);
				// Entities would show the HTML as text
				$field->set('textformatters', array_values(array_diff((array) $field->get('textformatters'), ['TextformatterEntities', 'TextformatterNewlineBR', 'TextformatterNewlineUL'])));
				break;
		}
		$field->save();
		if($from !== 'richtext' && $to !== 'richtext') return;

		// Values in every language column (data, data1012…) of every page
		$database = $this->wire()->database;
		$table = $database->escapeTable($field->getTable());
		$columns = array_values(array_filter($database->getColumns($table), fn($c) => preg_match('/^data\d*$/', $c)));
		$schema = $this->wire(new BlockSchema());
		$query = $database->query("SELECT pages_id, `" . implode('`, `', $columns) . "` FROM `$table`");
		$rows = $query->fetchAll(\PDO::FETCH_ASSOC);
		$query->closeCursor();
		foreach($rows as $row) {
			$set = [];
			foreach($columns as $column) {
				$text = $row[$column];
				if($text === null || $text === '') continue;
				$converted = $schema->convertText((string) $text, $from, ['kind' => $to, 'maxlength' => (int) $field->get('maxlength')]);
				if($converted !== $text) $set[$column] = $converted;
			}
			if(!$set) continue;
			$update = $database->prepare("UPDATE `$table` SET " . implode(', ', array_map(fn($c) => "`$c`=:$c", array_keys($set))) . ' WHERE pages_id=:id');
			foreach($set as $column => $text) $update->bindValue(":$column", $text);
			$update->bindValue(':id', (int) $row['pages_id'], \PDO::PARAM_INT);
			$update->execute();
		}
		$this->wire()->pages->uncacheAll();
	}

	/**
	 * Can a field's own settings change for this template? New fields, and fields no other
	 * template uses
	 */
	public function settingsEditable(?Field $field, ?Template $template): bool {
		if(!$field) return true;
		return $template !== null && !count($this->sharedWith($field, $template));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Writing                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Apply checked definitions to a template: create new fields, update fields only it uses,
	 * set the per-template labels, add, order and remove fields
	 *
	 * Call check() first; `title` stays first and can't be removed.
	 *
	 * @param Template $template
	 * @param array $defs
	 * @param bool $isRepeater The template is a repeater's (no title)
	 *
	 */
	public function apply(Template $template, array $defs, bool $isRepeater = false): void {
		$fields = $this->wire()->fields;
		$fieldgroup = $template->fieldgroup;
		$defs = array_values($defs);

		// title first, always (pages are listed by it)
		if(!$isRepeater) {
			$titleAt = null;
			foreach($defs as $i => $def) if(($def['name'] ?? '') === 'title') $titleAt = $i;
			$title = $titleAt !== null ? $defs[$titleAt] : ['name' => 'title', 'kind' => 'text'];
			if($titleAt !== null) unset($defs[$titleAt]);
			array_unshift($defs, $title);
		}

		// A field per language brings its alternates: they aren't listed on their own
		$alternateNames = [];
		foreach($defs as $def) {
			if($this->perLanguage($def)) $alternateNames = array_merge($alternateNames, array_values($this->alternates()->names((string) $def['name'])));
		}
		$defs = array_values(array_filter($defs, fn($def) => !in_array((string) ($def['name'] ?? ''), $alternateNames, true)));

		// The fields, created or updated, in order, with tab closes
		$order = [];
		$tabOpen = null;
		foreach($defs as $def) {
			$kind = (string) $def['kind'];
			$field = !empty($def['new']) ? $this->create($def) : $fields->get((string) $def['name']);
			if(!$field) continue;
			if(empty($def['new']) && in_array($kind, self::textKinds, true) && $this->def($field)['kind'] !== $kind) {
				$this->changeTextKind($field, $def);
				$field = $fields->get($field->id);
			}
			if(empty($def['new']) && $this->settingsEditable($field, $template) && !in_array($kind, ['tab', 'group', 'other'], true)) {
				$this->updateSettings($field, $def);
			}
			if($kind === 'tab') {
				if($tabOpen) $order[] = $tabOpen->type->getFieldsetCloseField($tabOpen, true);
				$tabOpen = $field;
			}
			$order[] = $field;
			// Per language: its alternates right after it (created when missing, its settings)
			if($this->perLanguage($def) && $this->alternates()->supports($field)) {
				foreach($this->alternates()->fields($field) as $alt) $order[] = $alt;
			}
			if($kind === 'repeater' && empty($def['new']) && $this->settingsEditable($field, $template) && is_array($def['fields'] ?? null)) {
				$this->apply($field->type->getRepeaterTemplate($field), $def['fields'], true);
				$this->syncRepeaterFields($field);
			}
		}
		if($tabOpen) $order[] = $tabOpen->type->getFieldsetCloseField($tabOpen, true);

		// Add, order, remove
		$keep = [];
		foreach($order as $field) $keep[$field->id] = true;
		foreach($fieldgroup->getArray() as $field) {
			/** @var Field $field */
			if(isset($keep[$field->id])) continue;
			if($field->name === 'title' && !$isRepeater) continue;
			// Closes of fieldsets the builder lists as `other` stay with their fieldset
			if($field->type instanceof FieldtypeFieldsetClose && !$this->isTabClose($field)) continue;
			$fieldgroup->remove($field);
		}
		foreach($order as $field) {
			if(!$fieldgroup->has($field)) $fieldgroup->add($field);
		}
		$previous = null;
		foreach($order as $field) {
			if($previous) $fieldgroup->insertAfter($field, $previous);
			else $fieldgroup->prepend($field);
			$previous = $field;
		}
		$fieldgroup->save();

		// Per-template label, description, notes, required, width
		foreach($defs as $def) {
			if(in_array($def['kind'], ['other'], true)) continue;
			$field = $fields->get((string) $def['name']);
			if(!$field || !$fieldgroup->hasField($field)) continue;
			$ctx = $fieldgroup->getFieldContext($field);
			$ctx->label = trim((string) ($def['label'] ?? '')) ?: $field->name;
			if($def['kind'] !== 'tab') {
				$ctx->description = trim((string) ($def['description'] ?? ''));
				$ctx->notes = trim((string) ($def['notes'] ?? ''));
				$ctx->required = !empty($def['required']) ? 1 : 0;
				$width = (int) ($def['columnWidth'] ?? 100);
				$ctx->columnWidth = $width > 0 && $width < 100 ? $width : 100;
			}
			$fieldgroup->saveFieldContext($ctx);
			if($this->perLanguage($def)) $this->alternates()->label($template, $field);
		}
	}

	/**
	 * Is a definition a file or image field per language (with language alternates)?
	 */
	protected function perLanguage(array $def): bool {
		return in_array($def['kind'] ?? '', ['image', 'file'], true) && !empty($def['multilanguage']) && $this->alternates()->languages() !== [];
	}

	/**
	 * Create a field from a definition
	 *
	 * @param array $def
	 * @return Field
	 *
	 */
	protected function create(array $def): Field {
		$kind = (string) $def['kind'];
		$languages = $this->wire()->languages;
		$multilanguage = in_array($kind, self::textKinds, true) && ($def['multilanguage'] ?? true) !== false
			&& $languages && $this->wire()->modules->isInstalled('LanguageSupportFields');
		$types = [
			'text' => $multilanguage ? 'FieldtypeTextLanguage' : 'FieldtypeText',
			'textarea' => $multilanguage ? 'FieldtypeTextareaLanguage' : 'FieldtypeTextarea',
			'richtext' => $multilanguage ? 'FieldtypeTextareaLanguage' : 'FieldtypeTextarea',
			'integer' => 'FieldtypeInteger',
			'decimal' => 'FieldtypeDecimal',
			'checkbox' => 'FieldtypeCheckbox',
			'toggle' => 'FieldtypeToggle',
			'options' => 'FieldtypeOptions',
			'datetime' => 'FieldtypeDatetime',
			'email' => 'FieldtypeEmail',
			'url' => 'FieldtypeURL',
			'page' => 'FieldtypePage',
			'image' => 'FieldtypeImage',
			'file' => 'FieldtypeFile',
			'repeater' => 'FieldtypeRepeater',
			'tab' => 'FieldtypeFieldsetTabOpen',
		];
		$field = $this->wire(new Field());
		$field->type = $this->wire()->modules->get($types[$kind]);
		$field->name = (string) $def['name'];
		$field->label = trim((string) ($def['label'] ?? '')) ?: $field->name;
		if($kind !== 'tab') {
			$field->description = trim((string) ($def['description'] ?? ''));
			$field->notes = trim((string) ($def['notes'] ?? ''));
		}
		$field->tags = 'collections';

		switch($kind) {
			case 'textarea':
				$field->set('inputfieldClass', 'InputfieldTextarea');
				$field->set('contentType', FieldtypeTextarea::contentTypeUnknown);
				$field->set('rows', 5);
				break;
			case 'richtext':
				$field->set('inputfieldClass', 'InputfieldTinyMCE');
				$field->set('contentType', FieldtypeTextarea::contentTypeHTML);
				break;
			case 'integer':
				$field->set('zeroNotEmpty', 0);
				break;
			case 'decimal':
				$field->set('digits', 10);
				$field->set('precision', 2);
				break;
			case 'datetime':
				$field->set('dateOutputFormat', 'Y-m-d');
				$field->set('dateInputFormat', 'Y-m-d');
				$field->set('datepicker', InputfieldDatetime::datepickerFocus);
				$field->set('inputType', 'text');
				break;
			case 'image':
				$field->set('extensions', self::imageExtensions);
				$field->set('outputFormat', FieldtypeFile::outputFormatArray);
				break;
			case 'file':
				$field->set('extensions', self::fileExtensions);
				$field->set('outputFormat', FieldtypeFile::outputFormatArray);
				break;
		}
		$field->save();
		if($kind === 'tab') {
			$field->type->getFieldsetCloseField($field, true);
			return $field;
		}
		$this->updateSettings($field, $def);
		if($kind === 'repeater') {
			$this->apply($field->type->getRepeaterTemplate($field), (array) ($def['fields'] ?? []), true);
			$this->syncRepeaterFields($field);
		}
		return $field;
	}

	/**
	 * Set a field's own settings from a definition (new fields and fields only one template uses)
	 *
	 * @param Field $field
	 * @param array $def
	 *
	 */
	protected function updateSettings(Field $field, array $def): void {
		$kind = (string) $def['kind'];
		if(in_array($kind, self::textKinds, true)) {
			$max = (int) ($def['maxlength'] ?? 0);
			$field->set('maxlength', $max > 0 ? $max : ($kind === 'text' ? 2048 : 0));
		}
		if($kind === 'integer' || $kind === 'decimal') {
			foreach(['min', 'max'] as $key) {
				$value = $def[$key] ?? null;
				$field->set($key, is_numeric($value) ? $value + 0 : '');
			}
		}
		if($kind === 'options') {
			$multiple = !empty($def['multiple']);
			$field->set('inputfieldClass', $multiple ? 'InputfieldCheckboxes' : 'InputfieldSelect');
			$field->save();
			$this->setOptions($field, (array) ($def['options'] ?? []));
		}
		if($kind === 'page') {
			$multiple = !empty($def['multiple']);
			$field->set('derefAsPage', $multiple ? FieldtypePage::derefAsPageArray : FieldtypePage::derefAsPageOrNullPage);
			$field->set('inputfield', $multiple ? 'InputfieldPageListSelectMultiple' : 'InputfieldPageListSelect');
			$ids = [];
			foreach((array) ($def['templates'] ?? []) as $name) {
				$template = $this->wire()->templates->get((string) $name);
				if($template) $ids[] = $template->id;
			}
			$field->set('template_ids', $ids);
			$field->set('template_id', 0);
		}
		if($kind === 'image' || $kind === 'file') {
			$field->set('maxFiles', max(0, (int) ($def['maxFiles'] ?? 0)));
		}
		if($kind === 'repeater') {
			$field->set('repeaterMaxItems', max(0, (int) ($def['maxItems'] ?? 0)));
		}
		$field->save();
	}

	/**
	 * Set an options field's options, keeping the IDs of options whose value stays (values on
	 * pages are option IDs)
	 *
	 * @param Field $field
	 * @param array $options [ { value, title } ]
	 *
	 */
	protected function setOptions(Field $field, array $options): void {
		/** @var SelectableOptionManager $manager */
		$manager = $this->wire()->modules->get('SelectableOptionManager');
		$ids = [];
		foreach($manager->getOptions($field) as $option) {
			$ids[(string) ($option->value !== '' ? $option->value : $option->title)] = (int) $option->id;
		}
		$lines = [];
		foreach($options as $option) {
			$value = trim((string) ($option['value'] ?? ''));
			if($value === '') continue;
			$title = str_replace(["\n", "\r", '|'], ' ', trim((string) ($option['title'] ?? '')) ?: $value);
			$lines[] = (isset($ids[$value]) ? $ids[$value] . '=' : '') . "$value|$title";
		}
		$manager->setOptionsString($field, implode("\n", $lines), true);
	}

	/**
	 * Keep a repeater's `repeaterFields` setting in step with its template's fields
	 */
	protected function syncRepeaterFields(Field $field): void {
		$template = $field->type->getRepeaterTemplate($field);
		$field->set('repeaterFields', array_map(fn($f) => $f->id, $template->fieldgroup->getArray()));
		$field->save();
	}

	/**
	 * Is the field the close of a tab (placed by apply(), not listed)?
	 */
	protected function isTabClose(Field $field): bool {
		if(!$field->type instanceof FieldtypeFieldsetClose) return false;
		$open = $this->wire()->fields->get(substr($field->name, 0, -strlen(FieldtypeFieldsetOpen::fieldsetCloseIdentifier)));
		return $open && $open->type instanceof FieldtypeFieldsetTabOpen;
	}
}
