<?php namespace ProcessWire;

/**
 * Public website API: shapes the responses of site/api/[website]/ (see site/AGENTS.md)
 *
 * Only published, non-hidden pages of the website are returned. Hidden pages, collection
 * items and menu items are returned too only in development (`$config->env`) to requests that
 * ask for them with `?env=dev` or an `Env: dev` header (see showsHidden()), never in
 * production. Text is in the request
 * language (`?lang`, limited to the website's languages; default: the website's first
 * language). A blank value falls back to the website's default language only when its field
 * inherits blank values (ProcessWire's "Blank behavior", `langBlankInherit`, see inherits()):
 * block text follows the `json_data` field's setting. Pages inactive in the language (core
 * LanguageSupportPageNames status) aren't public in it (see isPublic()).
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

	/** Fields of the website page never in its public `settings`: addresses scrapers must not find */
	const websitePrivateFields = ['contact_email'];

	/** Whether hidden pages are included (null: not checked yet), see showsHidden() */
	protected ?bool $showsHidden = null;

	/** Top-level endpoints listed first in the website index (links()) */
	const indexFirst = ['pages', 'documents', 'menus', 'collections', 'globals', 'blocks'];

	/** Top-level endpoints not linked from the website index: route needs ?path, common repeats the website */
	const indexSkip = ['route', 'common'];

	/** Fields of a page that the API returns on their own, not in `data`, or not at all (default_inactive) */
	const pageOwnFields = ['title', 'seo', Websites::defaultInactiveField];

	/** Fields of a blocks page that are its blocks (PageBlocks), returned as `blocks`, not in `data` */
	const blocksPageFields = ['json_data', 'images', 'files'];

	/** The website's block types by name, see blockTypesByName() */
	protected ?array $blockTypes = null;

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
		self::allowAnyOrigin();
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

	/**
	 * Let browsers on any website read the response (Access-Control-Allow-Origin: *): the public
	 * website API is read-only public content without cookies, so front ends may fetch it live
	 * in the browser (the Astro starter's LiveTable). Not when Auth's CORS settings (Allowed
	 * Origins) already allowed the request's origin. Simple GETs need no preflight; development
	 * mode in the browser is ?env=dev (the Env header would need one).
	 */
	protected static function allowAnyOrigin(): void {
		if(headers_sent()) return;
		foreach(headers_list() as $header) {
			if(stripos($header, 'Access-Control-Allow-Origin:') === 0) return;
		}
		header('Access-Control-Allow-Origin: *');
	}

	public function website(): WebsitePage {
		return $this->website;
	}

	/**
	 * Where the website's contact form goes: the addresses of its contact_email in the request
	 * language (blank: the website's default language's, as other inherited text)
	 *
	 * @return string[] Valid addresses only; none when the website has no contact email
	 *
	 */
	public function contactEmails(): array {
		if(!$this->website->template->hasField('contact_email')) return [];
		$sanitizer = $this->wire()->sanitizer;
		$emails = array_filter(Websites::splitEmails($this->textOf($this->website, 'contact_email')), fn(string $email) => $sanitizer->email($email) === $email);
		return array_values(array_unique($emails));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Cache                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/** Seconds a cached response is kept without changes (changes clear it, see clearCache()) */
	const cacheExpire = 86400;

	/**
	 * Version of the response shapes, part of every cache key: raise it when a response's
	 * shape changes, so cached responses of the old shape aren't served after a deploy
	 * (2: `data` instead of `fields`, `schema` only with ?schema=1; 3: `published`)
	 */
	const cacheVersion = 4;

	/** @var array<int, bool> Websites whose cache this request has cleared and not filled since */
	protected static array $cleared = [];

	/**
	 * A response from the cache, or built and cached
	 *
	 * Cached per website, endpoint, query string and language until the website changes
	 * (clearCache() from site/hooks/websites/clear-api-cache.php). Not cached when hidden pages
	 * are shown (development). Errors (ApiRouterException) aren't cached.
	 *
	 * ~~~~~
	 * return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => $api->common());
	 * ~~~~~
	 *
	 * @param callable $build fn(WebsiteApi $api): array, the response
	 * @return array|\stdClass The response; from the cache as decoded JSON objects
	 *
	 */
	public function cached(callable $build): array|\stdClass {
		if($this->showsHidden()) return $build($this);
		$input = $this->wire()->input;
		$query = $input->get->getArray();
		ksort($query);
		$key = md5(self::cacheVersion . '|' . $input->url() . '?' . http_build_query($query) . '|' . ($this->language ? $this->language->name : ''));
		$cache = $this->wire()->cache;
		$namespace = self::cacheNamespace($this->website->id);
		// Stored as a prefixed JSON string: WireCache would decode JSON to arrays, turning {} into []
		$json = $cache->getFor($namespace, $key);
		if(is_string($json) && str_starts_with($json, 'json:')) {
			$data = json_decode(substr($json, 5));
			if($data instanceof \stdClass || is_array($data)) return $data;
		}
		$data = $build($this);
		$flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_INVALID_UTF8_SUBSTITUTE;
		$cache->saveFor($namespace, $key, 'json:' . json_encode($data, $flags), self::cacheExpire);
		unset(self::$cleared[$this->website->id]);
		return $data;
	}

	/**
	 * Clear the cached responses of a website, or of every website
	 *
	 * @param WebsitePage|null $website Null: every website
	 *
	 */
	public static function clearCache(?WebsitePage $website = null): void {
		$cache = wire()->cache;
		if($website === null) {
			$cache->delete(self::cacheNamespace() . '*');
			self::$cleared = [];
			return;
		}
		// Saving a page saves its blocks too: clear once until the cache is filled again
		if(isset(self::$cleared[$website->id])) return;
		$cache->deleteFor(self::cacheNamespace($website->id));
		self::$cleared[$website->id] = true;
	}

	/**
	 * Clear the cached responses of these websites only (a schema or language change that
	 * affects some websites: Websites::websitesUsingField() and the like), so the others keep
	 * their cache and server-rendered front ends don't all rebuild at once
	 *
	 * @param int[] $websiteIds
	 *
	 */
	public static function clearCacheOf(array $websiteIds): void {
		foreach(array_unique(array_map('intval', $websiteIds)) as $id) {
			if($id <= 0) continue;
			unset(self::$cleared[$id]); // a schema change: clear again even if a page save just did
			wire()->cache->deleteFor(self::cacheNamespace($id));
		}
	}

	/**
	 * WireCache namespace of a website's responses ("WebsiteApi-1050"), the prefix of all
	 * without a website id
	 */
	protected static function cacheNamespace(int $websiteId = 0): string {
		return 'WebsiteApi-' . ($websiteId ?: '');
	}

	/**
	 * When a page was first published (ISO 8601): ProcessWire's `published`, its creation for
	 * pages saved before it was recorded. Content from the WordPress migration keeps its
	 * WordPress date.
	 */
	protected function publishedAt(Page $page): string {
		return date('c', $page->published ?: $page->created);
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
	 * A stored multi-language value { language: text } in the current language
	 *
	 * @param array $values
	 * @param bool $inherit Blank: use the website's default language (see inherits())
	 * @return string
	 *
	 */
	public function translate(array $values, bool $inherit = true): string {
		foreach($this->fallback as $name) {
			if(isset($values[$name]) && $values[$name] !== '') return (string) $values[$name];
			if(!$inherit) break;
		}
		return '';
	}

	/**
	 * A value per language (`{ default: …, de: … }`, e.g. a block's files per language): the
	 * request language's, else the website default language's (as ProcessWire's language
	 * alternate fields: an empty one uses the default's), null when neither has one
	 *
	 * @param array $values Keyed by language name
	 * @return mixed
	 *
	 */
	public function firstValue(array $values): mixed {
		foreach($this->fallback as $name) {
			$value = $values[$name] ?? null;
			if($value !== null && $value !== '' && $value !== []) return $value;
		}
		return null;
	}

	/**
	 * Does a blank multi-language value of this field use the default language's value?
	 *
	 * ProcessWire's "Blank behavior" of the field (`langBlankInherit`), in the template's
	 * context when a page is given: inherit (the default) or stay blank.
	 *
	 * @param string $fieldName
	 * @param Page|null $page For the field's setting in its template
	 * @return bool
	 *
	 */
	public function inherits(string $fieldName, ?Page $page = null): bool {
		$field = $this->wire()->fields->get($fieldName);
		if(!$field) return true;
		if($page && $page->template && $page->template->fieldgroup->hasFieldContext($field)) {
			$field = $page->template->fieldgroup->getFieldContext($field);
		}
		return (int) $field->get('langBlankInherit') === LanguagesPageFieldValue::langBlankInheritDefault;
	}

	/**
	 * Is the page active in a language (default: the current one)? Core LanguageSupportPageNames
	 * status, as in Page::viewable($language); in the install's default language, unless its
	 * default_inactive field is checked (Websites::inactiveInDefault()). Repeater items have
	 * their page's status.
	 */
	public function isActiveInLanguage(Page $page, ?Language $language = null): bool {
		$language ??= $this->language;
		if(!$language) return true;
		if($language->isDefault()) return !Websites::inactiveInDefault($page);
		if(!$this->wire()->modules->isInstalled('LanguageSupportPageNames')) return true;
		$status = (int) $page->get("status$language->id");
		return $status > 0 && $status < Page::statusUnpublished;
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
	 * Title of a page in the current language (see textOf())
	 */
	protected function titleOf(Page $page): string {
		return $this->textOf($page, 'title');
	}

	/**
	 * A text field of a page in the current language
	 *
	 * Blank: the website's default language, then the install's default language, when the
	 * field inherits blank values (inherits()); otherwise blank.
	 */
	protected function textOf(Page $page, string $field): string {
		$value = $page->getUnformatted($field);
		if(!$value instanceof LanguagesPageFieldValue) return (string) $value;
		$values = [];
		foreach($this->fallback as $name) {
			$language = $this->wire()->languages->get($name);
			if($language && $language->id) $values[$name] = (string) $value->getLanguageValue($language);
		}
		$inherit = $this->inherits($field, $page);
		return $this->translate($values, $inherit) ?: ($inherit ? (string) $value->getDefaultValue() : '');
	}

	/* ---------------------------------------------------------------------------------- */
	/* Visibility                                                                         */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Does this request get hidden pages too? Only in development (`$config->env`), when the
	 * request asks for it: `?env=dev` or an `Env: dev` header (a front end's dev mode). Never
	 * in production or staging, whatever is sent. Unpublished pages are never public.
	 */
	public function showsHidden(): bool {
		if($this->showsHidden === null) {
			$asked = (string) $this->wire()->input->get('env') ?: (string) ($_SERVER['HTTP_ENV'] ?? '');
			$this->showsHidden = $this->wire()->config->env === 'development' && strtolower(trim($asked)) === 'dev';
		}
		return $this->showsHidden;
	}

	/**
	 * Does this request ask for schemas? `?schema=1` (any endpoint): responses add `schema`,
	 * the field definitions of their `data` (a page's or item's template, a block type, a
	 * global), for tools and generators. Without it they hold only what a front end renders.
	 */
	public function showsSchema(): bool {
		return in_array(strtolower(trim((string) $this->wire()->input->get('schema'))), ['1', 'true'], true);
	}

	/**
	 * A template's fields as a schema `{ fields: [ … ] }`, in the block schema format (as a
	 * block type's in blocks/, groups and repeaters expanded): the shape of a page's or item's
	 * `data`. Fields of kinds a block can't hold are left out.
	 *
	 * @param Template $template
	 * @param array $names The fields in `data`
	 * @return array
	 *
	 */
	public function templateSchema(Template $template, array $names): array {
		$fields = [];
		foreach($template->fieldgroup as $field) {
			if(!in_array($field->name, $names, true)) continue;
			$def = BlockSchema::fieldDef($template->fieldgroup->getFieldContext($field) ?: $field);
			if($def) $fields[] = $def;
		}
		return BlockSchema::expand(['fields' => $fields]);
	}

	/**
	 * May the public see this page? It and its parents up to the website are published, not
	 * hidden and active in the current language (as in the routes: such a page hides its
	 * subtree; hidden ones are allowed when showsHidden()), not in the trash, in this website.
	 * Lists get the language rule from core: in a language other than the install's default,
	 * find() and children() leave out pages inactive in it (LanguageSupportPageNames); in the
	 * default language, publicChildren() leaves out pages with default_inactive checked.
	 */
	public function isPublic(Page $page): bool {
		if(!$page->id || $page->isTrash()) return false;
		if(!Websites::same(Websites::instance()->websiteOf($page), $this->website)) return false;
		$hidden = $this->showsHidden();
		for($p = $page; $p->id && $p->id !== $this->website->id; $p = $p->parent) {
			if($p->isUnpublished() || ($p->isHidden() && !$hidden)) return false;
			if(!$this->isActiveInLanguage($p)) return false;
		}
		return true;
	}

	/**
	 * Public children of a page: published, not hidden (hidden too when showsHidden())
	 *
	 * @param Page $parent
	 * @param string $selector More selector, e.g. "template=faq_item, start=0, limit=20"
	 * @return PageArray
	 *
	 */
	protected function publicChildren(Page $parent, string $selector = ''): PageArray {
		if($this->showsHidden()) $selector = trim("$selector, include=hidden", ', ');
		// Inactive in the default language (core leaves out pages inactive in the others)
		if($this->language && $this->language->isDefault() && $this->wire()->fields->get(Websites::defaultInactiveField)) {
			$selector = trim("$selector, " . Websites::defaultInactiveField . "!=1", ', ');
		}
		return $parent->children($selector);
	}

	/**
	 * A public child of a page by selector, or null
	 */
	protected function publicChild(Page $parent, string $selector): ?Page {
		$child = $this->publicChildren($parent, "$selector, limit=1")->first();
		return $child instanceof Page && $child->id ? $child : null;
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
			if(in_array($field->name, self::websiteCoreFields, true) || in_array($field->name, self::websitePrivateFields, true)) continue;
			$settings[] = $field->name;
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
	 * Links of the website index: { pages, menus, collections, blocks, … } => endpoint URL
	 *
	 * From ApiRouter's route table: every top-level GET endpoint in site/api/[website]/
	 * ({name}.get.php), so a new one appears on its own. Left out: `route` (needs ?path) and
	 * `common` (the website again, with the global endpoints). pages, menus,
	 * collections and blocks come first.
	 *
	 * @return array<string, string>
	 *
	 */
	public function links(): array {
		$router = $this->wire()->modules->get('ApiRouter');
		if(!$router instanceof ApiRouter) return [];
		$names = [];
		foreach($router->getRoutes() as $route) {
			$segments = $route['segments'];
			if(count($segments) !== 2 || $segments[0] !== '[website]' || $segments[1][0] === '[') continue;
			if(in_array($segments[1], self::indexSkip, true)) continue;
			if(!in_array('GET', $router->routeMethods($route), true)) continue;
			$names[] = $segments[1];
		}
		$first = array_values(array_intersect(self::indexFirst, $names));
		$rest = array_diff($names, $first);
		sort($rest);
		$out = [];
		foreach(array_merge($first, $rest) as $name) $out[$name] = $this->endpoint($name);
		return $out;
	}

	/**
	 * What every page of a front end needs: the website (as the index, without its links) and
	 * links to the website's global endpoints (static-paths)
	 *
	 * @return array
	 *
	 */
	public function common(): array {
		return [
			'website' => $this->info(),
			'static-paths' => $this->endpoint('static-paths'),
		];
	}

	/**
	 * The public pages for Astro's getStaticPaths(), in tree order:
	 * [ { params: { slug: "about/team" }, props: { id, template, title, parentId, depth, api } } ]
	 *
	 * For one `[...slug].astro` route that builds every level: `slug` is the full path below
	 * the home page (the home page has none: Astro's undefined rest parameter), so pages can
	 * be nested at any depth without a new route file. Paths are in the request language (`?lang`).
	 *
	 * @return array
	 *
	 */
	public function staticPaths(): array {
		$out = [];
		foreach($this->routes() as $route) {
			$slug = trim($route['path'], '/');
			$out[] = [
				'params' => $slug === '' ? (object) [] : ['slug' => $slug],
				'props' => [
					'id' => $route['id'], 'template' => $route['template'], 'title' => $route['title'],
					'parentId' => $route['parentId'], 'depth' => $route['depth'], 'api' => $route['api'],
				],
			];
		}
		return $out;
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
		while($p->id && $p->id !== $container->id && $p->id !== 1) {
			$segments[] = $this->pathSegment($p, $language);
			$p = $p->parent;
		}
		$segments = array_reverse($segments);
		if(count($segments) === 1 && $page->name === 'home' && $page->parent_id === $container->id) return '/';
		return '/' . implode('/', $segments) . (count($segments) ? '/' : '');
	}

	/**
	 * A page's name in its path in a language (see path())
	 *
	 * Page names per language (LanguageSupportPageNames): the name{languageID} property, the
	 * default name when blank. Not $page->localName(): that module adds it in ready(), after
	 * ApiRouter runs.
	 */
	protected function pathSegment(Page $page, ?Language $language): string {
		if(!$language || $language->isDefault()) return $page->name;
		if(!$this->wire()->modules->isInstalled('LanguageSupportPageNames')) return $page->name;
		return (string) $page->get("name$language->id") ?: $page->name;
	}

	/**
	 * Paths of a page in the languages of the website it is active in: { language: path }
	 */
	public function paths(Page $page): array {
		$out = [];
		$languages = $this->wire()->languages;
		foreach($this->website->languageNames() as $name) {
			$language = $languages ? $languages->get($name) : null;
			$language = $language && $language->id ? $language : null;
			if($language && !$this->isActiveInLanguage($page, $language)) continue;
			$out[$name] = $this->path($page, $language);
		}
		return $out;
	}

	/**
	 * A page as a route: id, name, template, title, path (current language), paths, parentId,
	 * depth (0 = top level), modified, link (its address on the website, null without the
	 * website's URL) and api (its endpoint)
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function route(Page $page): array {
		$container = $this->website->container('pages');
		$path = $this->path($page, $this->language);
		$depth = 0;
		for($p = $page->parent; $p->id && $p->id !== $container->id; $p = $p->parent) $depth++;
		$site = rtrim((string) $this->website->getUnformatted('link_url'), '/');
		return [
			'id' => $page->id,
			'name' => $page->name,
			'template' => $page->template->name,
			'title' => $this->titleOf($page),
			'path' => $path,
			'paths' => (object) $this->paths($page),
			'parentId' => $page->parent_id === $container->id ? null : $page->parent_id,
			'depth' => $depth,
			'published' => $this->publishedAt($page),
			'modified' => date('c', $page->modified),
			'link' => $site !== '' ? $site . $path : null,
			'api' => $this->endpoint("pages/$page->id"),
		];
	}

	/**
	 * All public pages of the website in tree order (see route() for each page's keys)
	 *
	 * @return array
	 *
	 */
	public function routes(): array {
		$out = [];
		$walk = function(Page $parent) use (&$walk, &$out) {
			foreach($this->publicChildren($parent) as $child) {
				$out[] = $this->route($child);
				if($child->numChildren()) $walk($child);
			}
		};
		$container = $this->website->container('pages');
		if($container->id) $walk($container);
		return $out;
	}

	/**
	 * Find a public page by its path: a website path in the current language or any of the
	 * website's ("/about/team/", "about/team", "/" for the home page), or its full ProcessWire
	 * path ("/example/pages/about/team/", the home page "/example/pages/home/")
	 *
	 * @param string $path
	 * @return Page|null
	 *
	 */
	public function findByPath(string $path): ?Page {
		$path = '/' . trim($path, '/') . '/';
		if($path === '//') $path = '/';
		// Full ProcessWire path: /{website}/pages/…
		$container = $this->website->container('pages');
		if($container->id && $path !== $container->path && str_starts_with($path, $container->path)) {
			$page = $this->wire()->pages->get($this->wire()->sanitizer->pagePathName($path));
			return $page->id && $this->isPublic($page) && Websites::instance()->sectionOf($page) === 'pages' ? $page : null;
		}
		if(!$container->id) return null;
		// Walk down the path, not the whole tree (routes()): only the public children of each
		// page on it are loaded, the same lists routes() walks
		$children = [];
		$childrenOf = function(Page $parent) use (&$children): PageArray {
			return $children[$parent->id] ??= $this->publicChildren($parent);
		};
		if($path === '/') {
			foreach($childrenOf($container) as $child) if($child->name === 'home') return $child;
			return null;
		}
		$segments = explode('/', trim($path, '/'));
		// The current language first, then the website's others: a path is in one language
		$languages = [$this->language];
		$all = $this->wire()->languages;
		foreach($this->website->languageNames() as $name) {
			$language = $all ? $all->get($name) : null;
			if($language && $language->id && $language !== $this->language) $languages[] = $language;
		}
		foreach($languages as $language) {
			$page = $container;
			foreach($segments as $segment) {
				$next = null;
				foreach($childrenOf($page) as $child) {
					if($this->pathSegment($child, $language) === $segment) { $next = $child; break; }
				}
				$page = $next;
				if(!$page) break;
			}
			// Same path as routes() gives it ("/home/" isn't the home page: that is "/")
			if($page && $this->path($page, $language) === $path) return $page;
		}
		return null;
	}

	/**
	 * A page: { …route, seo, data, blocks }, with `schema` when asked (showsSchema())
	 *
	 * `data`: the values of its own fields (body…) keyed by name; title, seo and blocks have
	 * their own keys. `schema`: the fields of `data` (templateSchema()). A custom page's `data`
	 * and `schema` are its own (json_data through json_schema, as a global's: schemaValues()).
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function page(Page $page): array {
		if($page->template->name === Websites::customPageTemplate) {
			[$schema, $data] = $this->schemaValues($page);
			$out = $this->route($page) + ['seo' => $this->seo($page), 'data' => (object) $data, 'blocks' => []];
			if($this->showsSchema()) $out['schema'] = BlockSchema::expand($schema);
			return $out;
		}
		$names = $this->ownFieldNames($page->template);
		$out = $this->route($page) + [
			'seo' => $this->seo($page),
			'data' => $this->fieldValues($page, $names),
			'blocks' => PageBlocks::isBlocksPage($page) ? $this->blocks($page) : [],
		];
		if($this->showsSchema()) $out['schema'] = $this->templateSchema($page->template, $names);
		return $out;
	}

	/**
	 * A page's own schema and its values through it (global, custom page): [ schema, data ]
	 *
	 * `data`: its values (json_data) as a block's `data` (BlockSchema::resolveValues()): every
	 * field of the schema, text in the request language, page references, files. Both empty
	 * when the stored schema is invalid.
	 *
	 * @param Page $page
	 * @return array [ { fields }, { name: value } ]
	 *
	 */
	public function schemaValues(Page $page): array {
		try {
			$schema = BlockSchema::parseSchema((string) $page->getUnformatted('json_schema'));
			$values = json_decode((string) $page->getUnformatted('json_data'), true);
			return [$schema, $this->wire(new BlockSchema())->resolveValues($schema, is_array($values) ? $values : [], $page, $this)];
		} catch(WebsiteRuleException) {
			// An invalid stored schema: no values until a developer fixes it
			return [['fields' => []], []];
		}
	}

	/**
	 * Fields of a template that go in a page's or item's `data`: all but title, seo, a blocks
	 * page's blocks (json_data, images, files: `blocks`) and the default language's Active setting
	 *
	 * @param Template $template
	 * @return array
	 *
	 */
	protected function ownFieldNames(Template $template): array {
		$skip = $template->name === PageBlocks::template ? array_merge(self::pageOwnFields, self::blocksPageFields) : self::pageOwnFields;
		$names = [];
		foreach($template->fieldgroup as $field) if(!in_array($field->name, $skip, true)) $names[] = $field->name;
		return $names;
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
	 * that show in the current language (the item's `languages`; none selected: all)
	 *
	 * @param Page $page
	 * @return array
	 *
	 */
	public function blocks(Page $page): array {
		$out = [];
		$schema = $this->wire(new BlockSchema());
		$types = $this->blockTypesByName();
		foreach(PageBlocks::of($page) as $block) {
			if(($block['published'] ?? true) === false) continue;
			if(!$this->blockShowsInLanguage($block)) continue;
			$type = $types[(string) ($block['type'] ?? '')] ?? null;
			if(!$type) continue;
			$blockSchema = BlockSchema::schemaOf($type);
			if($blockSchema === null) continue;
			$values = $block['data'] ?? null;
			if(!is_array($values) || !count($values)) continue; // a placeholder without content
			$item = [
				'id' => (int) ($block['id'] ?? 0),
				'type' => $type->name,
				'data' => (object) $schema->resolveValues($blockSchema, $values, $page, $this),
			];
			if($this->showsSchema()) $item['schema'] = BlockSchema::expand($blockSchema);
			$out[] = $item;
		}
		return $out;
	}

	/** The website's block types by name (PageBlocks::types()), once per request */
	protected function blockTypesByName(): array {
		return $this->blockTypes ??= PageBlocks::types($this->website);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Globals                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website's public globals, in order: [ { name, title, data } ] (globalData())
	 *
	 * @return array
	 *
	 */
	public function globalList(): array {
		$container = $this->website->container('globals');
		$out = [];
		if($container->id) foreach($this->publicChildren($container, 'template=global') as $global) {
			if($this->isActiveInLanguage($global)) $out[] = $this->globalData($global);
		}
		return $out;
	}

	/**
	 * Find a public global by name
	 */
	public function findGlobal(string $name): ?Page {
		$container = $this->website->container('globals');
		$name = $this->wire()->sanitizer->pageName($name);
		if($name === '' || !$container->id) return null;
		$global = $this->publicChild($container, "name=$name, template=global");
		return $global && $this->isPublic($global) ? $global : null;
	}

	/**
	 * A global: { name, title, data }, with `schema` when asked (showsSchema())
	 *
	 * `data`: its values (json_data) through its schema (schemaValues()). `schema`: its fields
	 * `{ fields: [ … ] }`, groups expanded, as a block type's in blocks/ (BlockSchema::expand()).
	 * Both empty when the stored schema is invalid.
	 *
	 * @param Page $global
	 * @return array
	 *
	 */
	public function globalData(Page $global): array {
		[$schema, $data] = $this->schemaValues($global);
		$out = ['name' => $global->name, 'title' => $this->titleOf($global), 'data' => (object) $data];
		if($this->showsSchema()) $out['schema'] = BlockSchema::expand($schema);
		return $out;
	}

	/**
	 * Does a block of a page show in the current language? Its `languages`: the names of the
	 * languages it shows in, none = all of them.
	 */
	public function blockShowsInLanguage(array $block): bool {
		$languages = $block['languages'] ?? [];
		if(!$this->language || !is_array($languages) || !count($languages)) return true;
		return in_array($this->language->name, $languages, true);
	}

	/**
	 * The website's block types: [ { name, title } ], each with its `schema` when asked
	 * (showsSchema())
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
			$entry = ['name' => $type->name, 'title' => $this->titleOf($type)];
			if($this->showsSchema()) $entry['schema'] = BlockSchema::expand($schema);
			$out[] = $entry;
		}
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Menus                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website's public menus: [ { name, title, api } ] (`api`: the menu's endpoint)
	 *
	 * @return array
	 *
	 */
	public function menuList(): array {
		$container = $this->website->container('menus');
		$out = [];
		if($container->id) foreach($this->publicChildren($container) as $menu) {
			$out[] = ['name' => $menu->name, 'title' => $this->titleOf($menu), 'api' => $this->endpoint("menus/$menu->name")];
		}
		return $out;
	}

	/**
	 * Full URL of one of the website's endpoints, to click or fetch:
	 * endpoint("menus/main") → https://cms.example.com/api/example/menus/main/
	 *
	 * Keeps the request's `lang`, `env` (dev mode) and `schema`, so following links stays in them.
	 */
	public function endpoint(string $path): string {
		$url = rtrim($this->wire()->config->urls->httpRoot, '/') . '/' . ApiRouter::prefix . '/' . $this->website->name . '/' . trim($path, '/') . '/';
		$query = [];
		if($this->language && $this->wire()->input->get('lang') !== null) $query['lang'] = $this->language->name;
		if($this->showsHidden()) $query['env'] = 'dev';
		if($this->showsSchema()) $query['schema'] = 1;
		return $query ? $url . '?' . http_build_query($query) : $url;
	}

	/**
	 * Find a public menu by name
	 */
	public function findMenu(string $name): ?Page {
		$container = $this->website->container('menus');
		$name = $this->wire()->sanitizer->pageName($name);
		return $container->id && $name !== '' ? $this->publicChild($container, "name=$name") : null;
	}

	/**
	 * Items of a menu, nested: [ { id, title, url, page, external, newTab, children } ]; `url` in
	 * the request's language (link_url is translatable)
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
		foreach($this->publicChildren($parent) as $item) {
			$linked = $item->getUnformatted('link_page');
			$page = $linked instanceof Page && $linked->id ? $this->pageRef($linked) : null;
			$url = $this->textOf($item, 'link_url');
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
	/* Data tables                                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website's public data tables: [ { name, title, api } ] (`api`: the table's endpoint)
	 *
	 * None when the data-tables container is unpublished (data tables turned off) or hidden.
	 *
	 * @return array
	 *
	 */
	public function dataTableList(): array {
		$container = $this->website->container('data-tables');
		$out = [];
		if($this->dataTablesOn()) foreach($this->publicChildren($container) as $table) {
			$out[] = ['name' => $table->name, 'title' => $this->titleOf($table), 'api' => $this->endpoint("data-tables/$table->name")];
		}
		return $out;
	}

	/**
	 * Does the website show data tables? Its data-tables container exists and is published
	 * (unpublishing it turns them off) and not hidden (or showsHidden()). Containers have no
	 * language status of their own, like the other containers.
	 */
	protected function dataTablesOn(): bool {
		$container = $this->website->container('data-tables');
		return $container->id && !$container->isUnpublished() && !$container->isTrash() && (!$container->isHidden() || $this->showsHidden());
	}

	/**
	 * Values of a page's fields in JsonApi's format, with referenced data tables (the
	 * data_table field, or any page reference to data tables) as the tables themselves
	 * (dataTableRef(): null, or left out of a list, when not public)
	 *
	 * @param Page $page
	 * @param string[] $names
	 * @return object
	 *
	 */
	protected function fieldValues(Page $page, array $names): object {
		$alternates = $this->alternateFields($page->template);
		// Language alternates (pdf_es) aren't returned on their own: they are their field's value
		$names = array_values(array_filter($names, fn($name) => !isset($alternates['parents'][$name])));
		if(!count($names)) return (object) [];
		$values = $this->jsonApi()->formatValues($page, $names);
		foreach($names as $name) {
			$alternate = $this->alternateOf($page, $name, $alternates);
			if($alternate !== null && property_exists($values, $name)) $values->$name = $this->jsonApi()->formatValues($page, [$alternate])->$alternate;
		}
		foreach($names as $name) {
			$field = $this->wire()->fields->get($name);
			if(!$field || !$field->type instanceof FieldtypePage || !property_exists($values, $name)) continue;
			$value = $page->getUnformatted($name);
			if($value instanceof DataTablePage) {
				$values->$name = $this->dataTableRef($value);
			} else if($value instanceof NullPage && $field->get('template_id') && $this->wire()->templates->get((int) $field->get('template_id'))?->name === 'data_table') {
				$values->$name = null;
			} else if($value instanceof PageArray && $value->count() && $value->count() === count(array_filter($value->getArray(), fn($p) => $p instanceof DataTablePage))) {
				$values->$name = array_values(array_filter(array_map(fn($t) => $this->dataTableRef($t), $value->getArray())));
			}
		}
		return $values;
	}

	/**
	 * Language alternate fields of a template (LanguageSupportFields: `pdf_es` is the Spanish
	 * `pdf`): { fields: { field: { language name: alternate } }, parents: { alternate: field } }
	 *
	 * @param Template $template
	 * @return array
	 *
	 */
	public function alternateFields(Template $template): array {
		$out = ['fields' => [], 'parents' => []];
		$support = $this->wire()->modules->isInstalled('LanguageSupportFields') ? $this->wire()->modules->get('LanguageSupportFields') : null;
		if(!$support instanceof LanguageSupportFields) return $out;
		foreach($template->fieldgroup as $field) {
			foreach($support->getAlternateFields($field->name) as $altName) {
				$language = $support->getAlternateFieldLanguage($altName);
				if(!$language || !$template->fieldgroup->hasField($altName)) continue;
				$out['fields'][$field->name][$language->name] = $altName;
				$out['parents'][$altName] = $field->name;
			}
		}
		return $out;
	}

	/**
	 * The language alternate a field's value comes from in the current language, or null for
	 * the field itself: the first of the request's language and the website's default language
	 * whose alternate has a value (ProcessWire's own fallback: an empty alternate uses the field)
	 *
	 * @param Page $page
	 * @param string $name
	 * @param array $alternates alternateFields() of the page's template
	 * @return string|null
	 *
	 */
	protected function alternateOf(Page $page, string $name, array $alternates): ?string {
		foreach($this->fallback as $languageName) {
			$altName = $alternates['fields'][$name][$languageName] ?? null;
			if($altName === null) continue;
			$value = $page->getUnformatted($altName);
			$empty = $value instanceof WireArray ? !$value->count() : ($value instanceof NullPage || $value === null || $value === '');
			if(!$empty) return $altName;
		}
		return null;
	}

	/**
	 * A referenced data table (block `datatable` fields, page reference fields): the table
	 * (dataTable()) when the public may see it, else null
	 */
	public function dataTableRef(DataTablePage $table): ?array {
		return $this->dataTablesOn() && $this->isPublic($table) ? $this->dataTable($table) : null;
	}

	/**
	 * Find a public data table by name
	 */
	public function findDataTable(string $name): ?DataTablePage {
		$container = $this->website->container('data-tables');
		$name = $this->wire()->sanitizer->pageName($name);
		if($name === '' || !$this->dataTablesOn()) return null;
		$table = $this->publicChild($container, "name=$name, template=data_table");
		return $table instanceof DataTablePage ? $table : null;
	}

	/**
	 * A data table: { name, title, columns: [ { name, label, type } ], rows: [ { column: value } ] }
	 *
	 * Every row has every column, in the columns' order: text and textarea in the request language ("" when
	 * empty; blank translations follow the json_data field's Blank behavior, see inherits()),
	 * numbers and addresses null when empty, checkboxes true or false.
	 *
	 * @param DataTablePage $table
	 * @return array
	 *
	 */
	public function dataTable(DataTablePage $table): array {
		$data = $table->tableData();
		$inherit = $this->inherits('json_data', $table);
		$text = fn($value) => is_array($value) ? $this->translate($value, $inherit) : (string) ($value ?? '');
		$columns = [];
		foreach($data['columns'] as $column) {
			$columns[] = ['name' => $column['name'], 'label' => $text($column['label']), 'type' => $column['type']];
		}
		$rows = [];
		foreach($data['rows'] as $row) {
			$out = [];
			foreach($data['columns'] as $column) {
				$value = $row[$column['name']] ?? null;
				$out[$column['name']] = match($column['type']) {
					'text', 'textarea' => $text($value),
					'checkbox' => $value === true,
					default => $value,
				};
			}
			$rows[] = (object) $out;
		}
		return ['name' => $table->name, 'title' => $this->titleOf($table), 'columns' => $columns, 'rows' => $rows];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Sheet and costs                                                                    */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Does the website show sheet and costs? Its sheet-and-costs container exists and is
	 * published (unpublishing it turns them off) and not hidden (or showsHidden()), as data tables.
	 */
	protected function sheetAndCostsOn(): bool {
		$container = $this->website->container('sheet-and-costs');
		return $container->id && !$container->isUnpublished() && !$container->isTrash() && (!$container->isHidden() || $this->showsHidden());
	}

	/**
	 * The website's public sheet and costs tables in their order (the container's "Children
	 * sorted by"), each in full (sheetAndCostsTable()) with `api`, its endpoint. None when they
	 * are turned off.
	 *
	 * @return array
	 *
	 */
	public function sheetAndCostsList(): array {
		$out = [];
		if($this->sheetAndCostsOn()) foreach($this->publicChildren($this->website->container('sheet-and-costs'), 'template=sheet_and_costs_table') as $table) {
			$out[] = $this->sheetAndCostsTable($table) + ['api' => $this->endpoint("sheet-and-costs/$table->name")];
		}
		return $out;
	}

	/**
	 * Find a public sheet and costs table by name
	 */
	public function findSheetAndCostsTable(string $name): ?Page {
		$name = $this->wire()->sanitizer->pageName($name);
		if($name === '' || !$this->sheetAndCostsOn()) return null;
		return $this->publicChild($this->website->container('sheet-and-costs'), "name=$name, template=sheet_and_costs_table");
	}

	/**
	 * A sheet and costs table: { name, title, columns: [ { name, label } ], rows: [ { column name: text } ] }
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
	public function sheetAndCostsTable(Page $table): array {
		// Column names from the website's default language (the same in every language)
		$default = $this->wire()->languages?->get($this->website->languageNames()[0] ?? 'default');
		$names = $table instanceof SheetAndCostsTablePage ? $table->columnNames($default && $default->id ? $default : null) : [];
		$data = SheetAndCostsTablePage::table($this->textOf($table, 'csv'), $names);
		$rows = array_map(fn(array $row) => (object) $row, $data['rows']);
		return ['name' => $table->name, 'title' => $this->titleOf($table), 'columns' => $data['columns'], 'rows' => $rows];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Documents                                                                          */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Does the website show documents? Its documents container exists and is published
	 * (unpublishing it turns them off) and not hidden (or showsHidden()), as data tables.
	 */
	protected function documentsOn(): bool {
		$container = $this->website->container('documents');
		return $container->id && !$container->isUnpublished() && !$container->isTrash() && (!$container->isHidden() || $this->showsHidden());
	}

	/**
	 * The website's public documents in their order (the container's "Children sorted by"):
	 * [ { id, name, title, summary, pdf, modified, api } ], `pdf` being the PDF file or null,
	 * `api` the document's endpoint. None when documents are turned off.
	 *
	 * @return array
	 *
	 */
	public function documentList(): array {
		$out = [];
		if($this->documentsOn()) foreach($this->publicChildren($this->website->container('documents'), 'template=document') as $document) {
			$data = $this->document($document);
			unset($data['body'], $data['seo']);
			$out[] = $data + ['api' => $this->endpoint("documents/$document->name")];
		}
		return $out;
	}

	/**
	 * Find a public document by name
	 */
	public function findDocument(string $name): ?Page {
		$name = $this->wire()->sanitizer->pageName($name);
		if($name === '' || !$this->documentsOn()) return null;
		return $this->publicChild($this->website->container('documents'), "name=$name, template=document");
	}

	/**
	 * A document: { id, name, title, summary, body, pdf, seo, modified }
	 *
	 * Text in the request language (body: rich text HTML), `pdf` the PDF file (url, basename,
	 * filesize, …) or null: the language's own (pdf_es, a language alternate field) when it has
	 * one, else the default language's.
	 *
	 * @param Page $document
	 * @return array
	 *
	 */
	public function document(Page $document): array {
		$values = $this->fieldValues($document, ['summary', 'body', 'pdf']);
		$pdf = $values->pdf ?? null;
		if(is_array($pdf) && array_is_list($pdf)) $pdf = $pdf[0] ?? null;
		return [
			'id' => $document->id,
			'name' => $document->name,
			'title' => $this->titleOf($document),
			'summary' => (string) ($values->summary ?? ''),
			'body' => (string) ($values->body ?? ''),
			'pdf' => $pdf ?: null,
			'seo' => $this->seo($document),
			'published' => $this->publishedAt($document),
			'modified' => date('c', $document->modified),
		];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Collections                                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The website's public collections: [ { name, title, itemTemplate, api } ] (`api`: the
	 * collection's endpoint)
	 *
	 * @return array
	 *
	 */
	public function collectionList(): array {
		$container = $this->website->container('collections');
		$out = [];
		if($container->id) foreach($this->publicChildren($container) as $collection) {
			if(!$collection instanceof CollectionPage) continue;
			$template = $collection->itemTemplate();
			$out[] = [
				'name' => $collection->name,
				'title' => $this->titleOf($collection),
				'itemTemplate' => $template ? $template->name : null,
				'api' => $this->endpoint("collections/$collection->name"),
			];
		}
		return $out;
	}

	/**
	 * Find a public collection by name
	 */
	public function findCollection(string $name): ?CollectionPage {
		$container = $this->website->container('collections');
		$name = $this->wire()->sanitizer->pageName($name);
		$collection = $container->id && $name !== '' ? $this->publicChild($container, "name=$name") : null;
		return $collection instanceof CollectionPage && $collection->id ? $collection : null;
	}

	/**
	 * Items of a collection, a page of them: { collection, total, start, limit, items }, with
	 * `schema` (the items' fields, once for all of them) when asked (showsSchema())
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
			? $this->publicChildren($collection, "template=$template, start=$start, limit=$limit") // collection's own sort
			: $this->wire()->pages->newPageArray();
		$out = [
			'collection' => ['name' => $collection->name, 'title' => $this->titleOf($collection), 'itemTemplate' => $template ? $template->name : null],
			'total' => $items->getTotal(),
			'start' => $start,
			'limit' => $limit,
			'items' => array_map(fn(Page $item) => $this->item($item, false), $items->getArray()),
		];
		if($this->showsSchema()) $out['schema'] = $template ? $this->templateSchema($template, $this->ownFieldNames($template)) : ['fields' => []];
		return $out;
	}

	/**
	 * Find a public item of a collection by name
	 */
	public function findItem(CollectionPage $collection, string $name): ?Page {
		$name = $this->wire()->sanitizer->pageName($name);
		return $name !== '' ? $this->publicChild($collection, "name=$name") : null;
	}

	/**
	 * A collection item: { id, name, template, title, modified, data }, with `schema` when
	 * asked (showsSchema()) and `$withSchema` (a list gives it once, not per item)
	 *
	 * `data`: the values of its fields (but title) keyed by name.
	 *
	 * @param Page $item
	 * @param bool $withSchema
	 * @return array
	 *
	 */
	public function item(Page $item, bool $withSchema = true): array {
		$names = $this->ownFieldNames($item->template);
		$out = [
			'id' => $item->id,
			'name' => $item->name,
			'template' => $item->template->name,
			'title' => $this->titleOf($item),
			'published' => $this->publishedAt($item),
			'modified' => date('c', $item->modified),
			'data' => $this->fieldValues($item, $names),
		];
		if($withSchema && $this->showsSchema()) $out['schema'] = $this->templateSchema($item->template, $names);
		return $out;
	}

	/* ---------------------------------------------------------------------------------- */

	protected function jsonApi(): JsonApi {
		if(!$this->jsonApi) $this->jsonApi = $this->wire()->modules->get('JsonApi');
		return $this->jsonApi;
	}
}
