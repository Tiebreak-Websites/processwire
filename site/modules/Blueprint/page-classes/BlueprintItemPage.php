<?php namespace ProcessWire;

/**
 * Page class of the `blueprint_item` template (Blueprint module): one item of a website's list
 *
 * Loaded from the module's page-classes/ (Blueprint::init()); the template names it in its
 * `pageClass` (migrations/templates/blueprint_item.php). Put what an item knows about itself
 * here, as in site/classes/ for core templates.
 *
 * @property string $title
 * @property string $summary
 * @property string $body
 * @property Pageimage|null $image
 *
 */
class BlueprintItemPage extends Page {

	/**
	 * The item for the public website API: name, title, summary, body, image, in the request language
	 *
	 * @param WebsiteApi $api
	 * @return array
	 *
	 */
	public function toApi(WebsiteApi $api): array {
		$image = $this->getUnformatted('image');
		if($image instanceof Pageimages) $image = $image->first();
		return [
			'id' => $this->id,
			'name' => $this->name,
			'title' => $api->titleOf($this),
			'summary' => $api->textOf($this, 'summary'),
			'body' => $api->textOf($this, 'body'),
			'image' => $image instanceof Pagefile ? $api->file($image) : null,
		];
	}
}
