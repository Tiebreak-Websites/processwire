<?php namespace ProcessWire;

/**
 * Page class of the `data_table` template: a table of a website, its columns in `json_schema`
 * and its rows in `json_data` (see site/AGENTS.md, "Data tables")
 *
 * ~~~~~
 * json_schema:
 * {
 *   "columns": [
 *     { "name": "plan", "label": { "default": "Plan", "de": "Tarif" }, "type": "text" },
 *     { "name": "price", "label": { "default": "Price" }, "type": "number" },
 *     { "name": "support", "label": { "default": "Support" }, "type": "checkbox" },
 *     { "name": "sku", "label": { "default": "SKU" }, "type": "text", "multilanguage": false }
 *   ]
 * }
 * json_data:
 * {
 *   "rows": [
 *     { "plan": { "default": "Basic", "de": "Basis" }, "price": 9, "sku": "B-1" },
 *     { "plan": { "default": "Pro" }, "price": 29, "support": true }
 *   ]
 * }
 * ~~~~~
 *
 * - Columns: `name` ([a-z][a-z0-9_]*, unique; rows are keyed by it, so it never changes once
 *   rows have values), `label` (translatable), `type`: text, textarea (several lines of plain
 *   text), number, checkbox or url. `multilanguage` (text and textarea, default true): values
 *   are { language: text }.
 * - Rows: objects keyed by column name, in order. Empty values are left out (a checkbox's
 *   false too); values of columns that don't exist are dropped.
 * - Translatable text is stored per language of the website ({ "default": …, "de": … }), as
 *   block text; a plain string is the website's default language.
 * - Hundreds of rows at most: larger data belongs in a collection.
 * - A json_data of the layout before 2026-12-16 ({ columns, rows }, json_schema empty) is still
 *   read: its columns are the table's until it is saved.
 *
 * Columns and rows are checked and stored normalized on every save (Websites::checkSave()).
 *
 * @property string $title
 * @property string $json_schema
 * @property string $json_data
 *
 */
class DataTablePage extends Page {

	const types = ['text', 'textarea', 'number', 'checkbox', 'url'];

	/** Types whose values are text, translatable unless `multilanguage` is false */
	const textTypes = ['text', 'textarea'];

	const maxColumns = 50;

	const maxRows = 2000;

	/**
	 * The table's columns and rows, normalized; empty when they are invalid
	 *
	 * @return array{columns: array, rows: array}
	 *
	 */
	public function tableData(): array {
		$website = Websites::instance()->websiteOf($this);
		try {
			return self::parse((string) $this->getUnformatted('json_schema'), (string) $this->getUnformatted('json_data'), $website ? $website->languageNames() : []);
		} catch(WebsiteRuleException $e) {
			return ['columns' => [], 'rows' => []];
		}
	}

	/**
	 * Parse, check and normalize a table's columns (json_schema) and rows (json_data)
	 *
	 * @param string $schemaJson json_schema: { columns }
	 * @param string $dataJson json_data: { rows } ({ columns, rows } before 2026-12-16: its columns
	 *   are used when json_schema is empty)
	 * @param string[] $languages The website's language names, default first
	 * @return array{columns: array, rows: array}
	 * @throws WebsiteRuleException With errors keyed "json_schema.columns.2.name", "json_data.rows.0.price"
	 *
	 */
	public static function parse(string $schemaJson, string $dataJson, array $languages): array {
		$languages = $languages ?: ['default'];
		$schema = self::decode($schemaJson, 'json_schema', 'columns');
		$data = self::decode($dataJson, 'json_data', 'rows');
		if(!$schema && array_key_exists('columns', $data)) $schema = ['columns' => $data['columns']];
		$errors = [];
		$columns = self::parseColumns($schema['columns'] ?? [], $languages, $errors);
		$rows = self::parseRows($data['rows'] ?? [], $columns, $languages, $errors);
		if(count($errors)) {
			$keyed = [];
			foreach($errors as $path => $message) $keyed[(str_starts_with($path, 'columns') ? 'json_schema.' : 'json_data.') . $path] = $message;
			throw new WebsiteRuleException('Invalid table: ' . implode('; ', array_map(fn($k, $v) => "$k: $v", array_keys($errors), $errors)), $keyed);
		}
		return ['columns' => $columns, 'rows' => $rows];
	}

	/**
	 * A JSON object, [] when empty
	 *
	 * @throws WebsiteRuleException
	 */
	protected static function decode(string $json, string $fieldName, string $key): array {
		$json = trim($json);
		if($json === '') return [];
		$data = json_decode($json, true);
		if(!is_array($data) || (array_is_list($data) && $data !== [])) {
			throw new WebsiteRuleException("The table's $fieldName must be a JSON object", [$fieldName => "Must be a JSON object with \"$key\""]);
		}
		return $data;
	}

	/**
	 * json_schema to store: { columns } (empty labels stay objects: {} not [])
	 *
	 * @param array{columns: array, rows: array} $data From parse()
	 * @return string Empty when there are no columns
	 *
	 */
	public static function encodeSchema(array $data): string {
		if(!count($data['columns'])) return '';
		$columns = array_map(fn($column) => array_replace($column, ['label' => $column['label'] ?: new \stdClass()]), $data['columns']);
		return json_encode(['columns' => $columns], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
	}

	/**
	 * json_data to store: { rows } (rows without values stay objects)
	 *
	 * @param array{columns: array, rows: array} $data From parse()
	 * @return string Empty when there are no rows
	 *
	 */
	public static function encodeData(array $data): string {
		if(!count($data['rows'])) return '';
		$rows = array_map(fn($row) => $row ?: new \stdClass(), $data['rows']);
		return json_encode(['rows' => $rows], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
	}

	/**
	 * The columns' structure: what website editors may not change (names, types, translatable,
	 * order). Labels aren't part of it.
	 *
	 * @param array $columns Normalized columns
	 * @return array
	 *
	 */
	public static function structure(array $columns): array {
		return array_map(fn($c) => [$c['name'], $c['type'], $c['multilanguage'] ?? null], $columns);
	}

	/**
	 * @return array
	 */
	protected static function parseColumns(mixed $columns, array $languages, array &$errors): array {
		if(!is_array($columns) || !array_is_list($columns)) {
			$errors['columns'] = 'Must be a list of columns';
			return [];
		}
		if(count($columns) > self::maxColumns) {
			$errors['columns'] = 'At most ' . self::maxColumns . ' columns';
			return [];
		}
		$out = [];
		$names = [];
		foreach($columns as $i => $column) {
			$path = "columns.$i";
			if(!is_array($column)) { $errors[$path] = 'Expected an object'; continue; }
			$name = (string) ($column['name'] ?? '');
			$type = (string) ($column['type'] ?? 'text');
			if(!preg_match(BlockSchema::namePattern, $name)) {
				$errors["$path.name"] = 'Lowercase letters, digits and _, starting with a letter';
				continue;
			}
			if(isset($names[$name])) { $errors["$path.name"] = "\"$name\" is used by another column"; continue; }
			if(!in_array($type, self::types, true)) { $errors["$path.type"] = 'One of: ' . implode(', ', self::types); continue; }
			$names[$name] = true;
			$def = ['name' => $name, 'label' => self::text($column['label'] ?? '', true, $languages) ?: [], 'type' => $type];
			if(in_array($type, self::textTypes, true)) $def['multilanguage'] = !array_key_exists('multilanguage', $column) || !empty($column['multilanguage']);
			$out[] = $def;
		}
		return $out;
	}

	/**
	 * @return array
	 */
	protected static function parseRows(mixed $rows, array $columns, array $languages, array &$errors): array {
		if(!is_array($rows) || !array_is_list($rows)) {
			$errors['rows'] = 'Must be a list of rows';
			return [];
		}
		if(count($rows) > self::maxRows) {
			$errors['rows'] = 'At most ' . self::maxRows . ' rows';
			return [];
		}
		$out = [];
		foreach($rows as $i => $row) {
			if(!is_array($row) || (array_is_list($row) && $row !== [])) { $errors["rows.$i"] = 'Expected an object'; continue; }
			$values = [];
			foreach($columns as $column) {
				$value = self::value($column, $row[$column['name']] ?? null, $languages, "rows.$i.$column[name]", $errors);
				if($value !== null) $values[$column['name']] = $value;
			}
			$out[] = $values;
		}
		return $out;
	}

	/**
	 * A cell's stored form, or null when it is empty or invalid (an error is added)
	 */
	protected static function value(array $column, mixed $value, array $languages, string $path, array &$errors): mixed {
		if($value === null || $value === '' || $value === []) return null;
		$sanitizer = wire()->sanitizer;
		switch($column['type']) {
			case 'text':
			case 'textarea':
				$text = self::text($value, !empty($column['multilanguage']), $languages, $column['type'] === 'textarea');
				if($text === false) { $errors[$path] = 'Expected text'; return null; }
				return $text;
			case 'number':
				if(is_string($value)) $value = trim($value);
				if(!is_numeric($value)) { $errors[$path] = 'Expected a number'; return null; }
				return filter_var($value, FILTER_VALIDATE_INT) !== false ? (int) $value : (float) $value;
			case 'checkbox':
				return filter_var($value, FILTER_VALIDATE_BOOLEAN) ? true : null;
			case 'url':
				$url = is_scalar($value) ? $sanitizer->url((string) $value, ['allowRelative' => true, 'allowIDN' => true]) : '';
				if($url === '') { $errors[$path] = 'Not a valid address'; return null; }
				return $url;
		}
		return null;
	}

	/**
	 * Text in its stored form: { language: text } when translatable, else a string
	 *
	 * @return array|string|null|false Null when empty, false when it isn't text
	 */
	protected static function text(mixed $value, bool $multilanguage, array $languages, bool $lines = false): array|string|null|false {
		$sanitizer = wire()->sanitizer;
		$clean = fn($text) => !is_scalar($text) ? null
			: ($lines ? $sanitizer->textarea((string) $text, ['maxLength' => 16384]) : $sanitizer->text((string) $text, ['maxLength' => 4096]));
		if($multilanguage) {
			// A plain string is the website's default language
			if(!is_array($value)) $value = [$languages[0] => $value];
			$out = [];
			foreach($value as $language => $text) {
				if(!in_array($language, $languages, true)) continue;
				$text = $clean($text);
				if($text === null) return false;
				if($text !== '') $out[$language] = $text;
			}
			return $out ?: null;
		}
		if(is_array($value)) $value = $value[$languages[0]] ?? reset($value);
		$text = $clean($value);
		if($text === null) return false;
		return $text === '' ? null : $text;
	}
}
