<?php namespace ProcessWire;

/**
 * Page class of the `website` template: one website of the CMS (see site/AGENTS.md)
 *
 * @property string $title
 * @property string $link_url Front-end URL of the website
 * @property string $contact_email Where its contact form is sent: addresses, comma-separated (translatable)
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
		'documents' => 'website_documents',
		'menus' => 'website_menus',
		'data-tables' => 'website_data_tables',
		'sheet-and-costs' => 'website_sheet_and_costs',
		'collections' => 'website_collections',
		'globals' => 'website_globals',
		'blocks' => 'website_blocks',
	];

	/**
	 * Titles of new containers (default: the name, capitalized)
	 */
	const containerTitles = ['data-tables' => 'Data tables', 'sheet-and-costs' => 'Sheet and costs'];

	/**
	 * Fields of the website page only superusers may change (set in the ProcessWire admin)
	 */
	const superuserFields = ['languages', 'templates'];

	/** @var array<string, Page> Containers found by container(): name => page */
	protected array $containerPages = [];

	/**
	 * A container of this website
	 *
	 * @param string $name One of the keys of self::containers: pages, documents, menus, data-tables, sheet-and-costs, collections, globals, blocks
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
	 * An unpublished container is not missing: unpublishing data-tables, sheet-and-costs or documents turns them off.
	 *
	 * @return int Number of containers created
	 *
	 */
	public function ensureContainers(): int {
		$created = 0;
		if(!$this->id || $this->isTrash()) return 0;
		foreach(self::containers as $name => $template) {
			if($this->container($name)->id) continue;
			$container = $this->wire()->pages->add($template, $this, $name, ['title' => self::containerTitles[$name] ?? ucfirst($name)]);
			$this->activateInAllLanguages($container);
			$created++;
		}
		return $created;
	}

	/**
	 * Make a container active in every language (LanguageSupportPageNames), so pages added to
	 * it are too: new pages get their parent's languages, in the admin and in JsonApi
	 *
	 * @param Page $container
	 *
	 */
	public function activateInAllLanguages(Page $container): void {
		$languages = $this->wire()->languages;
		if(!$container->id || !$languages || !$this->wire()->modules->isInstalled('LanguageSupportPageNames')) return;
		$changed = false;
		foreach($languages as $language) {
			if($language->isDefault() || (int) $container->get("status$language->id") > 0) continue;
			$container->set("status$language->id", Page::statusOn);
			$changed = true;
		}
		if($changed) $container->save(['quiet' => true]);
	}

	/** Core page templates first, in this order (New page offers them so); others follow */
	const pageTemplateOrder = ['basic-page', 'custom-page', 'blocks-page'];

	/**
	 * Names of the templates this website offers for pages
	 *
	 * The website's templates field, limited to content templates: the core ones in
	 * pageTemplateOrder, then the others in the field's order. Empty field: "blocks-page".
	 *
	 * @return string[]
	 *
	 */
	public function pageTemplates(): array {
		$names = Websites::splitNames((string) $this->getUnformatted('templates'));
		$names = array_values(array_intersect($names, array_keys(Websites::instance()->pageTemplateOptions())));
		if(!count($names)) return ['blocks-page'];
		$rank = fn(string $name) => ($i = array_search($name, self::pageTemplateOrder, true)) === false ? count(self::pageTemplateOrder) : $i;
		$order = array_flip($names);
		usort($names, fn($a, $b) => ($rank($a) <=> $rank($b)) ?: ($order[$a] <=> $order[$b]));
		return $names;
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
