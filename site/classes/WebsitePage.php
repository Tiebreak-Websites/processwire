<?php namespace ProcessWire;

/**
 * Page class of the `website` template: one website of the CMS (see site/AGENTS.md)
 *
 * @property string $title
 * @property string $link_url Front-end URL of the website
 * @property PageArray $languages Languages of the website, default first
 * @property string $templates Page templates the website offers, space separated
 *
 */
class WebsitePage extends Page {

	/**
	 * Containers of a website: page name => template
	 */
	const containers = [
		'pages' => 'website_pages',
		'menus' => 'website_menus',
		'collections' => 'website_collections',
		'blocks' => 'website_blocks',
	];

	/**
	 * Fields of the website page only superusers may change (set in the ProcessWire admin)
	 */
	const superuserFields = ['languages', 'templates'];

	/** @var array<string, Page> Containers found by container(): name => page */
	protected array $containerPages = [];

	/**
	 * A container of this website
	 *
	 * @param string $name One of the keys of self::containers: pages, menus, collections, blocks
	 * @return Page|NullPage
	 *
	 */
	public function container(string $name): Page {
		$template = self::containers[$name] ?? null;
		if($template === null || !$this->id) return $this->wire()->pages->newNullPage();
		// Remembered once found: the API asks for the pages container once per page
		if(isset($this->containerPages[$name])) return $this->containerPages[$name];
		$container = $this->child("name=$name, template=$template, include=all");
		if($container->id) $this->containerPages[$name] = $container;
		return $container;
	}

	/**
	 * Load the containers of several websites in one query (see container())
	 *
	 * @param WebsitePage[] $websites
	 *
	 */
	public static function loadContainers(array $websites): void {
		$byId = [];
		foreach($websites as $website) if($website->id) $byId[$website->id] = $website;
		if(!count($byId)) return;
		$templates = implode('|', self::containers);
		$selector = 'parent=' . implode('|', array_keys($byId)) . ", template=$templates, include=all";
		foreach(wire()->pages->find($selector) as $container) {
			$name = array_search($container->template->name, self::containers, true);
			$website = $byId[$container->parent_id] ?? null;
			if($name === false || !$website || $container->name !== $name) continue;
			$website->containerPages[$name] ??= $container;
		}
	}

	/**
	 * Create the containers that are missing (idempotent)
	 *
	 * @return int Number of containers created
	 *
	 */
	public function ensureContainers(): int {
		$created = 0;
		if(!$this->id || $this->isTrash()) return 0;
		foreach(self::containers as $name => $template) {
			if($this->container($name)->id) continue;
			$this->wire()->pages->add($template, $this, $name, ['title' => ucfirst($name)]);
			$created++;
		}
		return $created;
	}

	/**
	 * Names of the templates this website offers for pages
	 *
	 * The website's templates field, limited to content templates. Empty field: "blocks-page".
	 *
	 * @return string[]
	 *
	 */
	public function pageTemplates(): array {
		$names = Websites::splitNames((string) $this->getUnformatted('templates'));
		$names = array_values(array_intersect($names, array_keys(Websites::instance()->contentTemplates())));
		return count($names) ? $names : ['blocks-page'];
	}

	/**
	 * Names of the website's languages, its default language first
	 *
	 * @return string[]
	 *
	 */
	public function languageNames(): array {
		$languages = $this->getUnformatted('languages');
		$names = [];
		if($languages instanceof PageArray) foreach($languages as $language) $names[] = $language->name;
		return $names;
	}
}
