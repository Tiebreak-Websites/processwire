<?php namespace ProcessWire;

/**
 * Public website API: shapes the responses of site/api/[website]/ (see site/AGENTS.md)
 *
 * Only published, non-hidden pages of the website are returned. Text is in the request
 * language (`?lang`, limited to the website's languages; default: the website's first
 * language), with fallback to the website's default language.
 *
 * ~~~~~
 * $api = WebsiteApi::forRequest($params['website']); // 404 / 400 as ApiRouterException
 * return $api->common();
 * ~~~~~
 *
 */
class WebsiteApi extends Wire {

	protected WebsitePage $website;

	protected Language|null $language = null;

	/** @var string[] Language names to try for a translatable value, in order */
	protected array $fallback = ['default'];

	protected ?JsonApi $jsonApi = null;

	/** Core fields of the website page: not part of its settings */
	const websiteCoreFields = ['title', 'link_url', 'languages', 'templates'];

	/** Fields of a page that the API returns on their own, not in `fields` */
	const pageOwnFields = ['title', 'blocks', 'seo'];

	public function __construct(WebsitePage $website) {
		parent::__construct();
		$this->website = $website;
	}

	/**
	 * The API of the website named in the URL, with the request language applied
	 *
	 * @param string $name Website name ($params['website'])
	 * @return WebsiteApi
	 * @throws ApiRouterException 404 unknown website, 400 language the website doesn't use
	 *
	 */
	public static function forRequest(string $name): WebsiteApi {
		$wire = wire();
		$name = $wire->sanitizer->pageName($name);
		$website = $name !== '' ? $wire->pages->get("parent=1, template=website, name=$name") : null;
		if(!$website instanceof WebsitePage || !$website->id || $website->isUnpublished()) {
			throw new ApiRouterException('Website not found', 404);
		}
		$api = $wire->wire(new WebsiteApi($website));
		$api->applyLanguage();
		return $api;
	}

	public function website(): WebsitePage {
		return $this->website;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Language                                                                           */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Use the request language, limited to the website's languages
	 *
	 * Auth has applied `?lang` already (the install's default language without it). This
	 * only narrows it down for websites: a language the website doesn't use is a 400, and
	 * without `?lang` the website's own default language (its first) is used. The one
	 * place an endpoint looks at `?lang` (see the processwire-api-router skill).
	 *
	 * @throws ApiRouterException 400
	 *
	 */
	public function applyLanguage(): void {
		$languages = $this->wire()->languages;
		if(!$languages) return;
		$names = $this->website->languageNames() ?: [$languages->getDefault()->name];
		$requested = (string) $this->wire()->input->get('lang');
		$user = $this->wire()->user;
		if($requested !== '') {
			if(!in_array($user->language->name, $names, true)) {
				throw new ApiRouterException("Language '$requested' is not used by this website (languages: " . implode(', ', $names) . ')', 400);
			}
			$language = $user->language;
		} else {
			$language = $languages->get($names[0]);
			$user->setQuietly('language', $language);
		}
		$this->language = $language;
		$this->fallback = array_values(array_unique([$language->name, $names[0]]));
	}

	/**
	 * A stored multi-language value { language: text } in the current language, with fallback
	 *
	 * @param array $values
	 * @return string
	 *
	 */
	public function translate(array $values): string {
		foreach($this->fallback as $name) {
			if(isset($values[$name]) && $values[$name] !== '') return (string) $values[$name];
		}
		return '';
	}

	/**
	 * The website's languages: [ { name, title, default } ], its default first
	 *
	 * @return array
	 *
	 */
	public function languages(): array {
		$out = [];
		$names = $this->website->languageNames();
		foreach($this->website->getUnformatted('languages') as $language) {
			/** @var Language $language */
			$out[] = ['name' => $language->name, 'title' => $this->titleOf($language), 'default' => $language->name === ($names[0] ?? '')];
		}
		return $out;
	}

	/**
	 * Title of a page in the current language (with the website's fallback)
	 */
	protected function titleOf(Page $page): string {
		return $this->textOf($page, 'title');
	}

	/**
	 * A text field of a page in the current language (with the website's fallback)
	 */
	protected function textOf(Page $page, string $field): string {
		$title = $page->getUnformatted($field);
		if($title instanceof LanguagesPageFieldValue) {
			$values = [];
			foreach($this->fallback as $name) {
				$language = $this->wire()->languages->get($name);
				if($language && $language->id) $values[$name] = (string) $title->getLanguageValue($language);
			}
			return $this->translate($values) ?: (string) $title->getDefaultValue();
		}
		return (string) $title;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Visibility                                                                         */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * May the public see this page? It and its parents up to the website are published and
	 * not hidden (as in the routes: a hidden or unpublished page hides its subtree), not in
	 * the trash, in this website
	 */
	public function isPublic(Page $page): bool {
		if(!$page->id || $page->isTrash()) return false;
		if(!Websites::same(Websites::instance()->websiteOf($page), $this->website)) return false;
		for($p = $page; $p->id && $p->id !== $this->website->id; $p = $p->parent) {
			if($p->isUnpublished() || $p->isHidden()) return false;
		}
		return true;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Website                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website: name, title, url, languages and settings (fields added in the admin)
	 *
	 * @return array
	 *
	 */
	public function info(): array {
		$settings = [];
		foreach($this->website->template->fieldgroup as $field) {
			if(!in_array($field->name, self::websiteCoreFields, true)) $settings[] = $field->name;
		}
		return [
			'name' => $this->website->name,
			'title' => $this->titleOf($this->website),
			'url' => (string) $this->website->getUnformatted('link_url'),
			'language' => $this->language ? $this->language->name : 'default',
			'languages' => $this->languages(),
			'settings' => count($settings) ? $this->jsonApi()->formatValues($this->website, $settings) : (object) [],
		];
	}

	/**
	 * Everything a website's front end needs on every page: website, menus, routes
	 *
	 * @return array
	 *
	 */
	public function common(): array {
		return [
			'website' => $this->info(),
			'menus' => $this->menus(),
			'routes' => $this->routes(),
		];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Pages                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Path of a page in the website, in a language: "/" for the home page, "/about/team/"
	 *
	 * Relative to the website's pages container; names in the language (fallback default).
	 *
	 * @param Page $page
	 * @param Language|null $language Default: current language
	 * @return string
	 *
	 */
	public function path(Page $page, ?Language $language = null): string {
		$container = $this->website->container('pages');
		$segments = [];
		$p = $page;
		// Page names per language (LanguageSupportPageNames): the name{languageID} property.
		// Not $page->localName(): that module adds it in ready(), after ApiRouter runs.
		$localKey = $language && !$language->isDefault() && $this->wire()->modules->isInstalled('LanguageSupportPageNames')
			? "name$language->id" : '';
		while($p->id && $p->id !== $container->id && $p->id !== 1) {
			$segments[] = $localKey !== '' ? ((string) $p->get($localKey) ?: $p->name) : $p->name;
			$p = $p->parent;
		}
		$segments = array_reverse($segments);
		if(count($segments) === 1 && $page->name === 'home' && $page->parent_id === $container->id) return '/';
		return '/' . implode('/', $segments) . (count($segments) ? '/' : '');
	}

	/**
	 * Paths of a page in every language of the website: { language: path }
	 */
	public function paths(Page $page): array {
		$out = [];
		$languages = $this->wire()->languages;
		foreach($this->website->languageNames() as $name) {
			$language = $languages ? $languages->get($name) : null;
			$out[$name] = $this->path($page, $language && $language->id ? $language : null);
		}
		return $out;
	}

	/**
	 * A page as a route: id, name, template, title, path (current language), paths, parentId
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function route(Page $page): array {
		$container = $this->website->container('pages');
		return [
			'id' => $page->id,
			'name' => $page->name,
			'template' => $page->template->name,
			'title' => $this->titleOf($page),
			'path' => $this->path($page, $this->language),
			'paths' => (object) $this->paths($page),
			'parentId' => $page->parent_id === $container->id ? null : $page->parent_id,
			'modified' => date('c', $page->modified),
		];
	}

	/**
	 * All public pages of the website, as routes, in tree order (for getStaticPaths)
	 *
	 * @return array
	 *
	 */
	public function routes(): array {
		$out = [];
		$walk = function(Page $parent) use (&$walk, &$out) {
			foreach($parent->children() as $child) { // children(): published, not hidden
				$out[] = $this->route($child);
				if($child->numChildren()) $walk($child);
			}
		};
		$container = $this->website->container('pages');
		if($container->id) $walk($container);
		return $out;
	}

	/**
	 * Find a public page by its path in the current language (or any of the website's)
	 *
	 * @param string $path e.g. "/about/team/" or "/"
	 * @return Page|null
	 *
	 */
	public function findByPath(string $path): ?Page {
		$path = '/' . trim($path, '/') . '/';
		if($path === '//') $path = '/';
		foreach($this->routes() as $route) {
			if($route['path'] === $path || in_array($path, (array) $route['paths'], true)) {
				return $this->wire()->pages->get((int) $route['id']);
			}
		}
		return null;
	}

	/**
	 * A page with its fields and blocks
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function page(Page $page): array {
		$names = [];
		foreach($page->template->fieldgroup as $field) {
			if(!in_array($field->name, self::pageOwnFields, true)) $names[] = $field->name;
		}
		return $this->route($page) + [
			'seo' => $this->seo($page),
			'fields' => count($names) ? $this->jsonApi()->formatValues($page, $names) : (object) [],
			'blocks' => $page->template->hasField('blocks') ? $this->blocks($page) : [],
		];
	}

	/**
	 * Search engine and sharing data: { title, description, image } from the page's seo field
	 * group; the title falls back to the page title
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function seo(Page $page): array {
		$seo = $page->template->hasField('seo') ? $page->getUnformatted('seo') : null;
		$image = null;
		if($seo instanceof Page && $seo->id) {
			$images = $seo->getUnformatted('image');
			$first = $images instanceof Pageimages ? $images->first() : null;
			if($first) $image = $this->file($first);
		}
		return [
			'title' => ($seo instanceof Page && $seo->id ? $this->textOf($seo, 'title') : '') ?: $this->titleOf($page),
			'description' => $seo instanceof Page && $seo->id ? $this->textOf($seo, 'summary') : '',
			'image' => $image,
		];
	}

	/**
	 * A compact reference to a page of the website (block page fields, menus), or null
	 * when the public can't see it
	 *
	 * @param Page $page
	 * @return array|null
	 *
	 */
	public function pageRef(Page $page): ?array {
		if(!$this->isPublic($page)) return null;
		$ref = ['id' => $page->id, 'name' => $page->name, 'template' => $page->template->name, 'title' => $this->titleOf($page)];
		if(Websites::instance()->sectionOf($page) === 'pages') $ref['path'] = $this->path($page, $this->language);
		if($page instanceof CollectionPage) $ref['collection'] = $page->name;
		return $ref;
	}

	/**
	 * A file or image (JsonApi's format: url, description, variations…)
	 */
	public function file(Pagefile $file): array {
		return $this->jsonApi()->formatFileValue($file);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Blocks                                                                             */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The blocks of a page: [ { id, type, data } ], published blocks with a valid block type
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function blocks(Page $page): array {
		$out = [];
		$schema = $this->wire(new BlockSchema());
		foreach($page->getUnformatted('blocks') as $item) {
			/** @var RepeaterPage $item */
			if($item->isUnpublished() || $item->isHidden()) continue;
			$type = $item->getUnformatted('block');
			if(!$type instanceof Page || !$type->id) continue;
			$blockSchema = BlockSchema::schemaOf($type);
			if($blockSchema === null) continue;
			$values = json_decode((string) $item->getUnformatted('json_data'), true);
			if(!is_array($values) || !count($values)) continue; // a placeholder without content
			$out[] = [
				'id' => $item->id,
				'type' => $type->name,
				'data' => (object) $schema->resolveValues($blockSchema, is_array($values) ? $values : [], $item, $this),
			];
		}
		return $out;
	}

	/**
	 * The website's block types: [ { name, title, schema } ]
	 *
	 * @return array
	 *
	 */
	public function blockTypes(): array {
		$out = [];
		$container = $this->website->container('blocks');
		if(!$container->id) return $out;
		foreach($container->children() as $type) {
			$schema = BlockSchema::schemaOf($type);
			if($schema === null) continue;
			$out[] = ['name' => $type->name, 'title' => $this->titleOf($type), 'schema' => BlockSchema::expand($schema)];
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Menus                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * All menus: { menu name: items }
	 *
	 * @return object
	 *
	 */
	public function menus(): object {
		$out = [];
		$container = $this->website->container('menus');
		if($container->id) foreach($container->children() as $menu) $out[$menu->name] = $this->menuItems($menu);
		return (object) $out;
	}

	/**
	 * Find a public menu by name
	 */
	public function findMenu(string $name): ?Page {
		$container = $this->website->container('menus');
		$name = $this->wire()->sanitizer->pageName($name);
		$menu = $container->id && $name !== '' ? $container->child("name=$name") : null;
		return $menu && $menu->id ? $menu : null;
	}

	/**
	 * Items of a menu, nested: [ { id, title, url, page, external, newTab, children } ]
	 *
	 * An item linking to a page the public can't see is left out, with its submenu; an item
	 * without a link is kept only as the label of a submenu.
	 *
	 * @param Page $parent Menu or menu item
	 * @return array
	 *
	 */
	public function menuItems(Page $parent): array {
		$out = [];
		foreach($parent->children() as $item) {
			$linked = $item->getUnformatted('link_page');
			$page = $linked instanceof Page && $linked->id ? $this->pageRef($linked) : null;
			$url = (string) $item->getUnformatted('link_url');
			if($linked instanceof Page && $linked->id && !$page) continue;
			$children = $this->menuItems($item);
			// No link left (its page isn't public: guests get no page from the reference) and no
			// submenu: leave it out. A label with a submenu stays.
			if(!$page && $url === '' && !count($children)) continue;
			$out[] = [
				'id' => $item->id,
				'title' => $this->titleOf($item),
				'url' => $page['path'] ?? ($url !== '' ? $url : null),
				'page' => $page,
				'external' => !$page && preg_match('#^[a-z][a-z0-9+.-]*:#i', $url) === 1,
				'newTab' => (bool) $item->getUnformatted('new_tab'),
				'children' => $children,
			];
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Collections                                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Find a public collection by name
	 */
	public function findCollection(string $name): ?CollectionPage {
		$container = $this->website->container('collections');
		$name = $this->wire()->sanitizer->pageName($name);
		$collection = $container->id && $name !== '' ? $container->child("name=$name") : null;
		return $collection instanceof CollectionPage && $collection->id ? $collection : null;
	}

	/**
	 * Items of a collection, a page of them: { collection, total, start, limit, items }
	 *
	 * @param CollectionPage $collection
	 * @param int $start
	 * @param int $limit
	 * @return array
	 *
	 */
	public function collection(CollectionPage $collection, int $start, int $limit): array {
		$template = $collection->itemTemplate();
		$items = $template
			? $collection->children("template=$template, start=$start, limit=$limit") // collection's own sort
			: $this->wire()->pages->newPageArray();
		return [
			'collection' => ['name' => $collection->name, 'title' => $this->titleOf($collection), 'itemTemplate' => $template ? $template->name : null],
			'total' => $items->getTotal(),
			'start' => $start,
			'limit' => $limit,
			'items' => array_map(fn(Page $item) => $this->item($item), $items->getArray()),
		];
	}

	/**
	 * Find a public item of a collection by name
	 */
	public function findItem(CollectionPage $collection, string $name): ?Page {
		$name = $this->wire()->sanitizer->pageName($name);
		$item = $name !== '' ? $collection->child("name=$name") : null;
		return $item && $item->id ? $item : null;
	}

	/**
	 * A collection item: { id, name, template, title, modified, fields }
	 */
	public function item(Page $item): array {
		$names = [];
		foreach($item->template->fieldgroup as $field) if($field->name !== 'title') $names[] = $field->name;
		return [
			'id' => $item->id,
			'name' => $item->name,
			'template' => $item->template->name,
			'title' => $this->titleOf($item),
			'modified' => date('c', $item->modified),
			'fields' => count($names) ? $this->jsonApi()->formatValues($item, $names) : (object) [],
		];
	}

	/* ---------------------------------------------------------------------------------- */

	protected function jsonApi(): JsonApi {
		if(!$this->jsonApi) $this->jsonApi = $this->wire()->modules->get('JsonApi');
		return $this->jsonApi;
	}
}
