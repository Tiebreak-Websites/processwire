<?php namespace ProcessWire;

/**
 * The sheet and costs section of the public website API (/api/{website}/sheet-and-costs/…)
 *
 * Built on WebsiteApi: only public tables (published, not hidden, active in the request
 * language; hidden ones with ?env=dev in development), text in the request language. None when
 * the module is off for the website (its container is missing, unpublished or hidden).
 *
 * ~~~~~
 * $sheets = new SheetAndCostsApi(WebsiteApi::forRequest($params['website']));
 * return $sheets->api->cached(fn() => ['items' => $sheets->tables()]);
 * ~~~~~
 *
 */
class SheetAndCostsApi {

	public function __construct(public readonly WebsiteApi $api) {}

	/**
	 * The container when the website shows sheet and costs: on (WebsiteApi::moduleContainer())
	 * and not hidden (or showsHidden()), as data tables
	 */
	public function container(): ?Page {
		$container = $this->api->moduleContainer(SheetAndCosts::name);
		if(!$container || $container->isTrash() || ($container->isHidden() && !$this->api->showsHidden())) return null;
		return $container;
	}

	/**
	 * The public tables in their order (the container's "Children sorted by"), each in full
	 * (table()) with `api`, its endpoint. None when they are turned off.
	 *
	 * @return array[]
	 *
	 */
	public function tables(): array {
		$container = $this->container();
		if(!$container) return [];
		$out = [];
		foreach($this->api->publicChildren($container, 'template=' . SheetAndCosts::templateTable) as $table) {
			$out[] = $this->table($table) + ['api' => $this->api->endpoint(SheetAndCosts::name . "/$table->name")];
		}
		return $out;
	}

	/**
	 * A public table by name, or null
	 */
	public function find(string $name): ?Page {
		$name = wire()->sanitizer->pageName($name);
		$container = $this->container();
		if($name === '' || !$container) return null;
		return $this->api->publicChild($container, "name=$name, template=" . SheetAndCosts::templateTable);
	}

	/**
	 * A table: { name, title, columns: [ { name, label } ], rows: [ { column name: text } ] }
	 *
	 * Its CSV in the request language (a blank one: the website's default language's, as other
	 * text), converted by SheetAndCostsTablePage::table(). Column names come from the default
	 * language's headers (by position), labels from the request language's. Every row has every
	 * column; values are text ("" when empty).
	 *
	 * @param Page $table
	 * @return array
	 *
	 */
	public function table(Page $table): array {
		// Column names from the website's default language (the same in every language)
		$website = $this->api->website();
		$default = wire()->languages?->get($website->languageNames()[0] ?? 'default');
		$names = $table instanceof SheetAndCostsTablePage ? $table->columnNames($default && $default->id ? $default : null) : [];
		$data = SheetAndCostsTablePage::table($this->api->textOf($table, SheetAndCosts::fieldCsv), $names);
		$rows = array_map(fn(array $row) => (object) $row, $data['rows']);
		return ['name' => $table->name, 'title' => $this->api->titleOf($table), 'columns' => $data['columns'], 'rows' => $rows];
	}
}
