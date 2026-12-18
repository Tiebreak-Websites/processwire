<?php namespace ProcessWire;

/**
 * The Blueprint section of the public website API (/api/{website}/blueprint/…)
 *
 * Built on WebsiteApi: only public items (published, not hidden, active in the request
 * language; hidden ones with ?env=dev in development), text in the request language. Empty
 * or 404 when the module is off for the website (its container is missing or unpublished).
 *
 * ~~~~~
 * $blueprint = new BlueprintApi(WebsiteApi::forRequest($params['website']));
 * return $blueprint->api->cached(fn() => ['items' => $blueprint->items()]);
 * ~~~~~
 *
 */
class BlueprintApi {

	public function __construct(public readonly WebsiteApi $api) {}

	/**
	 * The website's items page when the module is on for it, or null
	 */
	public function itemsPage(): ?Page {
		$container = $this->api->moduleContainer(Blueprint::name);
		if(!$container) return null;
		$items = $container->child('name=' . Blueprint::itemsName . ', template=' . Blueprint::templateItems . ', include=all');
		return $items->id && $this->api->isPublic($items) ? $items : null;
	}

	/**
	 * The public items in their order, each with `api`, its endpoint
	 *
	 * @return array[]
	 *
	 */
	public function items(): array {
		$parent = $this->itemsPage();
		if(!$parent) return [];
		$out = [];
		foreach($this->api->publicChildren($parent, 'template=' . Blueprint::templateItem) as $item) {
			if(!$item instanceof BlueprintItemPage) continue;
			$out[] = $item->toApi($this->api) + ['api' => $this->api->endpoint(Blueprint::name . "/items/$item->name")];
		}
		return $out;
	}

	/**
	 * A public item by name, or null
	 */
	public function item(string $name): ?BlueprintItemPage {
		$name = wire()->sanitizer->pageName($name);
		$parent = $this->itemsPage();
		if($name === '' || !$parent) return null;
		$item = $this->api->publicChild($parent, "name=$name, template=" . Blueprint::templateItem);
		return $item instanceof BlueprintItemPage ? $item : null;
	}
}
