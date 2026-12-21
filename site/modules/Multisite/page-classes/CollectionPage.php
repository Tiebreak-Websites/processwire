<?php namespace ProcessWire;

/**
 * Page class of the `collection` template: a collection of items of one template
 *
 * @property string $title
 * @property string $templates The item template (one name)
 * @property string $columns Item fields shown as table columns in the CMS, space separated
 *
 */
class CollectionPage extends Page {

	/**
	 * The template of the collection's items, null until it is set
	 *
	 * @return Template|null
	 *
	 */
	public function itemTemplate(): ?Template {
		$names = Websites::splitNames((string) $this->getUnformatted('templates'));
		if(!count($names)) return null;
		return $this->wire()->templates->get($names[0]) ?: null;
	}

	/**
	 * The fields shown as table columns in the CMS, in order
	 *
	 * @return string[]
	 *
	 */
	public function columnNames(): array {
		return Websites::splitNames((string) $this->getUnformatted('columns'));
	}
}
