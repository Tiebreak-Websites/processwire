<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Shared by the sheet and costs abilities (site/sheet-and-costs-*): find a website the user
 * works on, its sheet-and-costs page, a table by name, a table as the abilities return it (its
 * CSV per language and the default language's columns and rows); JsonApi and structure-rule
 * errors as ability errors. Access to pages is JsonApi's (the same as in the CMS app).
 */
return new class {

	/** Description of a table's CSV in inputs */
	const csvDescription = 'The table as CSV, its first line the column headers (as TablePress or a spreadsheet exports it; cells with commas, quotes or line breaks in double quotes). A string: the default language; { language name: csv }: those languages, others unchanged (an empty string: that language has no table on the website)';

	/** The website by name, when the user may work on it (superusers: every website) */
	public function website(string $name): WebsitePage {
		$name = wire()->sanitizer->pageName($name);
		$website = $name !== '' ? wire()->pages->get("parent=1, template=website, name=$name, include=all") : null;
		if (!$website instanceof WebsitePage || !$website->id || $website->isTrash()) {
			throw new AbilityException("No website \"$name\"", 'not_found', 404, ['website' => 'Unknown website']);
		}
		$user = wire()->user;
		if (!$user->isSuperuser() && !Websites::instance()->hasWebsite($website, $user)) {
			throw new AbilityException("You don't work on \"$name\"", 'forbidden', 403, ['website' => 'Not one of your websites']);
		}
		return $website;
	}

	/** The website's sheet-and-costs page; 409 when they are off for it (unpublished) */
	public function container(WebsitePage $website): Page {
		$container = $website->container('sheet-and-costs');
		if (!$container->id || $container->isUnpublished()) {
			throw new AbilityException("Sheet and costs are off for \"$website->name\": its sheet-and-costs page is unpublished in ProcessWire", 'conflict', 409);
		}
		return $container;
	}

	/** A table of the website by name */
	public function table(WebsitePage $website, string $name): SheetAndCostsTablePage {
		$name = wire()->sanitizer->pageName($name);
		$table = $name !== '' ? $this->container($website)->child("name=$name, template=sheet_and_costs_table, include=all") : null;
		if (!$table instanceof SheetAndCostsTablePage || !$table->viewable(false)) {
			throw new AbilityException("No sheet and costs table \"$name\" in \"$website->name\"", 'not_found', 404, ['table' => 'Unknown table']);
		}
		// As stored: not a copy in memory that an earlier failed save changed
		$fresh = wire()->pages->getFresh($table->id);
		return $fresh instanceof SheetAndCostsTablePage ? $fresh : $table;
	}

	/** A multi-language text field in every language: { default: "…", es: "…" } (a string without languages) */
	public function translations(Page $page, string $field): array|string {
		$value = $page->getUnformatted($field);
		if (!$value instanceof LanguagesPageFieldValue) return (string) $value;
		$out = [];
		foreach (wire()->languages as $language) $out[$language->name] = (string) $value->getLanguageValue($language);
		return $out;
	}

	/** A table in a list: name, title, status, size of the default language's table */
	public function summary(SheetAndCostsTablePage $table): array {
		$data = SheetAndCostsTablePage::table($this->defaultCsv($table));
		return [
			'name' => $table->name,
			'title' => $this->translations($table, 'title'),
			'published' => !$table->isUnpublished(),
			'hidden' => $table->isHidden(),
			'columns' => count($data['columns']),
			'rows' => count($data['rows']),
		];
	}

	/**
	 * A table as the abilities return it: its CSV per language, and the default language's
	 * columns and rows as the public API converts them
	 */
	public function data(SheetAndCostsTablePage $table): array {
		$data = SheetAndCostsTablePage::table($this->defaultCsv($table));
		return array_replace($this->summary($table), [
			'csv' => $this->translations($table, 'csv'),
			'columns' => $data['columns'],
			'rows' => $data['rows'],
		]);
	}

	/** The default language's CSV */
	protected function defaultCsv(SheetAndCostsTablePage $table): string {
		$value = $table->getUnformatted('csv');
		return $value instanceof LanguagesPageFieldValue ? (string) $value->getDefaultValue() : (string) $value;
	}

	/**
	 * The `csv` value to write: a string is the default language's; { language: csv } changes
	 * those languages and keeps the others
	 */
	public function csvValue(?SheetAndCostsTablePage $table, string|array $csv): string|array {
		if (is_string($csv)) $csv = ['default' => $csv];
		$current = $table ? $this->translations($table, 'csv') : [];
		if (!is_array($current)) return (string) ($csv['default'] ?? reset($csv));
		return array_replace($current, array_map('strval', $csv));
	}

	/** Run a write, with structure-rule errors (WebsiteRuleException) as 422 invalid_input */
	public function write(callable $fn): mixed {
		try {
			return $fn(wire()->modules->get('JsonApi'));
		} catch (WebsiteRuleException $e) {
			throw new AbilityException($e->getMessage(), 'invalid_input', 422, $e->errors);
		}
	}
};
