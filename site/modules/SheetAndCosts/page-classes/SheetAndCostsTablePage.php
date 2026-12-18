<?php namespace ProcessWire;

/**
 * Page class of the `sheet_and_costs_table` template: one table of a website's sheet and costs
 * (FX Spot, Shares…), one tab of the front end. Its data is CSV text per language in the `csv`
 * field, as TablePress exports it: the first line the column headers, cells may hold line
 * breaks (quoted). The CMS app edits it as a grid; the public API returns it as JSON
 * (table()).
 *
 * ~~~~~
 * Instrument Symbol,"Spread
 * (Retail Clients)",Pip / Point Cost
 * AUD/CAD,0.001,0.1
 * ~~~~~
 *
 * table() of it:
 *
 * ~~~~~
 * {
 *   "columns": [
 *     { "name": "instrument_symbol", "label": "Instrument Symbol" },
 *     { "name": "spread_retail_clients", "label": "Spread (Retail Clients)" },
 *     { "name": "pip_point_cost", "label": "Pip / Point Cost" }
 *   ],
 *   "rows": [ { "instrument_symbol": "AUD/CAD", "spread_retail_clients": "0.001", "pip_point_cost": "0.1" } ]
 * }
 * ~~~~~
 *
 * - Columns: `label` the header with its whitespace collapsed ("Spread\n(Retail Clients)" →
 *   "Spread (Retail Clients)"), `name` from the default language's header in that position
 *   (lowercase, `_`; a number added to repeats, `column_3` for an empty header), so names are
 *   the same in every language while labels are translated.
 * - Rows: every column, values text with spaces and line breaks at the ends removed (line
 *   breaks inside a cell stay: lists in a cell). Empty rows are left out.
 * - The separator is the one of `,` `;` tab found most often in the first line.
 *
 * Checked on save (the module's hooks/check-table.php): at most maxRows rows and maxColumns columns.
 *
 * @property string $title
 * @property string $csv
 *
 */
class SheetAndCostsTablePage extends Page {

	const maxColumns = 50;

	const maxRows = 2000;

	/**
	 * The table in a language (default: the current user's): its CSV converted with table().
	 * A language without its own CSV has no table (the csv field's Blank behavior: remain blank).
	 *
	 * @param Language|null $language
	 * @return array{columns: array, rows: array}
	 *
	 */
	public function tableIn(?Language $language = null): array {
		return self::table($this->csvIn($language), $this->columnNames());
	}

	/**
	 * Column names of the table: from the default language's headers (every language uses
	 * them, by position)
	 *
	 * @param Language|null $default The website's default language (default: the install's)
	 * @return string[]
	 *
	 */
	public function columnNames(?Language $default = null): array {
		$value = $this->getUnformatted('csv');
		$csv = $value instanceof LanguagesPageFieldValue
			? (string) ($default ? $value->getLanguageValue($default) : $value->getDefaultValue())
			: (string) $value;
		return array_column(self::table($csv)['columns'], 'name');
	}

	/**
	 * The CSV text in a language: blank stays blank, unless the csv field inherits blank values
	 * (its Blank behavior; remain blank by default), then the default language's
	 */
	public function csvIn(?Language $language = null): string {
		$value = $this->getUnformatted('csv');
		if(!$value instanceof LanguagesPageFieldValue) return (string) $value;
		$language ??= $this->wire()->user->language;
		$text = $language ? (string) $value->getLanguageValue($language) : '';
		if(trim($text) !== '') return $text;
		$field = $this->wire()->fields->get('csv');
		$inherit = $field && (int) $field->get('langBlankInherit') === LanguagesPageFieldValue::langBlankInheritDefault;
		return $inherit ? (string) $value->getDefaultValue() : '';
	}

	/**
	 * A table from CSV text: { columns: [ { name, label } ], rows: [ { name: text } ] }
	 *
	 * @param string $csv
	 * @param string[] $names Column names by position, e.g. the default language's (another
	 *   language's headers are translated, its names must stay the same); others from the headers
	 * @return array{columns: array, rows: array}
	 *
	 */
	public static function table(string $csv, array $names = []): array {
		$cells = self::parseCsv($csv);
		$header = array_shift($cells) ?? [];
		$width = max(count($header), ...array_map('count', $cells ?: [[]]));
		$columns = [];
		$taken = [];
		for($i = 0; $i < $width; $i++) {
			$label = trim(preg_replace('/\s+/u', ' ', (string) ($header[$i] ?? '')));
			$base = ($names[$i] ?? '') ?: (self::columnName($label) ?: 'column_' . ($i + 1));
			$name = $base;
			for($n = 2; isset($taken[$name]); $n++) $name = "{$base}_$n";
			$taken[$name] = true;
			$columns[] = ['name' => $name, 'label' => $label];
		}
		$rows = [];
		foreach($cells as $row) {
			$values = [];
			$filled = false;
			foreach($columns as $i => $column) {
				$value = trim((string) ($row[$i] ?? ''));
				if($value !== '') $filled = true;
				$values[$column['name']] = $value;
			}
			if($filled) $rows[] = $values;
		}
		return ['columns' => $columns, 'rows' => $rows];
	}

	/**
	 * Rows of cells of CSV text (RFC 4180: quoted cells with separators, quotes and line
	 * breaks). A byte order mark is dropped; line breaks become \n.
	 *
	 * @param string $csv
	 * @return string[][]
	 *
	 */
	public static function parseCsv(string $csv): array {
		$text = str_replace(["\r\n", "\r"], "\n", preg_replace('/^\xEF\xBB\xBF/', '', $csv));
		if(trim($text) === '') return [];
		$separator = self::detectSeparator($text);
		$rows = [];
		$row = [];
		$cell = '';
		$quoted = false;
		$length = strlen($text);
		for($i = 0; $i < $length; $i++) {
			$char = $text[$i];
			if($quoted) {
				if($char === '"' && ($text[$i + 1] ?? '') === '"') {
					$cell .= '"';
					$i++;
				} else if($char === '"') {
					$quoted = false;
				} else {
					$cell .= $char;
				}
			} else if($char === '"' && $cell === '') {
				$quoted = true;
			} else if($char === $separator) {
				$row[] = $cell;
				$cell = '';
			} else if($char === "\n") {
				$row[] = $cell;
				$rows[] = $row;
				$row = [];
				$cell = '';
			} else {
				$cell .= $char;
			}
		}
		if($cell !== '' || count($row)) {
			$row[] = $cell;
			$rows[] = $row;
		}
		// Empty last lines
		while(count($rows) && implode('', end($rows)) === '') array_pop($rows);
		return $rows;
	}

	/**
	 * The separator of CSV text: the one of , ; tab found most often in its first line (outside quotes)
	 */
	public static function detectSeparator(string $text): string {
		$counts = [',' => 0, ';' => 0, "\t" => 0];
		$quoted = false;
		$length = strlen($text);
		for($i = 0; $i < $length; $i++) {
			$char = $text[$i];
			if($char === '"') $quoted = !$quoted;
			else if(!$quoted && $char === "\n") break;
			else if(!$quoted && isset($counts[$char])) $counts[$char]++;
		}
		arsort($counts);
		return reset($counts) > 0 ? (string) key($counts) : ',';
	}

	/**
	 * A column name from its label: "Spread (Retail Clients)" → "spread_retail_clients"
	 */
	public static function columnName(string $label): string {
		$name = strtolower((string) iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $label));
		$name = trim(preg_replace('/[^a-z0-9]+/', '_', $name), '_');
		$name = preg_replace('/^[^a-z]+/', '', $name);
		return substr($name, 0, 64);
	}

	/**
	 * CSV text of a table as table() returns it (the public API's): the labels, then the rows
	 * (the reverse of table(), e.g. for importing the public API's JSON)
	 *
	 * @param array $columns [ { name, label } ]
	 * @param array $rows [ { column name: text } ]
	 * @return string
	 *
	 */
	public static function fromTable(array $columns, array $rows): string {
		$lines = [array_map(fn($c) => (string) (is_array($c) ? ($c['label'] ?? $c['name'] ?? '') : $c), $columns)];
		foreach($rows as $row) {
			$row = (array) $row;
			$lines[] = array_map(fn($c) => is_array($c) && isset($c['name']) && is_scalar($row[$c['name']] ?? null) ? (string) $row[$c['name']] : '', $columns);
		}
		return count($columns) ? self::toCsv($lines) : '';
	}

	/**
	 * CSV text of rows of cells: cells with a comma, quote or line break are quoted
	 *
	 * @param string[][] $rows
	 * @return string
	 *
	 */
	public static function toCsv(array $rows): string {
		$quote = fn(string $cell) => preg_match('/[",;\t\r\n]/', $cell) || $cell !== trim($cell) ? '"' . str_replace('"', '""', $cell) . '"' : $cell;
		return implode("\n", array_map(fn($row) => implode(',', array_map(fn($cell) => $quote((string) $cell), $row)), $rows)) . "\n";
	}

	/**
	 * Check CSV text: errors (empty when it is fine)
	 *
	 * @param string $csv
	 * @return string[]
	 *
	 */
	public static function problems(string $csv): array {
		$cells = self::parseCsv($csv);
		$problems = [];
		if(count($cells) > self::maxRows + 1) $problems[] = 'At most ' . self::maxRows . ' rows';
		if(count($cells) && max(array_map('count', $cells)) > self::maxColumns) $problems[] = 'At most ' . self::maxColumns . ' columns';
		return $problems;
	}
}
