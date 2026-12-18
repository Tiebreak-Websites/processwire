<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Shared by the blueprint abilities (blueprint/*): a website the user works on, its items page
 * (409 when the module is off for it), an item by name, an item as the abilities return it
 */
return new class {

	/** The website by name, when the user may work on it (superusers: every website) */
	public function website(string $name): WebsitePage {
		$name = wire()->sanitizer->pageName($name);
		$website = $name !== '' ? wire()->pages->get("parent=1, template=website, name=$name, include=all") : null;
		if (!$website instanceof WebsitePage || !$website->id || $website->isTrash()) {
			throw new AbilityException("No website \"$name\"", 'not_found', 404, ['website' => 'Unknown website']);
		}
		if (!wire()->user->isSuperuser() && !Websites::instance()->hasWebsite($website)) {
			throw new AbilityException("You don't work on \"$name\"", 'forbidden', 403, ['website' => 'Not one of your websites']);
		}
		return $website;
	}

	/** The website's items page; 409 when the module is off for it */
	public function items(WebsitePage $website): Page {
		/** @var Blueprint $module */
		$module = wire()->modules->get('Blueprint');
		$container = $website->container(Blueprint::name);
		$items = $module->items($website);
		if (!$items->id || $container->isUnpublished()) {
			throw new AbilityException("Blueprint is off for \"$website->name\": its blueprint page is deleted or unpublished in ProcessWire", 'conflict', 409);
		}
		return $items;
	}

	/** An item of the website by name */
	public function item(WebsitePage $website, string $name): BlueprintItemPage {
		$name = wire()->sanitizer->pageName($name);
		$item = $name !== '' ? $this->items($website)->child("name=$name, template=" . Blueprint::templateItem . ', include=all') : null;
		if (!$item instanceof BlueprintItemPage || !$item->viewable(false)) {
			throw new AbilityException("No blueprint item \"$name\" in \"$website->name\"", 'not_found', 404, ['item' => 'Unknown item']);
		}
		return $item;
	}

	/** An item in a list: name, title, status */
	public function summary(BlueprintItemPage $item): array {
		return [
			'id' => $item->id,
			'name' => $item->name,
			'title' => (string) $item->getUnformatted('title'),
			'published' => !$item->isUnpublished(),
			'hidden' => $item->isHidden(),
		];
	}
};
