<?php namespace ProcessWire;

/**
 * Websites: structure rules and access of the multisite CMS (see site/AGENTS.md)
 *
 * Used by the hooks in site/modules/Multisite/hooks/access/ and site/modules/Multisite/hooks/websites/. Get it with
 * `Websites::instance()`.
 *
 * Access: users with the website-admin or website-editor role (not superusers) may only
 * work on pages of the websites in their `websites` field. These decisions replace
 * ProcessWire's template access for them, so templates made in the admin need no access
 * setup. Everyone else (guests, superusers) gets ProcessWire's own decisions.
 *
 */
class Websites extends Wire {

	const roleAdmin = 'website-admin';
	const roleEditor = 'website-editor';

	/** Who builds block types, globals, collections and custom pages, together with superuser */
	const roleDeveloper = 'developer';

	/** A superuser's rights without the ProcessWire admin (UserPage) */
	const roleNetworkAdmin = 'network-administrator';

	/** The default language's "Active" status: checked = inactive (see addDefaultInactive()) */
	const defaultInactiveField = 'default_inactive';

	/**
	 * Templates of the website structure (not offered as page templates)
	 */
	const structureTemplates = [
		'home', 'website', 'website_pages', 'website_documents', 'website_menus', 'website_data_tables', 'website_collections',
		'website_globals', 'website_blocks', 'menu', 'menu_item', 'data_table', 'collection', 'collection_item', 'global', 'block', 'document',
		'contact', // contacts of modules (Inbox)
		'page_activity', // PageActivity module
	];

	/**
	 * Multi-language fields that use the default language's value when a language has none
	 * ("Blank behavior": inherit). Every other multi-language field remains blank: new ones get
	 * it when they are created (hook multisite/websites-blank-language-values)
	 */
	const inheritBlankFields = ['title', 'link_url', 'contact_email'];

	/**
	 * Template of the items of every collection: their fields are the collection's schema
	 * (CollectionPage), their values their json_data
	 */
	const collectionItemTemplate = 'collection_item';

	/**
	 * Child templates only website admins may add
	 */
	const adminOnlyTemplates = ['menu', 'collection'];

	/**
	 * Templates website editors edit but only website admins add, delete, sort or rename: data
	 * tables (editors change rows and column labels, admins also the columns). Website modules
	 * add theirs (adminStructureTemplates())
	 */
	const adminStructureTemplates = ['data_table'];

	/**
	 * Templates only developers (isDeveloper()) add, change or delete: block types, built in the
	 * CMS app's block builder (BlocksBuilder module)
	 */
	const developerOnlyTemplates = ['block'];

	/**
	 * Templates others edit but only developers add, delete, sort or rename: globals (editors
	 * fill in their values) and collections (their items are everyone's)
	 */
	const developerStructureTemplates = ['global', 'collection'];

	/**
	 * Fields only developers change, by template: the schema of a global, a collection and a
	 * custom page
	 */
	const developerTemplateFields = [
		'global' => ['json_schema'],
		'collection' => ['json_schema'],
		self::customPageTemplate => ['json_schema'],
	];

	/** What developers build, in messages: template => plural */
	const developerLabels = ['block' => 'block types', 'global' => 'globals', 'collection' => 'collections'];

	/**
	 * Page template of unique pages with fields of their own: a schema (json_schema, developers)
	 * and values (json_data), as a global's. Only developers create one from scratch; others copy
	 * an existing one (copyCustomPage())
	 */
	const customPageTemplate = 'custom-page';

	/**
	 * First API path segments that can't be website names, besides ApiRouter's routes
	 */
	const reservedNames = ['auth', 'pw', 'openapi', 'abilities', 'mcp', 'oauth', 'me', 'well-known'];

	/**
	 * First URL segments of the CMS app's own screens (cms/src/routes/): a website with such a
	 * name couldn't be opened there
	 */
	const reservedCmsNames = ['account', 'login', 'network', 'no-access', 'ui-kit'];

	protected static ?Websites $instance = null;

	/** Collection items are being added whose values are saved after them (WebsiteImport): nothing is required yet */
	public bool $itemValuesFollow = false;

	/** Block types and collections being saved whose fields changed between text kinds: id => BlockSchema::textKindChanges() */
	protected array $textKindChanges = [];

	/** @var array<string, array> Sections of website modules (WebsiteModule): container name => definition */
	protected array $modules = [];

	/** Whether the loaded modules were searched for website modules (modules()) */
	protected bool $modulesFound = false;

	/**
	 * The shared instance
	 *
	 * @return Websites
	 *
	 */
	public static function instance(): Websites {
		if(self::$instance === null) self::$instance = wire()->wire(new Websites());
		return self::$instance;
	}

	/**
	 * "a b,c" → ['a', 'b', 'c']
	 *
	 * @param string $value Names separated by spaces, commas or pipes
	 * @return string[]
	 *
	 */
	public static function splitNames(string $value): array {
		return array_values(array_filter(preg_split('/[\s,|]+/', $value) ?: [], 'strlen'));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Website modules                                                                    */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Register a website module's section
	 *
	 * Autoload modules that implement WebsiteModule are found on their own (modules()); this
	 * is for installModule() and modules that aren't autoload.
	 *
	 * @param WebsiteModule $module
	 * @throws WireException When its definition is incomplete or its name is taken
	 *
	 */
	public function addModule(WebsiteModule $module): void {
		$def = $module->websiteModule();
		$name = (string) ($def['name'] ?? '');
		$template = (string) ($def['template'] ?? '');
		if(!preg_match('/^[a-z0-9][a-z0-9-]*$/', $name) || $template === '') {
			throw new WireException($module->className() . ': websiteModule() needs a name (a page name) and a template');
		}
		if(isset(WebsitePage::containers[$name]) || (isset($this->modules[$name]) && $this->modules[$name]['module'] !== $module->className())) {
			throw new WireException($module->className() . ": the website section \"$name\" is taken");
		}
		$pages = [];
		foreach((array) ($def['pages'] ?? []) as $pageName => $page) {
			$pages[(string) $pageName] = ['template' => (string) $page['template'], 'title' => (string) ($page['title'] ?? ucfirst((string) $pageName))];
		}
		$this->modules[$name] = [
			'module' => $module->className(),
			'name' => $name,
			'title' => (string) ($def['title'] ?? ucfirst($name)),
			'template' => $template,
			'pages' => $pages,
			'children' => array_map(fn($names) => array_values((array) $names), (array) ($def['children'] ?? [])),
			'adminOnly' => array_values((array) ($def['adminOnly'] ?? [])),
			'adminStructure' => array_values((array) ($def['adminStructure'] ?? [])),
			'settings' => array_values((array) ($def['settings'] ?? [])),
			'snapshots' => (bool) ($def['snapshots'] ?? true),
			'publicApi' => (bool) ($def['publicApi'] ?? true),
		];
	}

	/**
	 * A website module's settings schema as stored in its containers' json_schema (normalized),
	 * or "" when it has no settings
	 *
	 * @param string $name The module's section name
	 * @return string
	 *
	 */
	public function moduleSettingsSchema(string $name): string {
		$def = $this->modules()[$name] ?? null;
		if(!$def || !count($def['settings'])) return '';
		$schema = BlockSchema::parseSchema(json_encode(['fields' => $def['settings']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		return json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
	}

	/**
	 * Write website modules' settings schemas to their containers' json_schema where it differs
	 * (from installModule(), ensureModuleContainer() and Multisite's migrations/afterData.php)
	 *
	 * @param string|null $name One module's section name, or null for all
	 * @return int Containers updated
	 *
	 */
	public function syncModuleSettings(?string $name = null): int {
		$updated = 0;
		foreach($this->modules() as $sectionName => $def) {
			if($name !== null && $sectionName !== $name) continue;
			$json = $this->moduleSettingsSchema($sectionName);
			$template = $this->wire()->templates->get($def['template']);
			if($json === '' || !$template || !$template->hasField('json_schema')) continue;
			foreach($this->wire()->pages->find("parent.template=website, template=$def[template], name=$sectionName, include=all") as $container) {
				if((string) $container->getUnformatted('json_schema') === $json) continue;
				$container->of(false);
				$container->set('json_schema', $json);
				$container->save('json_schema', ['quiet' => true]);
				$updated++;
			}
		}
		return $updated;
	}

	/**
	 * A website module's settings for a website: its container's json_data, as stored (values
	 * keyed by the settings' names; translatable text as { language: text }). Empty when the module
	 * is off for the website or has no settings.
	 *
	 * @param WebsitePage $website
	 * @param string $name The module's section name
	 * @return array
	 *
	 */
	public function moduleSettings(WebsitePage $website, string $name): array {
		$container = $website->container($name);
		if(!$container->id || !$container->template->hasField('json_data')) return [];
		$values = json_decode((string) $container->getUnformatted('json_data'), true);
		return is_array($values) && !array_is_list($values) ? $values : [];
	}

	/**
	 * The website module whose container template this is, or null
	 */
	protected function moduleOfContainer(Page $page): ?array {
		foreach($this->modules() as $name => $def) {
			if($page->template->name === $def['template'] && $page->name === $name && $page->parent instanceof WebsitePage) return $def;
		}
		return null;
	}

	/** Fields of a website module's container website admins change: its settings' values and their files */
	const moduleSettingsFields = ['json_data', 'images', 'files'];

	/**
	 * Sections of the website modules (installed autoload modules that implement WebsiteModule): container name => definition
	 * (WebsiteModule::websiteModule(), completed, with `module`: its class name)
	 *
	 * @return array<string, array>
	 *
	 */
	public function modules(): array {
		if(!$this->modulesFound) {
			// Loaded modules only: autoload modules are instances, others placeholders
			$this->modulesFound = true;
			foreach($this->wire()->modules as $module) {
				if($module instanceof WebsiteModule && !$this->moduleOf($module)) $this->addModule($module);
			}
		}
		return $this->modules;
	}

	/**
	 * The section of a website module by its module's class name, or null
	 */
	public function moduleOf(WebsiteModule|string $module): ?array {
		$class = is_string($module) ? $module : $module->className();
		foreach($this->modules() as $def) if($def['module'] === $class) return $def;
		return null;
	}

	/**
	 * Every template of the website modules' sections (containers, their pages, allowed children)
	 *
	 * @return string[]
	 *
	 */
	public function moduleTemplates(): array {
		$names = [];
		foreach($this->modules() as $def) {
			$names[] = $def['template'];
			foreach($def['pages'] as $page) $names[] = $page['template'];
			foreach($def['children'] as $parent => $children) array_push($names, $parent, ...$children);
		}
		return array_values(array_unique($names));
	}

	/**
	 * Templates of structure pages website users never edit, delete or add: the containers
	 * (core and modules') and the pages modules create in theirs
	 *
	 * @return string[]
	 *
	 */
	public function containerTemplates(): array {
		$names = array_values(WebsitePage::containers);
		foreach($this->modules() as $def) {
			$names[] = $def['template'];
			foreach($def['pages'] as $page) $names[] = $page['template'];
		}
		return array_values(array_unique($names));
	}

	/**
	 * Child templates only website admins may add: adminOnlyTemplates and the modules'
	 *
	 * @return string[]
	 *
	 */
	public function adminOnlyTemplates(): array {
		$names = self::adminOnlyTemplates;
		foreach($this->modules() as $def) array_push($names, ...$def['adminOnly']);
		return $names;
	}

	/**
	 * Templates editors edit but only admins add, delete, sort or rename: adminStructureTemplates and the modules'
	 *
	 * @return string[]
	 *
	 */
	public function adminStructureTemplates(): array {
		$names = self::adminStructureTemplates;
		foreach($this->modules() as $def) array_push($names, ...$def['adminStructure']);
		return $names;
	}

	/**
	 * Install a website module: let websites have its container (the website template's
	 * child templates) and create it, with its pages, in every website (from the module's ___install())
	 *
	 * @param WebsiteModule $module
	 * @return int Number of websites it was added to
	 *
	 */
	public function installModule(WebsiteModule $module): int {
		$this->addModule($module);
		$def = $this->moduleOf($module);
		$this->allowUnderWebsite($def['template'], true);
		$this->syncModuleSettings($def['name']);
		$added = 0;
		foreach($this->wire()->pages->find('parent=1, template=website, include=all') as $website) {
			if($website instanceof WebsitePage && !$website->isTrash() && $website->ensureModuleContainer($def['name'])) $added++;
		}
		return $added;
	}

	/**
	 * Uninstall a website module: delete its container with all pages below it in every
	 * website, and take it off the website template's child templates (from the module's
	 * ___uninstall(), before it deletes its templates). Content is deleted, not trashed.
	 *
	 * @param WebsiteModule $module
	 * @return int Number of pages deleted (containers and pages below them)
	 *
	 */
	public function uninstallModule(WebsiteModule $module): int {
		$def = $this->moduleOf($module) ?? (function() use ($module) { $this->addModule($module); return $this->moduleOf($module); })();
		$pages = $this->wire()->pages;
		$deleted = 0;
		$containers = $pages->find("parent.template=website, template=$def[template], include=all");
		foreach($containers as $container) {
			$deleted += 1 + $pages->count("has_parent=$container, include=all");
			$pages->delete($container, true, ['uncacheAll' => true]);
		}
		$this->allowUnderWebsite($def['template'], false);
		unset($this->modules[$def['name']]);
		return $deleted;
	}

	/**
	 * Add a container template to the website template's child templates, or take it off
	 */
	protected function allowUnderWebsite(string $templateName, bool $allow): void {
		$website = $this->wire()->templates->get('website');
		$template = $this->wire()->templates->get($templateName);
		if(!$website || !$template) return;
		$ids = array_map('intval', $website->childTemplates);
		$has = in_array($template->id, $ids, true);
		if($allow === $has) return;
		$website->childTemplates = $allow ? array_merge($ids, [$template->id]) : array_values(array_diff($ids, [$template->id]));
		$website->save();
	}

	/* ---------------------------------------------------------------------------------- */
	/* Structure                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website a page belongs to (the website page itself for a website)
	 *
	 * A repeater item belongs to the website of the page that holds it. Works for new pages
	 * that have a parent.
	 *
	 * @param Page $page
	 * @return WebsitePage|null
	 *
	 */
	public function websiteOf(Page $page): ?WebsitePage {
		if($page instanceof RepeaterPage) {
			$forPage = $page->getForPageRoot();
			if(!$forPage || !$forPage->id) return null;
			$page = $forPage;
		}
		$p = $page;
		while($p && $p->id !== 1) {
			if($p instanceof WebsitePage) return $p;
			if(!$p->parent_id) break;
			$p = $p->parent;
			if(!$p || !$p->id) break;
		}
		return null;
	}

	/**
	 * The container a page is in (pages, documents, menus, data-tables, collections, globals, blocks), null for the website itself
	 *
	 * @param Page $page
	 * @return string|null
	 *
	 */
	public function sectionOf(Page $page): ?string {
		if($page instanceof RepeaterPage) $page = $page->getForPageRoot();
		$p = $page;
		if(!$p) return null;
		while($p && $p->id && $p->id !== 1) {
			$section = array_search($p->template->name, WebsitePage::containerTemplates(), true);
			if($section !== false) return $section;
			if($p instanceof WebsitePage) return null;
			$p = $p->parent;
		}
		return null;
	}

	/**
	 * May the page be in its website's public API? False in the section of a website module
	 * with `publicApi` false: its changes don't clear the website's cached responses
	 */
	public function inPublicApi(Page $page): bool {
		return $this->modules()[(string) $this->sectionOf($page)]['publicApi'] ?? true;
	}

	/**
	 * Templates of the website modules' containers that aren't part of website snapshots
	 * (`snapshots` false)
	 *
	 * @return string[]
	 *
	 */
	public function templatesWithoutSnapshots(): array {
		return array_values(array_map(fn($def) => $def['template'], array_filter($this->modules(), fn($def) => !$def['snapshots'])));
	}

	/**
	 * Templates websites can use for pages (their Page templates): name => label
	 *
	 * Every template except system, repeater and structure templates and website modules'.
	 *
	 * @return array<string, string>
	 *
	 */
	public function pageTemplateOptions(): array {
		$out = [];
		foreach($this->wire()->templates as $template) {
			/** @var Template $template */
			if($template->flags & Template::flagSystem) continue;
			if(str_starts_with($template->name, 'repeater_')) continue;
			if(in_array($template->name, self::structureTemplates, true)) continue;
			if(in_array($template->name, $moduleTemplates ??= $this->moduleTemplates(), true)) continue;
			$out[$template->name] = $template->getLabel() ?: $template->name;
		}
		ksort($out);
		return $out;
	}

	/**
	 * Add the default_inactive field (the default language's "Active" status) to a template,
	 * after its title: page templates have it (idempotent)
	 */
	public function addDefaultInactive(Template $template): void {
		$field = $this->wire()->fields->get(self::defaultInactiveField);
		if(!$field || $template->hasField($field)) return;
		$fieldgroup = $template->fieldgroup;
		$title = $fieldgroup->getField('title');
		$title ? $fieldgroup->insertAfter($field, $title) : $fieldgroup->prepend($field);
		$fieldgroup->save();
	}

	/**
	 * Is the page inactive in the install's default language (its default_inactive field)?
	 */
	public static function inactiveInDefault(Page $page): bool {
		return $page->template && $page->template->hasField(self::defaultInactiveField) && (int) $page->getUnformatted(self::defaultInactiveField) === 1;
	}

	/**
	 * Templates allowed for new children of a page in a website (for everyone)
	 *
	 * @param Page $parent
	 * @return string[]|null Template names, or null when no website rule applies (outside websites)
	 *
	 */
	public function allowedChildTemplates(Page $parent): ?array {
		$website = $this->websiteOf($parent);
		if(!$website) return null;
		$name = $parent->template->name;
		if($parent instanceof WebsitePage) return array_values(WebsitePage::containerTemplates());
		switch($name) {
			case 'website_pages': return $website->pageTemplates();
			case 'website_menus': return ['menu'];
			case 'menu':
			case 'menu_item': return ['menu_item'];
			case 'website_documents': return ['document'];
			case 'website_data_tables': return ['data_table'];
			case 'website_collections': return ['collection'];
			case 'website_globals': return ['global'];
			case 'collection': return [self::collectionItemTemplate];
			case 'website_blocks': return ['block'];
		}
		// Website modules: their own templates have the children they allow, and no others
		foreach($this->modules() as $def) {
			if(isset($def['children'][$name])) return $def['children'][$name];
		}
		if(in_array($name, $this->moduleTemplates(), true)) return [];
		// A page in the pages tree may have child pages; collection items and blocks may not
		return $this->sectionOf($parent) === 'pages' ? $website->pageTemplates() : [];
	}

	/**
	 * Names that can't be website names: they are API paths or the CMS app's own screens
	 *
	 * @return string[]
	 *
	 */
	public function reservedNames(): array {
		$names = array_merge(self::reservedNames, self::reservedCmsNames);
		$router = $this->wire()->modules->get('ApiRouter');
		if($router instanceof ApiRouter) {
			$names = array_merge($names, $router->getReservedRoutes());
			foreach($router->getRoutes() as $route) {
				$first = $route['segments'][0] ?? '';
				if($first !== '' && $first[0] !== '[') $names[] = strtolower($first);
			}
		}
		return array_values(array_unique($names));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Adding websites and their setup (the CMS app's Network; access: the endpoints)     */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Add a website, unpublished, with its containers (hooks create-containers, add-module-containers)
	 *
	 * @param string $title
	 * @param string $name Its API path; taken names are an error, not made unique
	 * @param string[] $languages Language names, the website's default first
	 * @param string[] $templates Page templates it offers
	 * @return WebsitePage
	 * @throws WebsiteRuleException With errors keyed by title, name, languages or templates
	 *
	 */
	public function addWebsite(string $title, string $name, array $languages, array $templates): WebsitePage {
		$pages = $this->wire()->pages;
		$title = trim($title);
		$name = trim($name);
		$errors = [];
		if($title === '') $errors['title'] = 'Enter a name';
		if(!preg_match('/^[a-z0-9][a-z0-9-]*$/', $name)) {
			$errors['name'] = 'Use lowercase letters, numbers and - only';
		} else if($pages->count("parent=1, name=$name, include=all")) {
			$errors['name'] = "\"$name\" is taken";
		} else if(in_array($name, $this->reservedNames(), true)) {
			$errors['name'] = "\"$name\" is used by the API or the CMS app";
		}
		if(count($errors)) throw new WebsiteRuleException('Check the website', $errors);

		$website = $this->wire(new WebsitePage($this->wire()->templates->get('website')));
		$website->of(false);
		$website->parent = $pages->get(1);
		$website->name = $name;
		$website->title = $title;
		$website->addStatus(Page::statusUnpublished);
		$this->setWebsiteSetup($website, $languages, $templates);

		// All or nothing: the website and its containers
		$database = $this->wire()->database;
		$database->beginTransaction();
		try {
			$website->save();
			// As a page added in the admin or JsonApi: active in the home page's languages (all)
			$website->activateInAllLanguages($website);
			$database->commit();
		} catch(\Throwable $e) {
			if($database->inTransaction()) $database->rollBack();
			throw $e;
		}
		return $website;
	}

	/**
	 * Change a website's languages and page templates and save it (null: leave as it is)
	 *
	 * @param WebsitePage $website
	 * @param string[]|null $languages Language names, the website's default first
	 * @param string[]|null $templates Page templates it offers
	 * @throws WebsiteRuleException With errors keyed by languages or templates
	 *
	 */
	public function saveWebsiteSetup(WebsitePage $website, ?array $languages, ?array $templates): void {
		$website->of(false);
		$this->setWebsiteSetup($website, $languages, $templates);
		$website->save();
	}

	/**
	 * Set a website's languages and page templates, without saving
	 *
	 * @param WebsitePage $website
	 * @param string[]|null $languages
	 * @param string[]|null $templates
	 * @throws WebsiteRuleException
	 *
	 */
	protected function setWebsiteSetup(WebsitePage $website, ?array $languages, ?array $templates): void {
		if($languages !== null) {
			$list = $this->wire()->pages->newPageArray();
			foreach(array_unique($languages) as $name) {
				$language = $this->wire()->languages->get($this->wire()->sanitizer->pageName((string) $name));
				if(!$language instanceof Language || !$language->id) {
					throw new WebsiteRuleException('Unknown language', ['languages' => "Unknown language \"$name\""]);
				}
				$list->add($language);
			}
			if(!$list->count()) throw new WebsiteRuleException('Choose a language', ['languages' => 'Choose at least one']);
			$website->set('languages', $list);
		}
		if($templates !== null) {
			$unknown = array_diff($templates, array_keys($this->pageTemplateOptions()));
			if(count($unknown)) throw new WebsiteRuleException('Not page templates', ['templates' => 'Not page templates: ' . implode(', ', $unknown)]);
			if(!count($templates)) throw new WebsiteRuleException('Choose a template', ['templates' => 'Choose at least one']);
			$website->set('templates', implode(' ', array_unique($templates)));
		}
	}

	/* ---------------------------------------------------------------------------------- */
	/* Users                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Is the user a website user: website-admin or website-editor, not superuser?
	 *
	 * Only website users get this class's access decisions.
	 *
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function isWebsiteUser(?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		// isGuest(), not isLoggedin(): isLoggedin() is true only for the user of the current
		// request, so asking about another user (an admin's user editor) always said no
		if($user->isGuest() || $user->isSuperuser()) return false;
		return $user->hasRole(self::roleAdmin) || $user->hasRole(self::roleEditor);
	}

	/**
	 * May the user use the ProcessWire admin? Superusers, but not network administrators
	 *
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function canUseAdmin(?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		return $user->isSuperuser() && !($user instanceof UserPage && $user->isNetworkAdministrator());
	}

	/**
	 * Is the user a developer: a superuser's rights and the developer role?
	 *
	 * Only developers build what holds a schema (block types, globals, collections, custom pages):
	 * not network administrators, nor superusers without the role.
	 *
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function isDeveloper(?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		return $user->isSuperuser() && $user->hasRole(self::roleDeveloper);
	}

	/**
	 * Is the user a website admin (role website-admin)?
	 *
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function isWebsiteAdmin(?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		return $user->hasRole(self::roleAdmin);
	}

	/**
	 * Websites the user works on (their websites field)
	 *
	 * @param User|null $user Default: current user
	 * @return PageArray Of WebsitePage
	 *
	 */
	public function websitesOf(?User $user = null): PageArray {
		$user = $user ?: $this->wire()->user;
		$websites = $user->getUnformatted('websites');
		return $websites instanceof PageArray ? $websites : $this->wire()->pages->newPageArray();
	}

	/**
	 * Are both the same website (or both none)?
	 *
	 * @param Page|null $a
	 * @param Page|null $b
	 * @return bool
	 *
	 */
	public static function same(?Page $a, ?Page $b): bool {
		return ($a ? $a->id : 0) === ($b ? $b->id : 0);
	}

	/**
	 * Does the user work on this website?
	 *
	 * @param WebsitePage|null $website
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function hasWebsite(?WebsitePage $website, ?User $user = null): bool {
		return $website !== null && $this->websitesOf($user)->has($website);
	}

	/**
	 * Children of several pages (any status), in one query: parent id => children in order
	 *
	 * Same as `$parent->children('include=all')` for each parent. Parents sorted by their
	 * own field (not "sort") are loaded on their own.
	 *
	 * @param Page[] $parents
	 * @return array<int, Page[]>
	 *
	 */
	public function childrenOf(array $parents): array {
		$out = [];
		$ids = [];
		foreach($parents as $parent) {
			if(!$parent->id) continue;
			$out[$parent->id] = [];
			if($parent->sortfield() === 'sort') {
				$ids[] = $parent->id;
			} else {
				foreach($parent->children('include=all') as $child) $out[$parent->id][] = $child;
			}
		}
		if(count($ids)) {
			$selector = 'parent=' . implode('|', $ids) . ', include=all, sort=sort';
			foreach($this->wire()->pages->find($selector) as $child) $out[$child->parent_id][] = $child;
		}
		return $out;
	}

	/**
	 * Blocks on pages that use each block type (unpublished blocks and pages too, not pages in
	 * the trash): block type id => count. Blocks name their type (PageBlocks), so each type is
	 * counted on the pages of its own website.
	 *
	 * @param int[] $typeIds
	 * @return array<int, int> Every given id, 0 when unused
	 *
	 */
	public function blockUsage(array $typeIds): array {
		$typeIds = array_values(array_unique(array_filter(array_map('intval', $typeIds))));
		$out = array_fill_keys($typeIds, 0);
		if(!count($typeIds)) return $out;
		// Types by website: website id => type name => type id
		$byWebsite = [];
		foreach($this->wire()->pages->getById($typeIds, ['template' => $this->wire()->templates->get('block'), 'findAll' => true]) as $type) {
			$website = $this->websiteOf($type);
			if($website) $byWebsite[$website->id][$type->name] = $type->id;
		}
		foreach($byWebsite as $websiteId => $names) {
			foreach($this->countBlocks($websiteId, array_keys($names)) as $name => $count) $out[$names[$name]] = $count;
		}
		return $out;
	}

	/**
	 * Blocks of these types on the website's blocks pages (unpublished too, not in the trash)
	 *
	 * @param int $websiteId
	 * @param string[] $names Block type names
	 * @return array<string, int> Name => count
	 *
	 */
	protected function countBlocks(int $websiteId, array $names): array {
		$out = array_fill_keys($names, 0);
		foreach($this->blocksPageData($websiteId) as $json) {
			foreach(PageBlocks::decode($json) as $block) {
				$type = (string) ($block['type'] ?? '');
				if(isset($out[$type])) $out[$type]++;
			}
		}
		return $out;
	}

	/**
	 * The stored json_data of the website's blocks pages (any status, not in the trash), in one
	 * query: page id => json
	 *
	 * @param int $websiteId
	 * @return array<int, string>
	 *
	 */
	protected function blocksPageData(int $websiteId): array {
		$field = $this->wire()->fields->get('json_data');
		if(!$field || $websiteId < 1) return [];
		$ids = $this->wire()->pages->findIDs('template=' . PageBlocks::template . ", has_parent=$websiteId, include=all, check_access=0");
		$out = [];
		foreach(array_chunk($ids, 500) as $chunk) {
			$in = implode(',', array_map('intval', $chunk));
			$query = $this->wire()->database->query("SELECT pages_id, data FROM `{$field->getTable()}` WHERE pages_id IN($in)");
			while($row = $query->fetch(\PDO::FETCH_NUM)) $out[(int) $row[0]] = (string) $row[1];
			$query->closeCursor();
		}
		return $out;
	}

	/**
	 * Widgets left off a website's dashboard in the CMS app: the values of its dashboard_hidden
	 * options (none: every widget shows)
	 *
	 * @param Page $website
	 * @return string[]
	 *
	 */
	public function dashboardHidden(Page $website): array {
		if(!$website->template->hasField('dashboard_hidden')) return [];
		$value = $website->getUnformatted('dashboard_hidden');
		$names = [];
		if($value instanceof SelectableOptionArray) foreach($value as $option) $names[] = (string) $option->value;
		return $names;
	}

	/**
	 * The brand name of this instance: the home page's title in the default language (the network
	 * settings), or "" when it is empty or still ProcessWire's "Home". Used as $config->cmsName
	 * (site/ready.php; else VITE_CMS_NAME) and by the CMS app's build (GET /api/cms/settings/).
	 *
	 * @return string
	 *
	 */
	public function brandName(): string {
		$title = $this->wire()->pages->get(1)->getUnformatted('title');
		if($title instanceof LanguagesPageFieldValue) $title = $title->getDefaultValue();
		$title = trim((string) $title);
		return $title === 'Home' ? '' : $title;
	}

	/**
	 * The network's accent color in the CMS app: the home page's accent_color as #rrggbb, or ""
	 * when it is empty or not a hex color (the CMS then uses VITE_CMS_ACCENT or its theme's).
	 * Websites' own: accentColors()
	 *
	 * @param Page $home
	 * @return string
	 *
	 */
	public function accentColor(Page $home): string {
		if(!$home->template->hasField('accent_color')) return '';
		return $this->hexColor((string) $home->getUnformatted('accent_color'));
	}

	/**
	 * The websites' own accent colors in the CMS app (their accent_color)
	 *
	 * One query for all of them, not one per website.
	 *
	 * @param WebsitePage[] $websites
	 * @return array<int, string> Website id => #rrggbb, only websites with a valid color
	 *
	 */
	protected function accentColors(array $websites): array {
		$field = $this->wire()->fields->get('accent_color');
		$ids = [];
		foreach($websites as $website) if($website->template->hasField('accent_color')) $ids[] = (int) $website->id;
		if(!$field || !count($ids)) return [];
		$table = $this->wire()->database->escapeTable($field->getTable());
		$query = $this->wire()->database->prepare("SELECT pages_id, data FROM `$table` WHERE pages_id IN(" . implode(',', $ids) . ')');
		$query->execute();
		return array_filter(array_map(fn($color) => $this->hexColor((string) $color), $query->fetchAll(\PDO::FETCH_KEY_PAIR)));
	}

	/**
	 * A color as lowercase #rrggbb, or "" when it isn't one
	 *
	 * @param string $color
	 * @return string
	 *
	 */
	protected function hexColor(string $color): string {
		$color = trim($color);
		return preg_match('/^#[0-9a-fA-F]{6}$/', $color) ? strtolower($color) : '';
	}

	/**
	 * Websites of the user for the CMS app's website switcher (GET /api/me/websites/)
	 *
	 * Superusers: every website, as admin. Website users: their websites with their role.
	 * Others: none. A short summary of each, without per-website queries, so it stays fast
	 * with hundreds of websites; cmsWebsite() has the details of the one being edited.
	 *
	 * @param User|null $user Default: current user
	 * @return array[] { id, name, title, published, hidden, role, logo (URL or null), accentColor (#rrggbb or "") }
	 *
	 */
	public function cmsWebsites(?User $user = null): array {
		[$websites, $role] = $this->cmsWebsitePages($user ?: $this->wire()->user);
		$logos = $this->logoUrls($websites);
		$accents = $this->accentColors($websites);
		$out = [];
		foreach($websites as $website) {
			$out[] = [
				'id' => $website->id,
				'name' => $website->name,
				'title' => (string) $website->getUnformatted('title'),
				'published' => !$website->isUnpublished(),
				'hidden' => $website->isHidden(),
				'role' => $role,
				'logo' => $logos[$website->id] ?? null,
				// The CMS app's accent while editing this website ("": the network's)
				'accentColor' => $accents[$website->id] ?? '',
			];
		}
		return $out;
	}

	/**
	 * URLs of the websites' logos, small enough for a card (SVG: the file itself)
	 *
	 * One query for all of them, not one per website.
	 *
	 * @param WebsitePage[] $websites
	 * @return array<int, string> Website id => URL, only websites with a logo
	 *
	 */
	protected function logoUrls(array $websites): array {
		$field = $this->wire()->fields->get('logo');
		$ids = array_map(fn(Page $website) => (int) $website->id, $websites);
		if(!$field || !count($ids)) return [];
		$table = $this->wire()->database->escapeTable($field->getTable());
		$query = $this->wire()->database->prepare("SELECT pages_id, data FROM `$table` WHERE sort=0 AND pages_id IN(" . implode(',', $ids) . ')');
		$query->execute();
		$files = $query->fetchAll(\PDO::FETCH_KEY_PAIR);
		$urls = [];
		foreach($websites as $website) {
			$file = (string) ($files[$website->id] ?? '');
			if($file === '') continue;
			$images = $this->wire(new Pageimages($website));
			$images->setField($field);
			$logo = $this->wire(new Pageimage($images, $file));
			if(!is_file($logo->filename())) continue;
			$urls[$website->id] = ($logo->ext() === 'svg' ? $logo : $logo->maxSize(480, 240, ['allowOriginal' => true]))->httpUrl();
		}
		return $urls;
	}

	/**
	 * One website of the user with what the CMS app needs to edit it (GET /api/me/websites/{name}/)
	 *
	 * @param string $name Website name
	 * @param User|null $user Default: current user
	 * @return array|null Null when it doesn't exist or isn't the user's
	 *
	 */
	public function cmsWebsite(string $name, ?User $user = null): ?array {
		[$websites, $role] = $this->cmsWebsitePages($user ?: $this->wire()->user);
		foreach($websites as $website) {
			if($website->name === $name) return $this->cmsDetails([$website], $role)[0];
		}
		return null;
	}

	/**
	 * The websites a user works on in the CMS app (not in the trash) and their role on them
	 *
	 * @param User $user
	 * @return array{0: WebsitePage[], 1: string} Websites, role (admin or editor)
	 *
	 */
	protected function cmsWebsitePages(User $user): array {
		if($user->isSuperuser()) {
			$websites = $this->wire()->pages->find('parent=1, template=website, include=all, sort=sort');
			$role = 'admin';
		} else if($this->isWebsiteUser($user)) {
			$websites = $this->websitesOf($user);
			$role = $this->isWebsiteAdmin($user) ? 'admin' : 'editor';
		} else {
			return [[], 'editor'];
		}
		$list = [];
		foreach($websites as $website) {
			if($website instanceof WebsitePage && !$website->isTrash()) $list[] = $website;
		}
		return [$list, $role];
	}

	/**
	 * Details of websites for the CMS app: role, containers, collections, menus, data tables,
	 * documents, globals, block types and website modules
	 *
	 * @param WebsitePage[] $websites
	 * @param string $role admin or editor
	 * @return array[]
	 *
	 */
	protected function cmsDetails(array $websites, string $role): array {
		$title = fn(Page $p) => (string) $p->getUnformatted('title');
		// Containers, and the children of each kind, in one query each, not one per website
		WebsitePage::loadContainers($websites);
		$children = [];
		foreach(['collections', 'menus', 'data-tables', 'globals', 'blocks'] as $name) {
			$containers = [];
			foreach($websites as $website) $containers[] = $website->container($name);
			$children[$name] = $this->childrenOf($containers);
		}
		$blockIds = [];
		foreach($children['blocks'] as $list) foreach($list as $b) $blockIds[] = $b->id;
		// Blocks of pages using each type: the block builder warns before removing fields
		$usage = $this->blockUsage($blockIds);
		$out = [];
		foreach($websites as $website) {
			/** @var WebsitePage $website */
			$collections = [];
			foreach($children['collections'][$website->container('collections')->id] ?? [] as $c) {
				/** @var CollectionPage $c */
				$collections[] = [
					'id' => $c->id, 'name' => $c->name, 'title' => $title($c), 'published' => !$c->isUnpublished(),
					// What one item is called ("" when not set)
					'itemLabel' => $c instanceof CollectionPage ? ($c->schema()['itemLabel'] ?? '') : '',
					'columns' => $c instanceof CollectionPage ? $c->columnNames() : [],
					// The effective "Children sorted by": the template's setting overrides the page's
					'sort' => (string) ($c->sortfield() ?: 'sort'),
				];
			}
			$menus = [];
			foreach($children['menus'][$website->container('menus')->id] ?? [] as $m) {
				$menus[] = ['id' => $m->id, 'name' => $m->name, 'title' => $title($m)];
			}
			// Data tables are optional: an unpublished data-tables container turns them off
			$tablesContainer = $website->container('data-tables');
			$tablesOn = $tablesContainer->id && !$tablesContainer->isUnpublished();
			$dataTables = [];
			if($tablesOn) foreach($children['data-tables'][$tablesContainer->id] ?? [] as $t) {
				$dataTables[] = ['id' => $t->id, 'name' => $t->name, 'title' => $title($t), 'published' => !$t->isUnpublished(), 'hidden' => $t->isHidden()];
			}
			// Documents are optional too: an unpublished documents container turns them off. Their
			// order is the container's "Children sorted by" (set in the admin)
			$documents = $website->container('documents');
			$documentsOn = $documents->id && !$documents->isUnpublished();
			$globals = [];
			foreach($children['globals'][$website->container('globals')->id] ?? [] as $g) {
				$globals[] = ['id' => $g->id, 'name' => $g->name, 'title' => $title($g), 'published' => !$g->isUnpublished(), 'hidden' => $g->isHidden()];
			}
			$blocks = [];
			foreach($children['blocks'][$website->container('blocks')->id] ?? [] as $b) {
				$blocks[] = ['id' => $b->id, 'name' => $b->name, 'title' => $title($b), 'usage' => $usage[$b->id] ?? 0];
			}
			// Website modules that are on for it: their container exists and is published
			$modules = [];
			foreach($this->modules() as $name => $def) {
				$container = $website->container($name);
				if(!$container->id || $container->isUnpublished()) continue;
				// The pages it made in its container: name => id (null when missing)
				$own = [];
				foreach($def['pages'] as $pageName => $page) {
					$own[$pageName] = $this->wire()->pages->get("parent=$container, name=$pageName, template=$page[template], include=all")->id ?: null;
				}
				// settings: it has settings (the CMS module's Settings screen, website admins)
				$modules[] = ['name' => $name, 'module' => $def['module'], 'title' => $def['title'], 'id' => $container->id, 'pages' => (object) $own, 'settings' => count($def['settings']) > 0];
			}
			$out[] = [
				'id' => $website->id,
				'name' => $website->name,
				'title' => $title($website),
				'published' => !$website->isUnpublished(),
				'hidden' => $website->isHidden(),
				'role' => $role,
				'url' => (string) $website->getUnformatted('link_url'),
				// Address of its staging front end ("" when not set)
				'stagingUrl' => $website->template->hasField('staging_url') ? (string) $website->getUnformatted('staging_url') : '',
				// Widgets left off its dashboard in the CMS app (option values of dashboard_hidden)
				'dashboardHidden' => $this->dashboardHidden($website),
				'languages' => $website->languageNames(),
				'pageTemplates' => $website->pageTemplates(),
				'pagesId' => $website->container('pages')->id ?: null,
				'menusId' => $website->container('menus')->id ?: null,
				// Null when the website has no documents (its container is missing or unpublished)
				'documentsId' => $documentsOn ? $documents->id : null,
				'documentsSort' => $documentsOn ? (string) ($documents->sortfield() ?: 'sort') : 'sort',
				// Null when the website has no data tables (its container is missing or unpublished)
				'dataTablesId' => $tablesOn ? $tablesContainer->id : null,
				'collectionsId' => $website->container('collections')->id ?: null,
				'globalsId' => $website->container('globals')->id ?: null,
				'blocksId' => $website->container('blocks')->id ?: null,
				'collections' => $collections,
				'menus' => $menus,
				'dataTables' => $dataTables,
				'globals' => $globals,
				'blocks' => $blocks,
				'modules' => $modules,
			];
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Websites affected by a schema change (public API cache)                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Websites whose content uses a field: pages of templates with it (also through repeaters
	 * and field groups, whose items live outside websites) and block types, globals, collections or
	 * custom pages with it as a field group (`"field":"name"` in their schema)
	 *
	 * @param Field $field
	 * @return int[] Website IDs
	 *
	 */
	public function websitesUsingField(Field $field): array {
		$templateIds = [];
		$groups = [];
		$seen = [];
		$this->fieldUsage($field, $templateIds, $groups, $seen);
		return $this->uniqueIds(array_merge($this->websitesUsingTemplateIds(array_keys($templateIds)), $this->websitesUsingGroups(array_keys($groups))));
	}

	/**
	 * Websites whose content uses a template: its pages (a repeater's template: the pages
	 * with the repeater), and websites naming it (their page templates)
	 *
	 * @param Template $template
	 * @return int[] Website IDs
	 *
	 */
	public function websitesUsingTemplate(Template $template): array {
		$owner = $this->repeaterOwner($template);
		$ids = $owner ? $this->websitesUsingField($owner) : $this->websitesUsingTemplateIds([$template->id]);
		// Named in a `templates` field: a website's page templates
		$name = $this->wire()->sanitizer->selectorValue($template->name);
		$refs = $this->wire()->pages->findIDs("templates%=$name, include=all, check_access=0");
		return $this->uniqueIds(array_merge($ids, $this->websitesOfPageIds($refs)));
	}

	/**
	 * Websites using a language (its Languages field); every website for the default language,
	 * which websites without languages use
	 *
	 * @param Page $language
	 * @return int[] Website IDs
	 *
	 */
	public function websitesUsingLanguage(Page $language): array {
		$languages = $this->wire()->languages;
		$pages = $this->wire()->pages;
		if(!$languages || $language->id === $languages->getDefault()->id) {
			return $pages->findIDs('parent=1, template=website, include=all, check_access=0');
		}
		return $pages->findIDs("parent=1, template=website, languages=$language->id, include=all, check_access=0");
	}

	/**
	 * Templates with a field (through the repeaters and field groups holding it) and the field
	 * groups on the way
	 *
	 * @param Field $field
	 * @param array<int, bool> $templateIds Filled: templates of pages in websites
	 * @param array<string, bool> $groups Filled: names of field groups (FieldsetPage fields)
	 * @param array<int, bool> $seen Fields done
	 *
	 */
	protected function fieldUsage(Field $field, array &$templateIds, array &$groups, array &$seen): void {
		if(isset($seen[$field->id])) return;
		$seen[$field->id] = true;
		if($field->type instanceof FieldtypeFieldsetPage) $groups[$field->name] = true;
		foreach($field->getTemplates() as $template) {
			/** @var Template $template */
			$owner = $this->repeaterOwner($template);
			if($owner) $this->fieldUsage($owner, $templateIds, $groups, $seen);
			else $templateIds[$template->id] = true;
		}
	}

	/**
	 * The repeater or field group (FieldtypeRepeater) whose items use a template, null for other templates
	 *
	 * @param Template $template
	 * @return Field|null
	 *
	 */
	protected function repeaterOwner(Template $template): ?Field {
		if(!str_starts_with($template->name, 'repeater_')) return null;
		$field = $this->wire()->fields->get(substr($template->name, strlen('repeater_')));
		return $field && $field->type instanceof FieldtypeRepeater ? $field : null;
	}

	/**
	 * Websites with pages of these templates, in one query: a page is in a website when the
	 * website is the page, its parent or one of its parent's parents (pages_parents)
	 *
	 * @param int[] $templateIds
	 * @return int[] Website IDs
	 *
	 */
	protected function websitesUsingTemplateIds(array $templateIds): array {
		$templateIds = array_values(array_unique(array_filter(array_map('intval', $templateIds))));
		$websites = $this->wire()->pages->findIDs('parent=1, template=website, include=all, check_access=0');
		if(!count($templateIds) || !count($websites)) return [];
		$t = implode(',', $templateIds); // integers only
		$w = implode(',', array_map('intval', $websites));
		$query = $this->wire()->database->prepare(
			"SELECT id FROM pages WHERE templates_id IN($t) AND id IN($w) " .
			"UNION SELECT DISTINCT parent_id FROM pages WHERE templates_id IN($t) AND parent_id IN($w) " .
			"UNION SELECT DISTINCT pp.parents_id FROM pages AS p JOIN pages_parents AS pp ON pp.pages_id=p.parent_id " .
			"WHERE p.templates_id IN($t) AND pp.parents_id IN($w)"
		);
		$query->execute();
		$ids = array_map('intval', $query->fetchAll(\PDO::FETCH_COLUMN));
		$query->closeCursor();
		return $this->uniqueIds($ids);
	}

	/**
	 * Websites with block types, globals, collections or custom pages using these field groups (`"field":"name"` in their schema)
	 *
	 * @param string[] $names FieldsetPage field names
	 * @return int[] Website IDs
	 *
	 */
	protected function websitesUsingGroups(array $names): array {
		if(!count($names)) return [];
		$database = $this->wire()->database;
		$pageIds = [];
		foreach(['json_schema'] as $fieldName) {
			$field = $this->wire()->fields->get($fieldName);
			if(!$field) continue;
			$table = $field->getTable();
			foreach($names as $name) {
				$query = $database->prepare("SELECT pages_id FROM `$table` WHERE data LIKE :like");
				$query->bindValue(':like', '%"field":' . json_encode($name, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . '%');
				$query->execute();
				foreach($query->fetchAll(\PDO::FETCH_COLUMN) as $id) $pageIds[] = (int) $id;
				$query->closeCursor();
			}
		}
		return $this->websitesOfPageIds($pageIds);
	}

	/**
	 * Websites of pages (block types, globals, collections: a few pages)
	 *
	 * @param int[] $pageIds
	 * @return int[] Website IDs
	 *
	 */
	protected function websitesOfPageIds(array $pageIds): array {
		$pageIds = $this->uniqueIds($pageIds);
		if(!count($pageIds)) return [];
		$ids = [];
		foreach($this->wire()->pages->getById($pageIds) as $page) {
			$website = $this->websiteOf($page);
			if($website) $ids[] = $website->id;
		}
		return $this->uniqueIds($ids);
	}

	/**
	 * @param array $ids
	 * @return int[] Unique positive integers
	 *
	 */
	protected function uniqueIds(array $ids): array {
		return array_values(array_unique(array_filter(array_map('intval', $ids))));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Access of website users                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * May the website user edit the page?
	 *
	 * website-editor: pages, menu items and collection items of their websites.
	 * website-admin: also the website (settings), menus and collections (title and status).
	 * Nobody but superusers edits the containers, nobody but developers block types.
	 *
	 * @param Page $page
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function canEdit(Page $page, ?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		if($page instanceof RepeaterPage) {
			$page = $page->getForPageRoot();
			if(!$page || !$page->id) return false;
		}
		$website = $this->websiteOf($page);
		if(!$this->hasWebsite($website, $user)) return false;
		if($page->isLocked() || $page->isTrash()) return false;
		$name = $page->template->name;
		// A website module's container: website admins change its settings, if it has any
		if(in_array($name, $this->containerTemplates(), true)) {
			$module = $this->moduleOfContainer($page);
			return $module !== null && count($module['settings']) > 0 && $this->isWebsiteAdmin($user);
		}
		if(in_array($name, self::developerOnlyTemplates, true)) return false;
		if($name === 'website' || in_array($name, $this->adminOnlyTemplates(), true)) return $this->isWebsiteAdmin($user);
		return true;
	}

	/**
	 * May the website user edit this field of the website page?
	 *
	 * @param Page $page
	 * @param Field|string $field
	 * @return bool False for the superuser-only fields of a website (languages, templates) and
	 *   the developer-only ones of other templates (developerTemplateFields: a global's schema)
	 *
	 */
	public function canEditField(Page $page, Field|string $field): bool {
		$name = $field instanceof Field ? $field->name : $field;
		if(in_array($name, self::developerTemplateFields[$page->template->name] ?? [], true)) return false;
		if($this->moduleOfContainer($page)) return in_array($name, self::moduleSettingsFields, true);
		if(!$page instanceof WebsitePage) return true;
		return !in_array($name, WebsitePage::superuserFields, true);
	}

	/**
	 * May the website user add a child to the parent?
	 *
	 * @param Page $parent
	 * @param Page|Template|string|null $child A new or existing page (move), a template, or null for "any"
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function canAdd(Page $parent, Page|Template|string|null $child = null, ?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		$website = $this->websiteOf($parent);
		if(!$this->hasWebsite($website, $user)) return false;
		if($parent->isTrash() || $parent->template->noChildren) return false;

		$template = null;
		if($child instanceof Page) {
			// Moving an existing page: never to another website
			if($child->id && !self::same($this->websiteOf($child), $website)) return false;
			$template = $child->template;
		} else if($child instanceof Template) {
			$template = $child;
		} else if(is_string($child) && $child !== '') {
			$template = $this->wire()->templates->get($child);
			if(!$template) return false;
		}

		$allowed = array_values(array_diff($this->allowedChildTemplates($parent) ?? [], self::developerOnlyTemplates, self::developerStructureTemplates));
		// Custom pages: moved, or copied (copyCustomPage()), never new ones
		if(!$child instanceof Page || !$child->id) $allowed = array_values(array_diff($allowed, [self::customPageTemplate]));
		if(!$this->isWebsiteAdmin($user)) {
			$allowed = array_values(array_diff($allowed, $this->adminOnlyTemplates(), $this->adminStructureTemplates(), $this->containerTemplates()));
		}
		// The pages a module creates in its container are structure, for website admins too
		$allowed = array_values(array_diff($allowed, array_diff($this->containerTemplates(), array_values(WebsitePage::containerTemplates()))));
		return $template ? in_array($template->name, $allowed, true) : count($allowed) > 0;
	}

	/**
	 * May the user add this under the parent, as far as it is for developers only? For everyone:
	 * superusers and network administrators have no other limits (canAdd() is for website users)
	 *
	 * @param Page $parent
	 * @param Page|Template|string|null $child As canAdd()
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function developerMayAdd(Page $parent, Page|Template|string|null $child = null, ?User $user = null): bool {
		if($this->isDeveloper($user)) return true;
		$allowed = $this->allowedChildTemplates($parent);
		if($allowed === null) return true; // not in a website
		$locked = array_merge(self::developerOnlyTemplates, self::developerStructureTemplates);
		if($child instanceof Page && $child->id) {
			$name = $child->template->name; // a move
		} else {
			$locked[] = self::customPageTemplate;
			$name = is_string($child) ? $child : ($child instanceof Page ? $child->template->name : ($child ? $child->name : ''));
		}
		if($name !== '') return !in_array($name, $locked, true);
		return !count($allowed) || count(array_diff($allowed, $locked)) > 0;
	}

	/**
	 * May the user change this field, as far as it is for developers only (developerTemplateFields)?
	 * For everyone, as developerMayAdd()
	 *
	 * @param Page $page
	 * @param Field|string $field
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function developerMayEditField(Page $page, Field|string $field, ?User $user = null): bool {
		$name = $field instanceof Field ? $field->name : $field;
		return !in_array($name, self::developerTemplateFields[$page->template->name] ?? [], true) || $this->isDeveloper($user);
	}

	/**
	 * May the user delete the page, as far as it is for developers only? For everyone, as
	 * developerMayAdd()
	 *
	 * @param Page $page
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function developerMayDelete(Page $page, ?User $user = null): bool {
		if(!in_array($page->template->name, array_merge(self::developerOnlyTemplates, self::developerStructureTemplates), true)) return true;
		return $this->isDeveloper($user);
	}

	/**
	 * May the website user delete (or trash) the page?
	 *
	 * @param Page $page
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function canDelete(Page $page, ?User $user = null): bool {
		if($page instanceof WebsitePage || in_array($page->template->name, $this->containerTemplates(), true)) return false;
		if(!$this->mayChangeStructure($page, $user)) return false;
		return $this->canEdit($page, $user) && ($user ?: $this->wire()->user)->hasPermission('page-delete');
	}

	/**
	 * May the website user sort the page among its siblings?
	 *
	 * @param Page $page
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function canSort(Page $page, ?User $user = null): bool {
		if($page instanceof WebsitePage || in_array($page->template->name, $this->containerTemplates(), true)) return false;
		if(!$this->mayChangeStructure($page, $user)) return false;
		return $this->canEdit($page, $user) && ($user ?: $this->wire()->user)->hasPermission('page-sort');
	}

	/**
	 * May the user add, delete, sort or rename the page and change its structure (a data
	 * table's columns)? False for website editors on adminStructureTemplates and for everyone
	 * but developers on developerStructureTemplates.
	 *
	 * @param Page $page
	 * @param User|null $user Default: current user
	 * @return bool
	 *
	 */
	public function mayChangeStructure(Page $page, ?User $user = null): bool {
		$user = $user ?: $this->wire()->user;
		if(in_array($page->template->name, self::developerStructureTemplates, true)) return $this->isDeveloper($user);
		if(!in_array($page->template->name, $this->adminStructureTemplates(), true)) return true;
		return !$this->isWebsiteUser($user) || $this->isWebsiteAdmin($user);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Rules (for everyone)                                                               */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Check a page about to be saved against the structure rules
	 *
	 * Called from Pages::saveReady for every page, by every user (also superusers, the
	 * API and MCP): keeps the structure valid whoever writes.
	 *
	 * @param Page $page
	 * @throws WebsiteRuleException
	 *
	 */
	public function checkSave(Page $page): void {
		if($page instanceof RepeaterPage) {
			$this->checkReferences($page);
			return;
		}

		if($page->id === 1 || $page instanceof WebsitePage) $this->checkColors($page);
		$website = $this->websiteOf($page);
		if($page instanceof WebsitePage) {
			$this->checkWebsite($page);
		} else if(!$website) {
			return;
		}

		// Template allowed under the parent: on new pages, moves and template changes
		$isNew = !$page->id;
		if(!$page instanceof WebsitePage && ($isNew || $page->isChanged('parent') || $page->isChanged('template') || $page->isChanged('templates_id'))) {
			if($page->isChanged('parent') && !$isNew) {
				$previous = $page->parentPrevious;
				if($previous && $previous->id && !$previous->isTrash() && !self::same($this->websiteOf($previous), $website) && !$this->wire()->user->isSuperuser()) {
					throw new WebsiteRuleException('Pages can not move to another website');
				}
			}
			$allowed = $this->allowedChildTemplates($page->parent);
			if($allowed !== null && !in_array($page->template->name, $allowed, true)) {
				$where = $allowed ? 'allowed: ' . implode(', ', $allowed) : 'no pages can be added here';
				throw new WebsiteRuleException("Template \"{$page->template->name}\" is not allowed here ($where)", ['template' => $where]);
			}
		}

		$this->checkDeveloperOnly($page);
		if($module = $this->moduleOfContainer($page)) $this->checkModuleContainer($page, $module, $website);
		if($page instanceof CollectionPage) $this->checkCollection($page);
		if($page->template->name === self::collectionItemTemplate) $this->checkCollectionItem($page, $website);
		if($page->template->name === 'block') $this->checkBlockType($page);
		if(PageBlocks::isBlocksPage($page)) $this->checkBlocksPage($page, $website);
		if($page->template->name === 'global') $this->checkGlobal($page, $website);
		if($page->template->name === self::customPageTemplate) $this->checkSchemaValues($page, $website);
		if($page instanceof DataTablePage) $this->checkDataTable($page, $website);
		$this->checkReferences($page);
	}

	/**
	 * What only developers build: block types, globals, collections (new ones, names, fields) and
	 * the schemas of custom pages, which others only copy (copyCustomPage(), or the admin's copy).
	 *
	 * For every signed-in user but developers, network administrators and superusers without the
	 * role too. Not for code that runs without a user (guest), nor superuser scripts on the
	 * command line (migrations, seeds).
	 *
	 * @param Page $page
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkDeveloperOnly(Page $page): void {
		$user = $this->wire()->user;
		if($user->isGuest() || $this->isDeveloper($user)) return;
		if(PHP_SAPI === 'cli' && $user->isSuperuser()) return;
		$name = $page->template->name;
		$added = !$page->id || $page->isChanged('template') || $page->isChanged('templates_id');

		if($name === self::customPageTemplate && $added) {
			$source = $page->get('_cloning');
			$isCopy = $source instanceof Page && $source->template->name === $name
				&& self::same($this->websiteOf($source), $this->websiteOf($page))
				&& (string) $source->getUnformatted('json_schema') === (string) $page->getUnformatted('json_schema');
			if(!$isCopy) throw new WebsiteRuleException('Only developers can create a custom page from scratch: copy an existing one', ['template' => 'Copy an existing custom page']);
			return;
		}

		$label = self::developerLabels[$name] ?? 'pages';
		$only = in_array($name, self::developerOnlyTemplates, true);
		if($only || in_array($name, self::developerStructureTemplates, true)) {
			if($added) throw new WebsiteRuleException("Only developers can create $label", ['template' => 'Developers only']);
			if($page->isChanged('name')) throw new WebsiteRuleException("Only developers can rename $label", ['name' => 'Developers only']);
			$changes = $page->getChanges();
			if($only && count($changes)) throw new WebsiteRuleException("Only developers can change $label", [reset($changes) => 'Developers only']);
		}
		foreach(self::developerTemplateFields[$name] ?? [] as $fieldName) {
			if($page->isChanged($fieldName)) throw new WebsiteRuleException("Only developers can change the fields of $label", [$fieldName => 'Developers only']);
		}
	}

	/**
	 * Copy a custom page in its website: its fields, values, files and SEO, unpublished. The way
	 * for users who aren't developers to add one; its child pages aren't copied.
	 *
	 * @param Page $source The custom page
	 * @param string $title Title in the default language (other languages: the default's)
	 * @param string $name Name (made unique under the parent)
	 * @param Page|null $parent Default: the top of the website's page tree
	 * @return Page The copy
	 * @throws WebsiteRuleException With errors keyed by input
	 * @throws WirePermissionException When the user may not add pages there
	 *
	 */
	public function copyCustomPage(Page $source, string $title, string $name, ?Page $parent = null): Page {
		$website = $this->websiteOf($source);
		if(!$website || $source->template->name !== self::customPageTemplate || $source->isTrash()) {
			throw new WebsiteRuleException('Choose a custom page to copy', ['from' => 'Choose a custom page']);
		}
		$parent = $parent ?: $website->container('pages');
		if(!$parent->id || !self::same($this->websiteOf($parent), $website)) {
			throw new WebsiteRuleException('Choose a parent in the same website', ['parent' => 'Not a page of this website']);
		}
		if(!in_array(self::customPageTemplate, $this->allowedChildTemplates($parent) ?? [], true)) {
			throw new WebsiteRuleException('Custom pages are not offered here', ['parent' => 'Custom pages are not offered here']);
		}
		// The source itself stands for "may add a custom page here" (canAdd(): an existing page)
		if(!$source->editable() || !$parent->addable($source)) throw new WirePermissionException('Not allowed to add pages here');

		$pages = $this->wire()->pages;
		$source = $pages->getFresh($source->id);
		$source->of(false);
		$name = $pages->names()->uniquePageName(['name' => $this->wire()->sanitizer->pageName($name, true), 'parent' => $parent]);
		$set = ['name' => $name, 'status' => $source->status | Page::statusUnpublished];
		$languages = $this->wire()->languages;
		// Names in other languages are the source's: blank, so the default's is used
		if($languages && $this->wire()->modules->isInstalled('LanguageSupportPageNames')) {
			foreach($languages as $language) if(!$language->isDefault()) $set["name$language->id"] = '';
		}
		$copy = $pages->clone($source, $parent, false, ['set' => $set]);
		if(!$copy->id) throw new WebsiteRuleException('The page could not be copied', ['from' => 'Could not be copied']);

		// Active in the source's languages: a new page is saved as active in every one. In SQL:
		// LanguageSupportPageNames only stores them from its ready() on, after an API request
		if($languages && $this->wire()->modules->isInstalled('LanguageSupportPageNames')) {
			foreach($languages as $language) {
				if($language->isDefault()) continue;
				$query = $this->wire()->database->prepare("UPDATE pages SET status" . (int) $language->id . "=:status WHERE id=:id");
				$query->bindValue(':status', (int) $source->get("status$language->id"), \PDO::PARAM_INT);
				$query->bindValue(':id', $copy->id, \PDO::PARAM_INT);
				$query->execute();
			}
		}

		$copy = $pages->getFresh($copy->id);
		$copy->of(false);
		$value = $copy->getUnformatted('title');
		if($languages && $value instanceof LanguagesPageFieldValue) {
			foreach($languages as $language) $value->setLanguageValue($language, $language->isDefault() ? $title : '');
			$copy->trackChange('title');
		} else {
			$copy->set('title', $title);
		}
		$pages->save($copy);
		return $pages->getFresh($copy->id);
	}

	/**
	 * Colors of the network settings (home page) and of a website are empty or #rrggbb
	 *
	 * The admin's inputs check it too (the fields' pattern), the API doesn't.
	 *
	 * @param Page $page Home page or website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkColors(Page $page): void {
		$errors = [];
		foreach(['accent_color', 'cms_sidebar_color'] as $name) {
			if(!$page->template->hasField($name) || !$page->isChanged($name)) continue;
			$color = trim((string) $page->getUnformatted($name));
			if($color !== '' && !preg_match('/^#[0-9a-fA-F]{6}$/', $color)) $errors[$name] = 'Enter a color as #rrggbb, e.g. #0f766e';
		}
		if(count($errors)) throw new WebsiteRuleException('Not a valid color', $errors);
	}

	/**
	 * Block type: its json_schema is a valid schema (BlockSchema), stored normalized. A type that
	 * blocks use can't be renamed (blocks name their type).
	 *
	 * @param Page $blockType
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkBlockType(Page $blockType): void {
		// Blocks name their type: a type pages use keeps its name
		if($blockType->id && $blockType->isChanged('name') && $blockType->namePrevious) {
			$website = $this->websiteOf($blockType);
			$used = $website ? ($this->countBlocks($website->id, [$blockType->namePrevious])[$blockType->namePrevious] ?? 0) : 0;
			if($used) throw new WebsiteRuleException("$used block" . ($used === 1 ? '' : 's') . ' on pages use this block type: its name can\'t change', ['name' => 'In use: can\'t change']);
		}
		if($blockType->id && !$blockType->isChanged('json_schema')) return;
		$schema = BlockSchema::parseSchema((string) $blockType->getUnformatted('json_schema'));
		$blockType->set('json_schema', json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		// Fields changed between text kinds: their blocks' values are converted once it is saved
		if($blockType->id) {
			$changes = BlockSchema::textKindChanges($this->storedSchema($blockType), $schema);
			if($changes) $this->textKindChanges[$blockType->id] = $changes;
			else unset($this->textKindChanges[$blockType->id]);
		}
	}

	/**
	 * After a page is saved (Pages::saved, site/modules/Multisite/hooks/websites/convert-text-kinds.php): when it
	 * is a block type or a collection whose fields changed between text kinds (text, textarea,
	 * richtext), convert those fields' values in every block of that type on the website's blocks
	 * pages, or in every item of the collection (also unpublished ones), so their content stays
	 *
	 * @param Page $page
	 *
	 */
	public function afterSave(Page $page): void {
		$changes = $this->textKindChanges[$page->id] ?? null;
		if(!$changes) return;
		unset($this->textKindChanges[$page->id]);
		$website = $this->websiteOf($page);
		$field = $this->wire()->fields->get('json_data');
		if(!$website || !$field) return;
		$schema = $this->wire(new BlockSchema());
		$update = $this->wire()->database->prepare("UPDATE `{$field->getTable()}` SET data=:data WHERE pages_id=:id");
		$changed = 0;
		if($page instanceof CollectionPage) {
			foreach($this->itemData($page) as $id => $values) {
				$converted = $schema->convertValues($values, $changes);
				if($converted === $values) continue;
				$update->bindValue(':data', json_encode($converted, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
				$update->bindValue(':id', $id, \PDO::PARAM_INT);
				$update->execute();
				$changed++;
			}
			if($changed) $this->wire()->pages->uncacheAll();
			return;
		}
		foreach($this->blocksPageData($website->id) as $id => $json) {
			$blocks = PageBlocks::decode($json);
			$touched = false;
			foreach($blocks as $i => $block) {
				if(($block['type'] ?? '') !== $page->name || !is_array($block['data'] ?? null) || array_is_list($block['data'])) continue;
				$converted = $schema->convertValues($block['data'], $changes);
				if($converted === $block['data']) continue;
				$blocks[$i]['data'] = $converted;
				$touched = true;
			}
			if(!$touched) continue;
			$update->bindValue(':data', PageBlocks::encode($blocks));
			$update->bindValue(':id', $id, \PDO::PARAM_INT);
			$update->execute();
			$changed++;
		}
		if($changed) $this->wire()->pages->uncacheAll();
	}

	/**
	 * The stored values of a collection's items (also unpublished ones), without loading the
	 * pages; items without values are left out
	 *
	 * @param CollectionPage $collection
	 * @return array<int, array> Item ID => values by field name
	 *
	 */
	public function itemData(CollectionPage $collection): array {
		$field = $this->wire()->fields->get('json_data');
		if(!$field || !$collection->id) return [];
		$query = $this->wire()->database->prepare("SELECT p.id, d.data FROM pages AS p JOIN `{$field->getTable()}` AS d ON d.pages_id=p.id WHERE p.parent_id=:id");
		$query->bindValue(':id', $collection->id, \PDO::PARAM_INT);
		$query->execute();
		$out = [];
		foreach($query->fetchAll(\PDO::FETCH_KEY_PAIR) as $id => $json) {
			$values = json_decode((string) $json, true);
			if(is_array($values) && count($values) && !array_is_list($values)) $out[(int) $id] = $values;
		}
		return $out;
	}

	/**
	 * A block type's, global's, collection's or custom page's schema (json_schema) as it is stored (before the changes being
	 * saved); empty when invalid
	 *
	 * @param Page $page
	 * @return array { fields }
	 *
	 */
	protected function storedSchema(Page $page): array {
		$field = $this->wire()->fields->get('json_schema');
		if(!$field || !$page->id) return ['fields' => []];
		$query = $this->wire()->database->prepare("SELECT data FROM `{$field->getTable()}` WHERE pages_id=:id");
		$query->bindValue(':id', $page->id, \PDO::PARAM_INT);
		$query->execute();
		$json = (string) $query->fetchColumn();
		$query->closeCursor();
		try {
			return $json === '' ? ['fields' => []] : BlockSchema::parseSchema($json);
		} catch(WebsiteRuleException $e) {
			return ['fields' => []];
		}
	}

	/**
	 * Global: its schema and values are checked as a custom page's (checkSchemaValues()).
	 * Its schema and name are for developers (checkDeveloperOnly()).
	 *
	 * @param Page $global
	 * @param WebsitePage|null $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkGlobal(Page $global, ?WebsitePage $website): void {
		// Active in every language, as data tables (its values hold the translations)
		$languages = $this->wire()->languages;
		if(!$global->id && $languages && $this->wire()->modules->isInstalled('LanguageSupportPageNames')) {
			foreach($languages as $language) if(!$language->isDefault()) $global->set("status$language->id", 1);
		}
		$this->checkSchemaValues($global, $website);
	}

	/**
	 * A website module's container: website users change only its settings' values (and their
	 * files); the values are checked against its settings schema, as a global's
	 *
	 * @param Page $container
	 * @param array $module Its module's section (modules())
	 * @param WebsitePage|null $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkModuleContainer(Page $container, array $module, ?WebsitePage $website): void {
		if($container->id && $this->isWebsiteUser($this->wire()->user)) {
			$locked = array_merge(['name', 'parent', 'parent_id', 'status', 'template', 'templates_id', 'sort'], array_diff($container->template->fieldgroup->explode('name'), self::moduleSettingsFields));
			$changed = array_values(array_intersect($container->getChanges(), $locked));
			if(count($changed)) throw new WebsiteRuleException('Only the settings of a module can be changed here', [reset($changed) => 'Not editable']);
		}
		if(count($module['settings']) && $container->template->hasField('json_schema')) $this->checkSchemaValues($container, $website);
	}

	/**
	 * A page with its own schema (global, custom page): the schema (json_schema) is valid,
	 * stored normalized; the values (json_data) are checked and normalized against it, as a
	 * block's (BlockSchema::normalizeValues()). Values no longer referenced free their files.
	 *
	 * A changed schema leaves the stored values as they are (the API filters them through the
	 * schema, as blocks' values), so a field made required doesn't stop the schema's save.
	 *
	 * @param Page $page
	 * @param WebsitePage|null $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkSchemaValues(Page $page, ?WebsitePage $website): void {
		$schemaChanged = !$page->id || $page->isChanged('json_schema');
		try {
			$schema = BlockSchema::parseSchema((string) $page->getUnformatted('json_schema'));
		} catch(WebsiteRuleException $e) {
			if(!$schemaChanged) return; // a stored invalid schema: values can't be checked until it is fixed
			$errors = [];
			foreach($e->errors as $key => $message) $errors[$key === 'json_schema' ? $key : "json_schema.$key"] = $message;
			throw new WebsiteRuleException($e->getMessage(), $errors);
		}
		if($schemaChanged) $page->set('json_schema', json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		// Fields changed between text kinds: their values are converted, so the content stays
		// (not when the values change in the same save: they are already in the new kinds)
		if($page->id && $schemaChanged && !$page->isChanged('json_data')) {
			$changes = BlockSchema::textKindChanges($this->storedSchema($page), $schema);
			$stored = json_decode((string) $page->getUnformatted('json_data'), true);
			if($changes && is_array($stored) && !array_is_list($stored)) {
				$page->set('json_data', json_encode($this->wire(new BlockSchema())->convertValues($stored, $changes), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
			}
		}
		$this->checkValues($page, $schema, $website);
	}

	/**
	 * A page's values (json_data) are checked and normalized against a schema, its own or its
	 * collection's, when they changed; files they no longer reference are deleted
	 *
	 * @param Page $page
	 * @param array $schema { fields }
	 * @param WebsitePage|null $website
	 * @param bool $allowEmpty Without any content nothing is required
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkValues(Page $page, array $schema, ?WebsitePage $website, bool $allowEmpty = true): void {
		if($page->id && !$page->isChanged('json_data') && $allowEmpty) return;
		$json = trim((string) $page->getUnformatted('json_data'));
		$data = $json === '' ? [] : json_decode($json, true);
		if(!$website) return;
		$values = $this->wire(new BlockSchema())->normalizeValues($schema, $data, $page, $website, $allowEmpty);
		$json = $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '';
		$page->set('json_data', $json);
		if($page->id) $this->deleteUnusedFiles($page, $json); // a new page has no files yet
	}

	/**
	 * Data table: its columns (json_schema) and rows (json_data) are valid (DataTablePage::parse()),
	 * stored normalized. Website editors change rows and column labels only: not the columns'
	 * names, types, order or translatability, nor the table's name.
	 *
	 * @param DataTablePage $table
	 * @param WebsitePage|null $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkDataTable(DataTablePage $table, ?WebsitePage $website): void {
		$structure = $this->mayChangeStructure($table);
		if($table->id && !$structure && $table->isChanged('name')) {
			throw new WebsiteRuleException('Only website admins can rename a data table', ['name' => 'Only website admins can change this']);
		}
		// A new table is active in every language (LanguageSupportPageNames): its cells hold the
		// translations. Tables added in the admin or JsonApi get the container's languages
		// (every language, WebsitePage::activateInAllLanguages()); this covers the PHP API
		$languages = $this->wire()->languages;
		if(!$table->id && $languages && $this->wire()->modules->isInstalled('LanguageSupportPageNames')) {
			foreach($languages as $language) if(!$language->isDefault()) $table->set("status$language->id", 1);
		}
		if($table->id && !$table->isChanged('json_data') && !$table->isChanged('json_schema')) return;
		$languages = $website ? $website->languageNames() : [];
		$data = DataTablePage::parse((string) $table->getUnformatted('json_schema'), (string) $table->getUnformatted('json_data'), $languages);
		if($table->id && !$structure) {
			$stored = $this->wire()->pages->getFresh($table->id);
			$before = $stored instanceof DataTablePage ? $stored->tableData()['columns'] : [];
			if(DataTablePage::structure($before) !== DataTablePage::structure($data['columns'])) {
				throw new WebsiteRuleException('Only website admins can add, remove, reorder or change columns', [
					'json_schema.columns' => 'Only website admins can change the columns',
				]);
			}
		}
		$table->set('json_schema', DataTablePage::encodeSchema($data));
		$table->set('json_data', DataTablePage::encodeData($data));
	}

	/**
	 * Website: name is not an API path or CMS app screen, templates are content templates
	 *
	 * @param WebsitePage $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkWebsite(WebsitePage $website): void {
		if(!$website->id || $website->isChanged('name')) {
			if(in_array(strtolower($website->name), $this->reservedNames(), true)) {
				throw new WebsiteRuleException("\"$website->name\" can not be a website name: it is used by the API or the CMS app", [
					'name' => 'Reserved for the API and the CMS app: ' . implode(', ', $this->reservedNames()),
				]);
			}
		}
		$invalid = array_diff(self::splitNames((string) $website->getUnformatted('templates')), array_keys($this->pageTemplateOptions()));
		if(count($invalid)) {
			throw new WebsiteRuleException('Not page templates: ' . implode(', ', $invalid), ['templates' => 'Not page templates: ' . implode(', ', $invalid)]);
		}
		$this->checkContactEmail($website);
	}

	/**
	 * Website: its contact email is a list of valid addresses in every language
	 *
	 * @param WebsitePage $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkContactEmail(WebsitePage $website): void {
		if(!$website->template->hasField('contact_email')) return;
		$value = $website->getUnformatted('contact_email');
		$values = $value instanceof LanguagesPageFieldValue ? $value->getArray() : [(string) $value];
		foreach($values as $text) {
			$invalid = array_filter(self::splitEmails((string) $text), fn(string $email) => $this->wire()->sanitizer->email($email) !== $email);
			if(count($invalid)) {
				$message = 'Not email addresses: ' . implode(', ', $invalid);
				throw new WebsiteRuleException($message, ['contact_email' => $message]);
			}
		}
	}

	/**
	 * Addresses of a comma-separated list (as in the contact_email field), blanks left out
	 *
	 * @param string $value
	 * @return string[]
	 *
	 */
	public static function splitEmails(string $value): array {
		return array_values(array_filter(array_map('trim', preg_split('/[,;\s]+/', $value) ?: []), 'strlen'));
	}

	/**
	 * Collection: its json_schema is a valid schema (CollectionPage::parseSchema()), stored
	 * normalized; its table columns are fields of the schema, title or dates. A collection that
	 * page fields choose items from can't be renamed (they name it).
	 *
	 * A changed schema leaves the items' values as they are, as a block type's (the API filters
	 * them through the schema); fields changed between text kinds are converted (afterSave()).
	 *
	 * @param CollectionPage $collection
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkCollection(CollectionPage $collection): void {
		if($collection->id && $collection->isChanged('name') && $collection->namePrevious && $this->isCollectionReferenced($collection, $collection->namePrevious)) {
			throw new WebsiteRuleException('Fields choose items from this collection: its name can\'t change', ['name' => 'In use: can\'t change']);
		}
		if($collection->id && !$collection->isChanged('json_schema') && !$collection->isChanged('columns')) return;
		try {
			$schema = CollectionPage::parseSchema((string) $collection->getUnformatted('json_schema'));
		} catch(WebsiteRuleException $e) {
			if($collection->id && !$collection->isChanged('json_schema')) return; // a stored invalid schema: a developer fixes it
			$errors = [];
			foreach($e->errors as $key => $message) $errors[$key === 'json_schema' ? $key : "json_schema.$key"] = $message;
			throw new WebsiteRuleException($e->getMessage(), $errors);
		}
		$collection->set('json_schema', json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		$names = array_column(array_filter($schema['fields'], fn($def) => $def['kind'] !== 'tab'), 'name');
		$columns = array_intersect($collection->columnNames(), array_merge(CollectionPage::reservedFields, $names));
		$collection->set('columns', implode(' ', array_unique($columns)));
		if($collection->id) {
			$changes = BlockSchema::textKindChanges($this->storedSchema($collection), $schema);
			if($changes) $this->textKindChanges[$collection->id] = $changes;
			else unset($this->textKindChanges[$collection->id]);
		}
	}

	/**
	 * Does a page field in a schema of the website (block types, globals, collections, custom
	 * pages) choose items from this collection (its `collections`)?
	 */
	protected function isCollectionReferenced(CollectionPage $collection, string $name): bool {
		$website = $this->websiteOf($collection);
		$field = $this->wire()->fields->get('json_schema');
		if(!$website || !$field) return false;
		$uses = function(array $defs) use (&$uses, $name): bool {
			foreach($defs as $def) {
				if(in_array($name, $def['collections'] ?? [], true) || $uses($def['fields'] ?? [])) return true;
			}
			return false;
		};
		$query = $this->wire()->database->prepare("SELECT pages_id FROM `{$field->getTable()}` WHERE data LIKE :like");
		$query->bindValue(':like', '%"collections":[%');
		$query->execute();
		$ids = array_map('intval', $query->fetchAll(\PDO::FETCH_COLUMN));
		foreach(count($ids) ? $this->wire()->pages->getById($ids) : [] as $page) {
			if($page->isTrash() || !self::same($this->websiteOf($page), $website)) continue;
			if($uses(BlockSchema::schemaOf($page)['fields'] ?? [])) return true;
		}
		return false;
	}

	/**
	 * Item of a collection: its values (json_data) are checked against the collection's schema.
	 * It moves to another collection only when that one has the same fields.
	 *
	 * Required fields need a value once the item is published; an unpublished one can be empty (the
	 * admin adds a page by its title). WebsiteImport adds items first and their values after them
	 * ($itemValuesFollow).
	 *
	 * @param Page $item
	 * @param WebsitePage|null $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkCollectionItem(Page $item, ?WebsitePage $website): void {
		$collection = $item->parent;
		if(!$collection instanceof CollectionPage) return;
		$schema = $collection->schema();
		$previous = $item->id && $item->isChanged('parent') ? $item->parentPrevious : null;
		if($previous instanceof CollectionPage && $previous->id !== $collection->id && $previous->schema()['fields'] !== $schema['fields']) {
			throw new WebsiteRuleException('Items can only move to a collection with the same fields', ['parent' => 'This collection has other fields']);
		}
		$published = !$item->isUnpublished() && (!$item->id || $item->isChanged('json_data') || ($item->statusPrevious & Page::statusUnpublished));
		$this->checkValues($item, $schema, $website, !$published || $this->itemValuesFollow);
	}

	/**
	 * Page references point to pages of the same website (or outside websites, like languages)
	 *
	 * @param Page $page
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkReferences(Page $page): void {
		$website = $this->websiteOf($page);
		if(!$website) return;
		foreach($page->template->fieldgroup as $field) {
			/** @var Field $field */
			if(!$field->type instanceof FieldtypePage) continue;
			if(!$page->isChanged($field->name) && $page->id) continue;
			$value = $page->getUnformatted($field->name);
			$refs = $value instanceof PageArray ? $value : ($value instanceof Page && $value->id ? [$value] : []);
			foreach($refs as $ref) {
				$refWebsite = $this->websiteOf($ref);
				if($refWebsite && !self::same($refWebsite, $website)) {
					throw new WebsiteRuleException("\"{$field->getLabel()}\" can only reference pages of this website", [
						$field->name => 'Only pages of this website',
					]);
				}
			}
		}
	}

	/**
	 * Blocks page: its blocks (json_data, PageBlocks) are checked and stored normalized. Each
	 * block's type must be a block type of the website, its languages the website's, its values
	 * are checked against the type's schema (BlockSchema::normalizeValues()); ids are kept when
	 * unique, new blocks get the next free one. Files of the page no block references are
	 * deleted. Errors are keyed by place: "json_data.blocks.2.data.headline".
	 *
	 * @param Page $page
	 * @param WebsitePage|null $website
	 * @throws WebsiteRuleException
	 *
	 */
	protected function checkBlocksPage(Page $page, ?WebsitePage $website): void {
		if($page->id && !$page->isChanged('json_data')) return;
		$json = trim((string) $page->getUnformatted('json_data'));
		$data = $json === '' ? ['blocks' => []] : json_decode($json, true);
		if(!is_array($data) || !is_array($data['blocks'] ?? null) || !array_is_list($data['blocks'])) {
			throw new WebsiteRuleException('Blocks must be a JSON object { "blocks": [ … ] }', ['json_data' => 'Must be { "blocks": [ … ] }']);
		}
		if(!$website) return;
		$types = PageBlocks::types($website);
		$languages = $website->languageNames() ?: ['default'];
		$schema = $this->wire(new BlockSchema());
		$errors = [];
		$out = [];
		$seen = [];
		foreach($data['blocks'] as $i => $block) {
			$p = "json_data.blocks.$i";
			if(!is_array($block) || ($block !== [] && array_is_list($block))) {
				$errors[$p] = 'Must be an object { type, data }';
				continue;
			}
			$typeName = is_string($block['type'] ?? null) ? $block['type'] : '';
			$type = $types[$typeName] ?? null;
			$typeSchema = $type ? BlockSchema::schemaOf($type) : null;
			if(!$type) {
				$errors["$p.type"] = $typeName === '' ? 'Required: a block type name' : "No block type \"$typeName\" in this website";
				continue;
			}
			if($typeSchema === null) {
				$errors["$p.type"] = "Block type \"$typeName\" has no valid schema";
				continue;
			}
			$shownIn = $block['languages'] ?? [];
			if(!is_array($shownIn)) $shownIn = [];
			$shownIn = array_values(array_unique(array_map('strval', $shownIn)));
			$unknown = array_diff($shownIn, $languages);
			if(count($unknown)) $errors["$p.languages"] = 'Not languages of this website: ' . implode(', ', $unknown);
			// Every language selected is the same as none
			if(!array_diff($languages, $shownIn)) $shownIn = [];
			try {
				$values = $schema->normalizeValues($typeSchema, $block['data'] ?? [], $page, $website);
			} catch(WebsiteRuleException $e) {
				// "json_data.headline" (BlockSchema's keys) → "json_data.blocks.2.data.headline"
				foreach($e->errors as $key => $message) $errors["$p.data" . ($key === 'json_data' ? '' : (str_starts_with($key, 'json_data.') ? substr($key, 9) : ".$key"))] = $message;
				continue;
			}
			$id = is_int($block['id'] ?? null) || (is_string($block['id'] ?? null) && ctype_digit($block['id'])) ? (int) $block['id'] : 0;
			if($id > 0 && isset($seen[$id])) $id = 0;
			if($id > 0) $seen[$id] = true;
			$out[] = ['id' => $id, 'type' => $typeName, 'published' => ($block['published'] ?? true) !== false, 'languages' => $shownIn, 'data' => $values];
		}
		if(count($errors)) {
			throw new WebsiteRuleException('Invalid blocks: ' . implode('; ', array_map(fn($k, $v) => "$k: $v", array_keys($errors), $errors)), $errors);
		}
		$next = PageBlocks::nextId($out);
		foreach($out as $i => $block) if($block['id'] < 1) $out[$i]['id'] = $next++;
		$json = PageBlocks::encode($out);
		$page->set('json_data', $json);
		if($page->id) $this->deleteUnusedFiles($page, $json); // a new page has no files yet
	}

	/**
	 * Delete the files of a page's `images` and `files` fields (blocks page, global, custom page)
	 * that its values no longer reference: removed in the CMS app, or uploaded and then left unsaved. They go
	 * with the page's save (Pagefiles::delete()).
	 *
	 * A file is kept when the values name it (namesFile()): file fields of any language, inside
	 * groups and repeaters, or a URL in rich text. Revisions don't bring
	 * back files (BlockSchema::revisionValues() keeps the current file values).
	 *
	 * @param Page $page Blocks page, global or custom page
	 * @param string $json Its normalized json_data
	 *
	 */
	/**
	 * Does JSON name a file? Its whole basename as a value ("hero.png") or at the end of a URL
	 * path in rich text (…/hero.png" or …/hero.png?v=2), not inside another name (my-hero.png)
	 *
	 * @param string $json
	 * @param string $basename
	 * @return bool
	 *
	 */
	public static function namesFile(string $json, string $basename): bool {
		if($basename === '' || !str_contains($json, $basename)) return false;
		return (bool) preg_match('#(?<=["/])' . preg_quote($basename, '#') . '(?=["\\\\?\#\'\s)<&])#', $json);
	}

	protected function deleteUnusedFiles(Page $page, string $json): void {
		foreach(['images', 'files'] as $fieldName) {
			if(!$page->hasField($fieldName)) continue;
			$files = $page->getUnformatted($fieldName);
			if(!$files instanceof Pagefiles || !$files->count()) continue;
			foreach($files->getArray() as $file) {
				if($json !== '' && self::namesFile($json, $file->basename)) continue;
				$files->delete($file);
			}
		}
	}

	/**
	 * Move definitions stored in json_data to json_schema (the layout before 2026-12-16): a block
	 * type's schema, a data table's columns ({ columns, rows } becomes json_schema { columns } and
	 * json_data { rows }). Definitions are in json_schema, content in json_data.
	 *
	 * In SQL, so it also works on rows a template no longer has a field for: run by the migration
	 * (Multisite's migrations/afterData.php) and after a website snapshot from before is restored.
	 * Changes nothing a second time.
	 *
	 * @param int[]|null $pageIds Only these pages (null: every block type and data table)
	 * @return int Pages changed
	 *
	 */
	public function moveSchemas(?array $pageIds = null): int {
		$fields = $this->wire()->fields;
		$templates = $this->wire()->templates;
		$database = $this->wire()->database;
		$dataField = $fields->get('json_data');
		$schemaField = $fields->get('json_schema');
		$blockTemplate = $templates->get('block');
		$tableTemplate = $templates->get('data_table');
		if(!$dataField || !$schemaField) return 0;
		$templateIds = array_values(array_filter([$blockTemplate?->id, $tableTemplate?->id]));
		if(!count($templateIds) || ($pageIds !== null && !count($pageIds))) return 0;
		$dataTable = $dataField->getTable();
		$schemaTable = $schemaField->getTable();
		$sql = "SELECT p.id, p.templates_id, d.data, s.data AS `schema` FROM pages AS p " .
			"JOIN `$dataTable` AS d ON d.pages_id=p.id LEFT JOIN `$schemaTable` AS s ON s.pages_id=p.id " .
			"WHERE p.templates_id IN(" . implode(',', array_map('intval', $templateIds)) . ")";
		if($pageIds !== null) $sql .= " AND p.id IN(" . implode(',', array_map('intval', $pageIds)) . ")";
		$rows = $database->query($sql)->fetchAll(\PDO::FETCH_ASSOC);
		$setSchema = $database->prepare("INSERT INTO `$schemaTable` (pages_id, data) VALUES(:id, :data) ON DUPLICATE KEY UPDATE data=VALUES(data)");
		$setData = $database->prepare("UPDATE `$dataTable` SET data=:data WHERE pages_id=:id");
		$deleteData = $database->prepare("DELETE FROM `$dataTable` WHERE pages_id=:id");
		$flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION;
		$changed = 0;
		foreach($rows as $row) {
			$id = (int) $row['id'];
			$hasSchema = trim((string) $row['schema']) !== '';
			$schema = null;
			$data = null; // null: delete the json_data row
			if((int) $row['templates_id'] === $blockTemplate?->id) {
				// A block type has no json_data any more
				if(!$hasSchema && trim((string) $row['data']) !== '') $schema = (string) $row['data'];
			} else {
				$decoded = json_decode((string) $row['data'], true);
				if(!is_array($decoded) || !array_key_exists('columns', $decoded)) continue;
				if(!$hasSchema && is_array($decoded['columns']) && count($decoded['columns'])) {
					$schema = json_encode(['columns' => $decoded['columns']], $flags);
				}
				$tableRows = $decoded['rows'] ?? [];
				if(is_array($tableRows) && count($tableRows)) $data = json_encode(['rows' => array_map(fn($r) => $r ?: new \stdClass(), $tableRows)], $flags);
			}
			if($schema !== null) {
				$setSchema->bindValue(':id', $id, \PDO::PARAM_INT);
				$setSchema->bindValue(':data', $schema);
				$setSchema->execute();
			}
			$statement = $data === null ? $deleteData : $setData;
			if($data !== null) $statement->bindValue(':data', $data);
			$statement->bindValue(':id', $id, \PDO::PARAM_INT);
			$statement->execute();
			$changed++;
		}
		if($changed) $this->wire()->pages->uncacheAll();
		return $changed;
	}
}
