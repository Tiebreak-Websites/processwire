<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Shared by the data table abilities (multisite/data-tables-*): find a website the user works on,
 * its data tables, a table by name, the stored form of a table; JsonApi and structure-rule
 * errors as ability errors. Access to pages is JsonApi's (the same as in the CMS app).
 */
return new class {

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

	/** The website's data-tables page; 409 when data tables are off for it (unpublished) */
	public function container(WebsitePage $website): Page {
		$container = $website->container('data-tables');
		if (!$container->id || $container->isUnpublished()) {
			throw new AbilityException("Data tables are off for \"$website->name\": its data-tables page is unpublished in ProcessWire", 'conflict', 409);
		}
		return $container;
	}

	/** A table of the website by name */
	public function table(WebsitePage $website, string $name): DataTablePage {
		$name = wire()->sanitizer->pageName($name);
		$table = $name !== '' ? $this->container($website)->child("name=$name, template=data_table, include=all") : null;
		if (!$table instanceof DataTablePage || !$table->viewable(false)) {
			throw new AbilityException("No data table \"$name\" in \"$website->name\"", 'not_found', 404, ['table' => 'Unknown table']);
		}
		// As stored: not a copy in memory that an earlier failed save changed
		$fresh = wire()->pages->getFresh($table->id);
		return $fresh instanceof DataTablePage ? $fresh : $table;
	}

	/** A table's title in every language: { default: "Prices", es: "Precios" } */
	public function titles(Page $table): array|string {
		$value = $table->getUnformatted('title');
		if (!$value instanceof LanguagesPageFieldValue) return (string) $value;
		$out = [];
		foreach (wire()->languages as $language) $out[$language->name] = (string) $value->getLanguageValue($language);
		return $out;
	}

	/** A table as the abilities return it: its stored columns and rows (every language) */
	public function data(DataTablePage $table): array {
		$data = $table->tableData();
		return [
			'name' => $table->name,
			'title' => $this->titles($table),
			'published' => !$table->isUnpublished(),
			'hidden' => $table->isHidden(),
			// An empty label as {}, as stored (json_schema)
			'columns' => array_map(fn($c) => array_replace($c, ['label' => $c['label'] ?: new \stdClass()]), $data['columns']),
			'rows' => $data['rows'],
		];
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
