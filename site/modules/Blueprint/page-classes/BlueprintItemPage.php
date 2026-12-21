<?php namespace ProcessWire;

/**
 * Page class of the `blueprint_item` template (Blueprint module): one item of a website's list
 *
 * Loaded from the module's page-classes/ (Blueprint::init()); the template names it in its
 * `pageClass` (migrations/templates/blueprint_item.php). Put what an item knows about itself
 * here, as in the Multisite module's page-classes/ for core templates.
 *
 * @property string $title
 * @property string $summary
 * @property string $body
 * @property Pageimage|null $image
 *
 */
class BlueprintItemPage extends Page {

	/** Longest summary, in characters, in any language (checked on save: hooks/check-item.php) */
	const maxSummary = 300;

	/**
	 * What breaks the item's rules, by field name (none: an empty array)
	 *
	 * Checked before every save by the module's hook (hooks/check-item.php), which turns them into
	 * a WebsiteRuleException (JsonApi: 422 keyed by field).
	 *
	 * @return array field name => message
	 *
	 */
	public function problems(): array {
		$problems = [];
		$summary = $this->getUnformatted('summary');
		$values = $summary instanceof LanguagesPageFieldValue ? $summary->getArray() : [(string) $summary];
		foreach($values as $value) {
			if(mb_strlen((string) $value) > self::maxSummary) {
				$problems['summary'] = sprintf('At most %d characters, in every language', self::maxSummary);
				break;
			}
		}
		return $problems;
	}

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
