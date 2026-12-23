<?php namespace ProcessWire;

/**
 * Block schemas and block values (see site/AGENTS.md, "Blocks")
 *
 * A block type (`block` page) holds its schema in `json_schema`:
 *
 * ~~~~~
 * { "fields": [
 *   { "name": "headline", "kind": "text", "label": "Headline", "required": true },
 *   { "name": "image", "kind": "image", "maxFiles": 1 },
 *   { "name": "cards", "kind": "repeater", "fields": [ { "name": "title", "kind": "text" } ] }
 * ] }
 * ~~~~~
 *
 * Field definitions use the keys of JsonApi's field descriptions (`GET /api/pw/fields/{name}/`),
 * so the CMS renders block fields with the same components as page fields:
 *
 * - name: [a-z][a-z0-9_]*, unique, never changes once content exists
 * - kind: text, textarea, richtext, integer, decimal, checkbox, toggle, options, datetime,
 *   email, url, page, datatable, image, file, repeater (a list of items with sub-`fields`, one level)
 *   Between text, textarea and richtext a kind may change with content: the values are
 *   converted (textKindChanges(), convertValues())
 * - label, description, notes, columnWidth (10-100): form only
 * - required: a value is needed (the default language for multi-language text), once the block
 *   has any content (an empty block is a placeholder). For image and file only enforced by the
 *   CMS form: files are uploaded after the block is saved
 * - multilanguage: text kinds; default true. Values are { "default": "…", "de": "…" }
 * - maxlength (text kinds), min / max (integer, decimal), maxItems (repeater)
 * - options (options): [ { "value": "left", "title": "Left" } ]; multiple: several values
 * - templates (page): template names the pages must use (e.g. ["collection"]); multiple
 * - collections (page): names of the website's collections whose items can be chosen (e.g.
 *   ["team"]), instead of templates: every collection's items have the same template
 * - datatable: one data table of the website (`data_table` page, DataTablePage); the public API
 *   returns the table itself ({ name, title, columns, rows }), null when it isn't public
 * - maxFiles (image, file): 1 for a single file; 0 for any number
 * - multilanguage (image, file): a file per language; default false (one for all languages).
 *   Values are { "default": "a.pdf", "de": "a-de.pdf" } (lists when maxFiles isn't 1); a
 *   language without files uses the default language's
 * - group: a field group, `field` = the name of a FieldsetPage field (e.g. "button"). Its
 *   fields are that FieldsetPage's fields, mapped to these kinds (groupDef()), repeaters and
 *   nested groups included, so a group is defined once in ProcessWire and reused by page
 *   templates and block types. The block builder offers every FieldsetPage field.
 *   The value is an object keyed by the group's field names.
 * - tab: layout only, like a ProcessWire tab: the fields after it (until the next tab) are on
 *   that tab in the form; fields before the first tab are on a "Content" tab. Top level only;
 *   it has no value (left out of json_data and of the API's data).
 *
 * Values of a block on a page (`json_data` of a `blocks` repeater item) are an object keyed
 * by field name. Stored forms: text kinds a string or { language: string }; integer/decimal a
 * number; checkbox/toggle a boolean; options a value or list; datetime an ISO 8601 string;
 * page an ID or list of IDs; datatable an ID; image/file a basename or list of basenames of files in the
 * item's `images` / `files` field (per language: { language: basename or list }); repeater a list
 * of objects.
 *
 * Globals (`global` pages under a website's `globals/`) and custom pages (`custom-page` pages
 * under its `pages/`) use the same formats: the schema in their `json_schema`, the values in
 * their `json_data`, files in their own `images` / `files`. So do collections (`collection` pages,
 * CollectionPage): the schema in the collection's `json_schema`, the values and files in each of
 * its items (`collection_item` pages).
 *
 */
class BlockSchema extends Wire {

	const kinds = [
		'text', 'textarea', 'richtext', 'integer', 'decimal', 'checkbox', 'toggle', 'options',
		'datetime', 'email', 'url', 'page', 'datatable', 'image', 'file', 'repeater', 'group', 'tab',
	];

	const textKinds = ['text', 'textarea', 'richtext'];

	const namePattern = '/^[a-z][a-z0-9_]{0,63}$/';

	/* ---------------------------------------------------------------------------------- */
	/* Schema                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Parse, check and normalize a block type's schema
	 *
	 * @param string $json The block type's or global's json_schema
	 * @return array{fields: array} Normalized schema
	 * @throws WebsiteRuleException With errors keyed by path ("fields.2.kind")
	 *
	 */
	public static function parseSchema(string $json): array {
		$json = trim($json);
		if($json === '') return ['fields' => []];
		$data = json_decode($json, true);
		if(!is_array($data) || (array_is_list($data) && $data !== [])) {
			throw new WebsiteRuleException('The block schema must be a JSON object', ['json_schema' => 'Must be a JSON object with "fields"']);
		}
		$errors = [];
		$defs = $data['fields'] ?? [];
		if(!is_array($defs) || !array_is_list($defs)) {
			$errors['fields'] = 'Must be a list of field definitions';
			$defs = [];
		}
		$fields = self::normalizeDefs($defs, 'fields', 0, $errors);
		if(count($errors)) throw new WebsiteRuleException('Invalid block schema: ' . implode('; ', array_map(fn($k, $v) => "$k: $v", array_keys($errors), $errors)), $errors);
		return ['fields' => $fields];
	}

	/**
	 * The schema of a block type, or null when it has none or it is invalid
	 *
	 * @param Page $blockType
	 * @return array|null
	 *
	 */
	public static function schemaOf(Page $blockType): ?array {
		if(!$blockType->id) return null;
		try {
			return self::parseSchema((string) $blockType->getUnformatted('json_schema'));
		} catch(WebsiteRuleException $e) {
			return null;
		}
	}

	/**
	 * @param array $defs
	 * @param string $path
	 * @param int $depth 0 for the block, 1 inside a repeater
	 * @param array $errors
	 * @return array
	 *
	 */
	protected static function normalizeDefs(array $defs, string $path, int $depth, array &$errors): array {
		$out = [];
		$names = [];
		foreach($defs as $i => $def) {
			$p = "$path.$i";
			if(!is_array($def)) { $errors[$p] = 'Must be an object'; continue; }
			$name = (string) ($def['name'] ?? '');
			$kind = (string) ($def['kind'] ?? '');
			if(!preg_match(self::namePattern, $name)) { $errors["$p.name"] = 'Lowercase letters, digits and _, starting with a letter'; continue; }
			if(isset($names[$name])) { $errors["$p.name"] = "Duplicate name \"$name\""; continue; }
			$names[$name] = true;
			if(!in_array($kind, self::kinds, true)) { $errors["$p.kind"] = 'One of: ' . implode(', ', self::kinds); continue; }
			if($kind === 'repeater' && $depth > 0) { $errors["$p.kind"] = 'Repeaters can not be nested'; continue; }
			if($kind === 'tab') {
				// Layout only: a name and a label, no value
				if($depth > 0) { $errors["$p.kind"] = 'Tabs only at the top level of a block'; continue; }
				$out[] = ['name' => $name, 'kind' => 'tab', 'label' => trim((string) ($def['label'] ?? '')) ?: ucfirst(str_replace('_', ' ', $name))];
				continue;
			}
			$group = null;
			if($kind === 'group') {
				$group = self::groupDef((string) ($def['field'] ?? ''));
				if(!$group) { $errors["$p.field"] = 'Not a field group (FieldsetPage field)'; continue; }
			}

			$field = ['name' => $name, 'kind' => $kind, 'label' => trim((string) ($def['label'] ?? '')) ?: ($group['label'] ?? ucfirst(str_replace('_', ' ', $name)))];
			if($group) $field['field'] = $group['name'];
			foreach(['description', 'notes'] as $key) {
				if(isset($def[$key]) && trim((string) $def[$key]) !== '') $field[$key] = (string) $def[$key];
			}
			if(!empty($def['required'])) $field['required'] = true;
			if(isset($def['columnWidth'])) $field['columnWidth'] = max(10, min(100, (int) $def['columnWidth']));

			if(in_array($kind, self::textKinds, true)) {
				$field['multilanguage'] = array_key_exists('multilanguage', $def) ? (bool) $def['multilanguage'] : true;
				if(!empty($def['maxlength'])) $field['maxlength'] = max(1, (int) $def['maxlength']);
			}
			if($kind === 'integer' || $kind === 'decimal') {
				foreach(['min', 'max'] as $key) {
					if(isset($def[$key]) && is_numeric($def[$key])) $field[$key] = $kind === 'integer' ? (int) $def[$key] : (float) $def[$key];
				}
			}
			if($kind === 'options') {
				$options = [];
				foreach((array) ($def['options'] ?? []) as $j => $option) {
					$value = is_array($option) ? (string) ($option['value'] ?? '') : (string) $option;
					if($value === '') { $errors["$p.options.$j"] = 'Needs a value'; continue; }
					$options[] = ['value' => $value, 'title' => is_array($option) && isset($option['title']) ? (string) $option['title'] : $value];
				}
				if(!count($options)) $errors["$p.options"] = 'At least one option';
				$field['options'] = $options;
				$field['multiple'] = !empty($def['multiple']);
			}
			if($kind === 'page') {
				$field['templates'] = array_values(array_filter(array_map('strval', (array) ($def['templates'] ?? [])), 'strlen'));
				$collections = array_values(array_unique(array_filter(array_map('strval', (array) ($def['collections'] ?? [])), 'strlen')));
				if(count($collections)) {
					$field['templates'] = [];
					$field['collections'] = $collections;
				}
				$field['multiple'] = !empty($def['multiple']);
			}
			if($kind === 'image' || $kind === 'file') {
				$field['maxFiles'] = max(0, (int) ($def['maxFiles'] ?? 0));
				if(!empty($def['multilanguage'])) $field['multilanguage'] = true;
			}
			if($kind === 'repeater') {
				$sub = $def['fields'] ?? [];
				if(!is_array($sub) || !array_is_list($sub) || !count($sub)) {
					$errors["$p.fields"] = 'A repeater needs fields';
					$sub = [];
				}
				$field['fields'] = self::normalizeDefs($sub, "$p.fields", $depth + 1, $errors);
				if(!empty($def['maxItems'])) $field['maxItems'] = max(1, (int) $def['maxItems']);
			}
			$out[] = $field;
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Field groups (FieldsetPage fields)                                                 */
	/* ---------------------------------------------------------------------------------- */

	/** Field kinds (JsonApi::fieldKind) a group may hold, mapped to block kinds */
	const groupKinds = [
		'text' => 'text', 'textarea' => 'textarea', 'richtext' => 'richtext', 'integer' => 'integer',
		'decimal' => 'decimal', 'float' => 'decimal', 'checkbox' => 'checkbox', 'toggle' => 'toggle',
		'options' => 'options', 'datetime' => 'datetime', 'email' => 'email', 'url' => 'url',
		'page' => 'page', 'image' => 'image', 'file' => 'file', 'repeater' => 'repeater',
		'fieldsetPage' => 'group',
	];

	/** @var array<string, array|null> groupDef() results of this request */
	protected static array $groupCache = [];

	/**
	 * A field group: a FieldsetPage field as block field definitions
	 *
	 * `{ name, label, description, fields: [definitions] }`, the fields from the
	 * FieldsetPage's template with their template context (labels, required, column widths).
	 * A repeater in it becomes a `repeater` with its fields, another FieldsetPage a `group`
	 * (e.g. a slider: a repeater of slides, each with an image, a text and a button group).
	 * Fields of kinds a block can't hold are left out.
	 *
	 * @param string $name Name of a FieldsetPage field
	 * @return array|null Null when there is no such FieldsetPage field
	 *
	 */
	public static function groupDef(string $name): ?array {
		if(array_key_exists($name, self::$groupCache)) return self::$groupCache[$name];
		$field = $name !== '' ? wire()->fields->get($name) : null;
		if(!$field || !$field->type instanceof FieldtypeFieldsetPage) return self::$groupCache[$name] = null;
		self::$groupCache[$name] = null; // a group that contains itself maps to nothing inside
		return self::$groupCache[$name] = [
			'name' => $field->name,
			'label' => $field->getLabel() ?: $field->name,
			'description' => (string) $field->getDescription(),
			'fields' => self::mapFields($field->type->getRepeaterTemplate($field)),
		];
	}

	/**
	 * The fields of a template (a FieldsetPage's or repeater's) as block field definitions
	 *
	 * @param Template $template
	 * @return array
	 *
	 */
	protected static function mapFields(Template $template): array {
		// A file field with language alternates (pdf, pdf_de) is one field, per language
		$perLanguage = wire(new LanguageAlternates())->of($template);
		$alternateNames = array_merge([], ...array_values($perLanguage));
		$fields = [];
		foreach($template->fieldgroup as $sub) {
			if(in_array($sub->name, $alternateNames, true)) continue;
			$def = self::fieldDef($template->fieldgroup->getFieldContext($sub) ?: $sub);
			if(!$def) continue;
			if(isset($perLanguage[$sub->name]) && in_array($def['kind'], ['image', 'file'], true)) $def['multilanguage'] = true;
			$fields[] = $def;
		}
		return $fields;
	}

	/**
	 * One field (in its template context) as a block field definition
	 *
	 * @param Field $sub The field, in its template's context for labels, required and widths
	 * @return array|null Null for fields of kinds a block can't hold
	 *
	 */
	public static function fieldDef(Field $sub): ?array {
		$wire = wire();
		/** @var JsonApi $jsonApi */
		$jsonApi = $wire->modules->get('JsonApi');
		$kind = self::groupKinds[$jsonApi->fieldKind($sub)] ?? null;
		if(!$kind) return null;
		$def = ['name' => $sub->name, 'kind' => $kind, 'label' => $sub->getLabel() ?: $sub->name];
		if($sub->getDescription()) $def['description'] = $sub->getDescription();
		if($sub->getNotes()) $def['notes'] = $sub->getNotes();
		if($sub->required) $def['required'] = true;
		if((int) $sub->columnWidth && (int) $sub->columnWidth < 100) $def['columnWidth'] = (int) $sub->columnWidth;
		if(in_array($kind, self::textKinds, true)) {
			$def['multilanguage'] = $sub->type instanceof FieldtypeLanguageInterface;
			if((int) $sub->get('maxlength')) $def['maxlength'] = (int) $sub->get('maxlength');
		}
		if($kind === 'integer' || $kind === 'decimal') {
			foreach(['min', 'max'] as $key) {
				$value = $sub->get($key);
				if($value !== null && $value !== '') $def[$key] = $value + 0;
			}
		}
		if($kind === 'options') {
			$def['options'] = [];
			foreach($wire->modules->get('SelectableOptionManager')->getOptions($sub) as $option) {
				$def['options'][] = ['value' => (string) ($option->value !== '' ? $option->value : $option->title), 'title' => (string) $option->title];
			}
			$class = (string) ($sub->get('inputfieldClass') ?: 'InputfieldSelect');
			$def['multiple'] = in_array('InputfieldHasArrayValue', wireClassImplements($class), true);
		}
		if($kind === 'page') {
			$ids = array_filter(array_merge((array) $sub->get('template_ids'), [(int) $sub->get('template_id')]));
			$def['templates'] = array_values(array_filter(array_map(fn($id) => $wire->templates->get((int) $id)?->name, $ids)));
			$def['multiple'] = (int) $sub->get('derefAsPage') === FieldtypePage::derefAsPageArray;
		}
		if($kind === 'image' || $kind === 'file') $def['maxFiles'] = (int) $sub->get('maxFiles');
		if($kind === 'repeater') {
			$def['fields'] = self::mapFields($sub->type->getRepeaterTemplate($sub));
			if((int) $sub->get('repeaterMaxItems')) $def['maxItems'] = (int) $sub->get('repeaterMaxItems');
		}
		if($kind === 'group') {
			if(!self::groupDef($sub->name)) return null;
			$def['field'] = $sub->name;
		}
		return $def;
	}

	/**
	 * Every field group (FieldsetPage field), for the block builder: a FieldsetPage made in the
	 * admin (e.g. a slider) is a field type for block types right away
	 *
	 * @return array[] groupDef() of each
	 *
	 */
	public static function groups(): array {
		$out = [];
		foreach(wire()->fields as $field) {
			if($field->type instanceof FieldtypeFieldsetPage && ($group = self::groupDef($field->name))) $out[] = $group;
		}
		return $out;
	}

	/**
	 * A schema with each group's fields filled in (`fields` on group definitions), for clients
	 * that read the schema (the public API's block types)
	 *
	 * @param array $schema
	 * @return array
	 *
	 */
	public static function expand(array $schema): array {
		$walk = function(array $defs, int $depth = 0) use (&$walk) {
			if($depth > 8) return $defs;
			foreach($defs as $i => $def) {
				if($def['kind'] === 'group') $defs[$i]['fields'] = $walk(self::groupDef((string) ($def['field'] ?? ''))['fields'] ?? [], $depth + 1);
				if($def['kind'] === 'repeater') $defs[$i]['fields'] = $walk($def['fields'] ?? [], $depth + 1);
			}
			return $defs;
		};
		$schema['fields'] = $walk($schema['fields'] ?? []);
		return $schema;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Values: normalize on save                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Check and normalize a block's values against its schema (on save)
	 *
	 * Drops values of fields the schema doesn't have; converts values to their stored form.
	 *
	 * @param array $schema From parseSchema()
	 * @param mixed $values Decoded json_data of the block
	 * @param Page $item The page holding the values and their images and files: blocks page, global, custom page or collection item
	 * @param WebsitePage $website
	 * @param bool $allowEmpty Without any content nothing is required (false: a published collection item)
	 * @return array Normalized values
	 * @throws WebsiteRuleException With errors keyed by "json_data.{path}"
	 *
	 */
	public function normalizeValues(array $schema, mixed $values, Page $item, WebsitePage $website, bool $allowEmpty = true): array {
		$errors = [];
		$noun = $item instanceof RepeaterPage ? 'Block content' : 'Content';
		if(!is_array($values) || (array_is_list($values) && $values !== [])) {
			throw new WebsiteRuleException("$noun must be a JSON object", ['json_data' => 'Must be a JSON object']);
		}
		// A block without any content is a placeholder (just added in the CMS, files can be
		// uploaded to it): nothing is required yet, and the public API leaves it out
		if($values === [] && $allowEmpty) return [];
		$languages = $website->languageNames() ?: ['default'];
		$out = $this->normalizeLevel($schema['fields'], $values, $item, $website, $languages, '', $errors);
		if(count($errors)) {
			$keyed = [];
			foreach($errors as $path => $message) $keyed["json_data.$path"] = $message;
			throw new WebsiteRuleException('Invalid ' . lcfirst($noun) . ': ' . implode('; ', array_map(fn($k, $v) => "$k: $v", array_keys($errors), $errors)), $keyed);
		}
		return $out;
	}

	/**
	 * @return array
	 */
	protected function normalizeLevel(array $defs, array $values, Page $item, WebsitePage $website, array $languages, string $path, array &$errors): array {
		$out = [];
		foreach($defs as $def) {
			if($def['kind'] === 'tab') continue; // layout, no value
			$name = $def['name'];
			$p = $path === '' ? $name : "$path.$name";
			$value = $values[$name] ?? null;
			$value = $this->normalizeValue($def, $value, $item, $website, $languages, $p, $errors);
			if($this->isEmpty($def, $value, $languages)) {
				// Files are uploaded to a saved block, after it is created: the CMS form
				// enforces their `required`, the server can't on the first save
				if(!empty($def['required']) && $def['kind'] !== 'image' && $def['kind'] !== 'file' && !isset($errors[$p])) $errors[$p] = 'Required';
				continue;
			}
			$out[$name] = $value;
		}
		return $out;
	}

	/**
	 * @return mixed The stored form, or null when empty or invalid (an error is added)
	 */
	protected function normalizeValue(array $def, mixed $value, Page $item, WebsitePage $website, array $languages, string $path, array &$errors): mixed {
		if($value === null || $value === '' || $value === []) return null;
		$sanitizer = $this->wire()->sanitizer;
		$kind = $def['kind'];

		switch($kind) {
			case 'text':
			case 'textarea':
			case 'richtext':
				$clean = fn($text) => is_scalar($text) ? $this->cleanText($def, (string) $text) : null;
				if(!empty($def['multilanguage'])) {
					// A plain string is the website's default language
					if(!is_array($value)) $value = [$languages[0] => $value];
					$out = [];
					foreach($value as $language => $text) {
						if(!in_array($language, $languages, true)) continue;
						$text = $clean($text);
						if($text !== null && $text !== '') $out[$language] = $text;
					}
					return $out ?: null;
				}
				if(is_array($value)) $value = $value[$languages[0]] ?? reset($value);
				$text = $clean($value);
				if($text === null) { $errors[$path] = 'Expected text'; return null; }
				return $text === '' ? null : $text;

			case 'integer':
			case 'decimal':
				if(!is_numeric($value) || ($kind === 'integer' && filter_var($value, FILTER_VALIDATE_INT) === false)) {
					$errors[$path] = $kind === 'integer' ? 'Expected a whole number' : 'Expected a number';
					return null;
				}
				$number = $kind === 'integer' ? (int) $value : (float) $value;
				if(isset($def['min']) && $number < $def['min']) { $errors[$path] = "Must be at least $def[min]"; return null; }
				if(isset($def['max']) && $number > $def['max']) { $errors[$path] = "Must be at most $def[max]"; return null; }
				return $number;

			case 'checkbox':
			case 'toggle':
				return (bool) filter_var($value, FILTER_VALIDATE_BOOLEAN);

			case 'options':
				$allowed = array_column($def['options'], 'value');
				$list = is_array($value) ? $value : [$value];
				$list = array_values(array_unique(array_map('strval', $list)));
				$bad = array_diff($list, $allowed);
				if(count($bad)) { $errors[$path] = 'Not an option: ' . implode(', ', $bad); return null; }
				return !empty($def['multiple']) ? $list : ($list[0] ?? null);

			case 'datetime':
				$time = is_int($value) ? $value : strtotime((string) $value);
				if(!$time) { $errors[$path] = 'Expected a date'; return null; }
				return date('c', $time);

			case 'email':
				$email = $sanitizer->email((string) $value);
				if($email === '') { $errors[$path] = 'Not a valid email address'; return null; }
				return $email;

			case 'url':
				$url = $sanitizer->url((string) $value, ['allowRelative' => true, 'allowIDN' => true]);
				if($url === '') { $errors[$path] = 'Not a valid address'; return null; }
				return $url;

			case 'page':
				$ids = is_array($value) ? $value : [$value];
				$out = [];
				$websites = Websites::instance();
				foreach($ids as $id) {
					if(is_array($id)) $id = $id['id'] ?? 0;
					$page = ctype_digit((string) $id) ? $this->wire()->pages->get((int) $id) : null;
					if(!$page || !$page->id) { $errors[$path] = "Page not found: $id"; continue; }
					if(!Websites::same($websites->websiteOf($page), $website)) { $errors[$path] = 'Only pages of this website'; continue; }
					if(!empty($def['templates']) && !in_array($page->template->name, $def['templates'], true)) {
						$errors[$path] = 'Must use template: ' . implode(', ', $def['templates']);
						continue;
					}
					if(!empty($def['collections']) && ($page->template->name !== Websites::collectionItemTemplate || !in_array($page->parent->name, $def['collections'], true))) {
						$errors[$path] = 'Must be an item of: ' . implode(', ', $def['collections']);
						continue;
					}
					$out[] = $page->id;
				}
				$out = array_values(array_unique($out));
				return !empty($def['multiple']) ? $out : ($out[0] ?? null);

			case 'datatable':
				$id = is_array($value) ? ($value['id'] ?? 0) : $value;
				$table = ctype_digit((string) $id) ? $this->wire()->pages->get((int) $id) : null;
				if(!$table instanceof DataTablePage) { $errors[$path] = "Not a data table: $id"; return null; }
				if(!Websites::same(Websites::instance()->websiteOf($table), $website)) { $errors[$path] = 'Only data tables of this website'; return null; }
				return $table->id;

			case 'image':
			case 'file':
				if(!empty($def['multilanguage'])) {
					// Per language: a plain value (a basename or a list) is the default language's
					if(!is_array($value) || array_is_list($value)) $value = [$languages[0] => $value];
					$one = ['multilanguage' => false] + $def;
					$out = [];
					foreach($value as $language => $files) {
						if(!in_array($language, $languages, true)) continue;
						$files = $this->normalizeValue($one, $files, $item, $website, $languages, "$path.$language", $errors);
						if($files !== null && $files !== []) $out[$language] = $files;
					}
					return $out ?: null;
				}
				// One for all languages: per-language values (the field was per language) keep
				// the default language's
				if(is_array($value) && !array_is_list($value) && !isset($value['basename'])) $value = $value[$languages[0]] ?? null;
				if($value === null || $value === '' || $value === []) return null;
				$fieldName = $kind === 'image' ? 'images' : 'files';
				$files = $item->getUnformatted($fieldName);
				$list = is_array($value) && array_is_list($value) ? $value : [$value];
				$out = [];
				foreach($list as $basename) {
					if(is_array($basename)) $basename = $basename['basename'] ?? '';
					$basename = basename((string) $basename);
					if(!$files instanceof Pagefiles || !$files->get($basename)) {
						$errors[$path] = "\"$basename\" is not in $fieldName (upload it first)";
						continue;
					}
					$out[] = $basename;
				}
				$max = (int) ($def['maxFiles'] ?? 0);
				if($max === 1) return $out[0] ?? null;
				if($max > 1 && count($out) > $max) { $errors[$path] = "At most $max files"; return null; }
				return $out;

			case 'group':
				$group = self::groupDef((string) ($def['field'] ?? ''));
				if(!$group) return null;
				if(!is_array($value) || array_is_list($value)) { $errors[$path] = 'Expected an object'; return null; }
				return $this->normalizeLevel($group['fields'], $value, $item, $website, $languages, $path, $errors) ?: null;

			case 'repeater':
				if(!is_array($value) || !array_is_list($value)) { $errors[$path] = 'Expected a list'; return null; }
				if(!empty($def['maxItems']) && count($value) > $def['maxItems']) { $errors[$path] = "At most $def[maxItems] items"; return null; }
				$out = [];
				foreach($value as $i => $row) {
					if(!is_array($row)) { $errors["$path.$i"] = 'Expected an object'; continue; }
					$out[] = $this->normalizeLevel($def['fields'], $row, $item, $website, $languages, "$path.$i", $errors);
				}
				return $out;
		}
		return null;
	}

	/**
	 * Is a normalized value empty? Multi-language text: the default language is what counts.
	 * Files per language: any language's.
	 */
	protected function isEmpty(array $def, mixed $value, array $languages): bool {
		if($value === null || $value === '' || $value === []) return true;
		if(in_array($def['kind'], ['image', 'file'], true)) return false;
		if(!empty($def['multilanguage']) && is_array($value)) return !isset($value[$languages[0]]) || $value[$languages[0]] === '';
		return false;
	}

	/**
	 * A text kind's value as stored: one line (text), plain text (textarea) or purified HTML
	 * (richtext), within its max length
	 */
	public function cleanText(array $def, string $text): string {
		$sanitizer = $this->wire()->sanitizer;
		$max = (int) ($def['maxlength'] ?? 0);
		return match($def['kind']) {
			'text' => $sanitizer->text($text, ['maxLength' => $max ?: 4096]),
			'textarea' => $sanitizer->textarea($text, ['maxLength' => $max ?: 65535]),
			default => $sanitizer->purify($text),
		};
	}

	/* ---------------------------------------------------------------------------------- */
	/* Values: when a field changes between text kinds                                    */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Fields that changed from one text kind to another (text, textarea, richtext): their
	 * values are converted (convertValues()), so the content stays. Other kind changes aren't
	 * listed (their values no longer match and are left out of the API).
	 *
	 * @param array $old The schema before ({ fields })
	 * @param array $new The schema after
	 * @return array { name: { from, to, def } } and for repeaters { name: { fields: { … } } }
	 *
	 */
	public static function textKindChanges(array $old, array $new): array {
		return self::textKindChangesLevel($old['fields'] ?? [], $new['fields'] ?? []);
	}

	protected static function textKindChangesLevel(array $oldDefs, array $newDefs): array {
		$before = [];
		foreach($oldDefs as $def) if(is_array($def) && isset($def['name'])) $before[$def['name']] = $def;
		$out = [];
		foreach($newDefs as $def) {
			$was = is_array($def) ? ($before[$def['name'] ?? ''] ?? null) : null;
			if(!$was) continue;
			$from = (string) ($was['kind'] ?? '');
			$to = (string) ($def['kind'] ?? '');
			if($from !== $to && in_array($from, self::textKinds, true) && in_array($to, self::textKinds, true)) {
				$out[$def['name']] = ['from' => $from, 'to' => $to, 'def' => $def];
			} else if($from === 'repeater' && $to === 'repeater') {
				$sub = self::textKindChangesLevel($was['fields'] ?? [], $def['fields'] ?? []);
				if($sub) $out[$def['name']] = ['fields' => $sub];
			}
		}
		return $out;
	}

	/**
	 * Values (a block's or global's json_data) with the text of changed fields converted to
	 * their new kind (textKindChanges())
	 *
	 * @param array $values
	 * @param array $changes
	 * @return array
	 *
	 */
	public function convertValues(array $values, array $changes): array {
		foreach($changes as $name => $change) {
			if(!array_key_exists($name, $values) || $values[$name] === null) continue;
			$value = $values[$name];
			if(isset($change['fields'])) {
				if(!is_array($value) || !array_is_list($value)) continue;
				foreach($value as $i => $row) {
					if(is_array($row)) $value[$i] = $this->convertValues($row, $change['fields']);
				}
			} else if(is_array($value)) {
				// { language: text }
				foreach($value as $language => $text) {
					if(is_scalar($text)) $value[$language] = $this->convertText((string) $text, $change['from'], $change['def']);
				}
			} else if(is_scalar($value)) {
				$value = $this->convertText((string) $value, $change['from'], $change['def']);
			}
			$values[$name] = $value;
		}
		return $values;
	}

	/**
	 * Text of one text kind as another: plain text to HTML gets paragraphs (blank lines) and
	 * line breaks; HTML to plain text keeps paragraphs as blank lines (textarea) or spaces
	 * (text), without tags; textarea to text joins the lines
	 *
	 * @param string $text
	 * @param string $from text, textarea or richtext
	 * @param array $def The field's new definition (kind, maxlength)
	 * @return string
	 *
	 */
	public function convertText(string $text, string $from, array $def): string {
		$to = $def['kind'];
		if($from === 'richtext' && $to !== 'richtext') {
			$text = self::htmlToText($text);
			if($to === 'text') $text = preg_replace('/\s+/u', ' ', $text);
		} else if($from !== 'richtext' && $to === 'richtext') {
			$text = self::textToHtml($text);
		}
		return $this->cleanText($def, $text);
	}

	/**
	 * HTML as plain text: blocks (paragraphs, headings, lists) end with a blank line, <br> and
	 * list items with a line break (items start with "- "), no tags, entities decoded
	 */
	public static function htmlToText(string $html): string {
		$text = preg_replace('/\s+/u', ' ', $html); // whitespace in HTML is a space
		$text = preg_replace('!<br\s*/?>\s*!i', "\n", $text);
		$text = preg_replace('!<li(?:\s[^>]*)?>\s*!i', '- ', $text);
		$text = preg_replace('!\s*</li>\s*!i', "\n", $text);
		$text = preg_replace('!\s*</(?:p|h[1-6]|div|ul|ol|blockquote|pre|table|tr)>\s*!i', "\n\n", $text);
		$text = html_entity_decode(strip_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$text = implode("\n", array_map('trim', explode("\n", $text)));
		return trim(preg_replace("/\n{3,}/", "\n\n", $text));
	}

	/**
	 * Plain text as HTML: paragraphs at blank lines, <br> at single line breaks
	 */
	public static function textToHtml(string $text): string {
		$text = trim(str_replace(["\r\n", "\r"], "\n", $text));
		if($text === '') return '';
		$out = [];
		foreach(preg_split('/\n\s*\n/', $text) as $paragraph) {
			$lines = array_map(fn($line) => htmlspecialchars(trim($line), ENT_QUOTES | ENT_HTML5, 'UTF-8'), explode("\n", trim($paragraph)));
			$out[] = '<p>' . implode('<br>', $lines) . '</p>';
		}
		return implode("\n", $out);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Values: from a revision                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A block's values from a revision (WebsiteRevisions), made fit to save to the block now
	 *
	 * Files aren't part of revisions: image and file values are the block's current ones
	 * (inside repeater rows, which have no identity: the revision's, as far as the files are
	 * still in the block). Pages and data tables that no longer exist are left out (a warning
	 * for each). Everything else is the revision's; normalizeValues() checks it on save.
	 *
	 * @param array $schema From parseSchema()
	 * @param array $values The revision's values (decoded json_data)
	 * @param array $current The block's values now ([] for a block that no longer exists)
	 * @param Page|null $item The block now (for its files), null when it no longer exists
	 * @param string[] $warnings
	 * @param string $path Where the values are, for warnings ("blocks.2.json_data")
	 * @return array
	 *
	 */
	public function revisionValues(array $schema, array $values, array $current, ?Page $item, array &$warnings, string $path = 'json_data'): array {
		return $this->revisionLevel($schema['fields'], $values, $current, $item, $warnings, $path);
	}

	/**
	 * @param array|null $current Values at the same place now; null inside repeater rows
	 */
	protected function revisionLevel(array $defs, array $values, ?array $current, ?Page $item, array &$warnings, string $path): array {
		$pages = $this->wire()->pages;
		foreach($defs as $def) {
			$name = $def['name'] ?? '';
			$kind = $def['kind'] ?? '';
			$p = "$path.$name";
			if($kind === 'tab' || $name === '') continue;

			if($kind === 'image' || $kind === 'file') {
				if($current !== null) {
					if(array_key_exists($name, $current)) $values[$name] = $current[$name];
					else unset($values[$name]);
					continue;
				}
				if(!array_key_exists($name, $values)) continue;
				$files = $item ? $item->getUnformatted($kind === 'image' ? 'images' : 'files') : null;
				$keep = function($value) use ($files) {
					$kept = array_values(array_filter((array) $value, fn($basename) => $files instanceof Pagefiles && is_string($basename) && $files->get($basename)));
					return is_array($value) ? $kept : ($kept[0] ?? null);
				};
				$value = $values[$name];
				if(is_array($value) && !array_is_list($value)) {
					// Per language
					$value = array_filter(array_map($keep, $value), fn($v) => $v !== null && $v !== []);
				} else {
					$value = $keep($value);
				}
				if($value === null || (is_array($value) && !array_is_list($value) && !count($value))) unset($values[$name]);
				else $values[$name] = $value;
				continue;
			}

			if(!array_key_exists($name, $values)) continue;
			$value = $values[$name];

			switch($kind) {
				case 'page':
				case 'datatable':
					$kept = [];
					foreach(is_array($value) ? $value : [$value] as $id) {
						if(is_array($id)) $id = $id['id'] ?? 0;
						$page = ctype_digit((string) $id) ? $pages->get('id=' . (int) $id . ', include=all') : null;
						$exists = $page && $page->id && !$page->isTrash() && ($kind === 'page' || $page instanceof DataTablePage);
						if($exists) $kept[] = (int) $id;
						else $warnings[] = sprintf($this->_('A page selected in “%s” no longer exists: it is left out'), $p);
					}
					if(is_array($value)) $values[$name] = $kept;
					elseif(count($kept)) $values[$name] = $kept[0];
					else unset($values[$name]);
					break;

				case 'group':
					$group = self::groupDef((string) ($def['field'] ?? ''));
					if($group && is_array($value) && !array_is_list($value)) {
						$now = $current !== null && is_array($current[$name] ?? null) ? $current[$name] : ($current !== null ? [] : null);
						$values[$name] = $this->revisionLevel($group['fields'], $value, $now, $item, $warnings, $p);
					}
					break;

				case 'repeater':
					if(is_array($value) && array_is_list($value)) {
						foreach($value as $i => $row) {
							if(is_array($row)) $values[$name][$i] = $this->revisionLevel($def['fields'] ?? [], $row, null, $item, $warnings, "$p.$i");
						}
					}
					break;
			}
		}
		return $values;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Values: resolve for the API                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A block's values for the public API
	 *
	 * Filtered through the current schema (removed fields disappear), text in the given
	 * language (blank: the default language's text when the `json_data` field inherits blank
	 * values, see WebsiteApi::inherits()), page IDs as references, file names as files.
	 *
	 * @param array $schema
	 * @param array $values Stored values
	 * @param Page $item The page holding the values (blocks page, global or custom page)
	 * @param WebsiteApi $api For languages, page references and files
	 * @return array
	 *
	 */
	public function resolveValues(array $schema, array $values, Page $item, WebsiteApi $api): array {
		return $this->resolveLevel($schema['fields'], $values, $item, $api);
	}

	protected function resolveLevel(array $defs, array $values, Page $item, WebsiteApi $api): array {
		$out = [];
		foreach($defs as $def) {
			if($def['kind'] === 'tab') continue; // layout, no value
			$out[$def['name']] = $this->resolveValue($def, $values[$def['name']] ?? null, $item, $api);
		}
		return $out;
	}

	protected function resolveValue(array $def, mixed $value, Page $item, WebsiteApi $api): mixed {
		$kind = $def['kind'];
		$multiple = !empty($def['multiple']) || (in_array($kind, ['image', 'file'], true) && (int) ($def['maxFiles'] ?? 0) !== 1);

		switch($kind) {
			case 'text':
			case 'textarea':
			case 'richtext':
				if($value === null) return '';
				if(!empty($def['multilanguage'])) {
					// A plain string is the website's default language (BlockSchema::normalizeValue())
					if(!is_array($value)) $value = [$api->website()->languageNames()[0] ?? 'default' => (string) $value];
					return $api->translate($value, $api->inherits('json_data', $item));
				}
				return is_array($value) ? $api->translate($value) : (string) $value;

			case 'page':
				$refs = [];
				foreach((array) $value as $id) {
					$page = $this->wire()->pages->get((int) $id);
					$ref = $page->id ? $api->pageRef($page) : null;
					if($ref) $refs[] = $ref;
				}
				return $multiple ? $refs : ($refs[0] ?? null);

			case 'datatable':
				$table = $value ? $this->wire()->pages->get((int) $value) : null;
				return $table instanceof DataTablePage ? $api->dataTableRef($table) : null;

			case 'image':
			case 'file':
				$files = $item->getUnformatted($kind === 'image' ? 'images' : 'files');
				if(is_array($value) && !array_is_list($value)) {
					// Per language: the request language's, else the default language's (as
					// ProcessWire's language alternate fields). Stored before the field was one
					// for all languages: the default language's.
					$value = !empty($def['multilanguage']) ? $api->firstValue($value) : ($value[$api->website()->languageNames()[0] ?? 'default'] ?? null);
				}
				$out = [];
				foreach((array) $value as $basename) {
					$file = $files instanceof Pagefiles ? $files->get((string) $basename) : null;
					if($file) $out[] = $api->file($file);
				}
				return $multiple ? $out : ($out[0] ?? null);

			case 'group':
				$group = self::groupDef((string) ($def['field'] ?? ''));
				return $group ? (object) $this->resolveLevel($group['fields'], is_array($value) ? $value : [], $item, $api) : null;

			case 'repeater':
				$rows = [];
				foreach((array) $value as $row) {
					if(is_array($row)) $rows[] = $this->resolveLevel($def['fields'], $row, $item, $api);
				}
				return $rows;

			case 'options':
				return $multiple ? array_values((array) $value) : $value;

			case 'checkbox':
			case 'toggle':
				return (bool) $value;
		}
		return $value;
	}
}
