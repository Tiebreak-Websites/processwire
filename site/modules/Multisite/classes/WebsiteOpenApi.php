<?php namespace ProcessWire;

/**
 * The OpenAPI spec of one website: GET /api/{website}/openapi/ (docs at …/openapi/ui/)
 *
 * The website spec of the OpenApi module (OpenApi::getWebsiteSpec(): every /api/{website}/
 * route and the endpoints that opt in with 'audience' => ['website']) for this website, with
 * {website} filled in and the responses typed from the website's own schemas:
 *
 * - pages: one schema per page template the website uses or allows (`BlocksPage`,
 *   `BasicPage`…), `data` typed from the template's fields (JsonApi field kinds), a custom
 *   page per page (`PricingCustomPage`) from its own schema; `WebsitePage` is their union
 * - blocks: one schema per block type (`HeroBlock`, `data` from its block schema), `Block`
 *   their union, discriminated by `type`
 * - collections (`FaqCollection`), their items by item template (`FaqItem`), globals
 *   (`CompanyInfoGlobal`), data tables with their columns and rows (`MyTableDataTable`), the
 *   names of menus and documents, website module settings (`BlueprintSettings`)
 *
 * Only what the public sees: the same lists and rules as the website API (WebsiteApi:
 * publicChildren(), isPublic()), so unpublished content and hidden content (outside
 * development with ?env=dev) don't appear, not even by name. Endpoints of website modules
 * that are off for the website are left out. Values are typed as the website API returns
 * them: text in the request language (one string), files as JsonApi's `File` / `Image`.
 *
 * ~~~~~
 * $api = WebsiteApi::forRequest($params['website']);
 * return $api->cached(fn(WebsiteApi $api) => (new WebsiteOpenApi($api))->build(), WebsiteOpenApi::cacheVariant());
 * ~~~~~
 *
 */
class WebsiteOpenApi extends Wire {

	protected WebsiteApi $api;

	protected WebsitePage $website;

	/** @var array<string, array> Schemas made for this website, by name */
	protected array $schemas = [];

	/** @var array<string, string> Schema names given out: key (what it is) => name */
	protected array $names = [];

	protected ?JsonApiOpenApi $jsonApiOpenApi = null;

	/** Media type of the responses */
	const json = 'application/json';

	public function __construct(WebsiteApi $api) {
		parent::__construct();
		$this->api = $api;
		$this->website = $api->website();
	}

	/**
	 * Part of the spec's cache key: the routes, the endpoints' _openapi.php files, this class and
	 * the OpenApi module, so a deploy that changes endpoints or their docs doesn't serve a cached
	 * spec without them. (Content and schema changes clear the website's cache, see
	 * WebsiteApi::clearCache().)
	 */
	public static function cacheVariant(): string {
		$router = wire()->modules->get('ApiRouter');
		$key = [__FILE__ . filemtime(__FILE__)];
		$openApi = wire()->modules->getModuleFile('OpenApi');
		if($openApi && is_file($openApi)) $key[] = $openApi . filemtime($openApi);
		if($router instanceof ApiRouter) {
			$key[] = serialize($router->getRoutes());
			foreach($router->getSources() as $source) {
				if(!is_dir($source['dir'])) continue;
				$files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($source['dir'], \FilesystemIterator::SKIP_DOTS));
				foreach($files as $file) {
					if($file->getFilename() === ApiRouter::openApiFile) $key[] = $file->getPathname() . $file->getMTime();
				}
			}
		}
		return 'openapi|' . md5(implode('|', $key));
	}

	/**
	 * The website's OpenAPI document
	 *
	 * @return array
	 * @throws ApiRouterException 404 when the OpenApi module isn't installed
	 *
	 */
	public function build(): array {
		$openApi = $this->wire()->modules->isInstalled('OpenApi') ? $this->wire()->modules->get('OpenApi') : null;
		if(!$openApi instanceof OpenApi) throw new ApiRouterException('Not found', 404);
		$spec = $openApi->getWebsiteSpec();
		$name = $this->website->name;
		$root = rtrim($this->wire()->config->urls->root, '/') . '/' . ApiRouter::prefix . '/';
		$prefix = $root . '{website}/';
		$modules = Websites::instance()->modules();

		$paths = [];
		foreach($spec['paths'] as $path => $operations) {
			$rel = null;
			if(str_starts_with($path, $prefix)) {
				$rel = substr($path, strlen($prefix));
				$first = explode('/', $rel)[0];
				// A website module's endpoints: only when it is on for this website
				if(isset($modules[$first]) && !$this->api->moduleContainer($first)) continue;
				$path = $root . $name . '/' . $rel;
			}
			foreach($operations as $method => $operation) {
				if(!is_array($operation)) continue;
				$operations[$method] = $this->operation($operation, $rel, $method);
			}
			$paths[$path] = $operations;
		}
		ksort($paths);
		$spec['paths'] = $paths;

		$title = $this->api->titleOf($this->website) ?: $name;
		$spec['info']['title'] = "$title: website API";
		$spec['info']['description'] = "The public API of the website \"$title\" ($name), typed from its own content: "
			. 'its page templates, block types, collections, globals, data tables and website modules. '
			. 'Read-only, no login, no API key. Only published content; hidden content only in development with ?env=dev. '
			. 'It changes when the website\'s schemas change: regenerate front-end types from it then. '
			. 'Every website: /api/openapi/website/.';
		foreach($this->schemas as $schemaName => $schema) $spec['components']['schemas'][$schemaName] = $schema;
		return $openApi->withComponents($spec);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Operations                                                                         */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * One operation of the website: parameters for this website, its typed 200 response
	 *
	 * @param array $operation
	 * @param string|null $rel Path below /api/{website}/ ("collections/{collection}/"), null for opt-ins
	 * @param string $method
	 * @return array
	 *
	 */
	protected function operation(array $operation, ?string $rel, string $method): array {
		$params = [];
		foreach((array) ($operation['parameters'] ?? []) as $param) {
			if(($param['name'] ?? '') === 'website' && ($param['in'] ?? '') === 'path') continue;
			if(($param['name'] ?? '') === 'lang' || ($param['$ref'] ?? '') === '#/components/parameters/Lang') $param = $this->langParameter();
			$params[] = $param;
		}
		if($rel !== null && $this->wire()->config->env === 'development') {
			$params[] = [
				'name' => 'env', 'in' => 'query', 'required' => false,
				'description' => 'dev: hidden content too (development only; ignored in production). An Env: dev header does the same',
				'schema' => ['type' => 'string', 'enum' => ['dev']],
			];
		}
		$operation['parameters'] = $params;
		if(!count($params)) unset($operation['parameters']);

		// The contact form: this website's name
		$body = $operation['requestBody']['content'] ?? null;
		if(is_array($body)) foreach($body as $type => $content) {
			if(isset($content['schema']['properties']['website'])) {
				$operation['requestBody']['content'][$type]['schema']['properties']['website']['const'] = $this->website->name;
			}
		}

		if($rel === null || $method !== 'get') return $operation;
		[$schema, $enums] = $this->responseOf(rtrim($rel, '/'), $operation);
		foreach($enums as $paramName => $values) {
			foreach($operation['parameters'] ?? [] as $i => $param) {
				if(($param['name'] ?? '') === $paramName && ($param['in'] ?? '') === 'path' && count($values)) {
					$operation['parameters'][$i]['schema'] = ['type' => 'string', 'enum' => array_values($values)];
				}
			}
		}
		if($schema !== null) {
			$operation['responses']['200'] = [
				'description' => $operation['responses']['200']['description'] ?? 'Success',
				'content' => [self::json => ['schema' => $schema]],
			];
		}
		return $operation;
	}

	/** ?lang: one of the website's languages, its default first */
	protected function langParameter(): array {
		$names = $this->website->languageNames() ?: ['default'];
		return [
			'name' => 'lang', 'in' => 'query', 'required' => false,
			'description' => "One of the website's languages; without it, its default language ({$names[0]}). Another name returns 400.",
			'schema' => ['type' => 'string', 'enum' => $names],
		];
	}

	/**
	 * The typed 200 response of a website endpoint, and the values of its path parameters
	 *
	 * @param string $rel Path below /api/{website}/ without the trailing slash ("" for the index)
	 * @param array $operation The general spec's operation (website modules: `settings` in it is typed)
	 * @return array [ schema or null (keep the general one), [ path parameter => names ] ]
	 *
	 */
	protected function responseOf(string $rel, array $operation): array {
		$ref = fn(string $name) => $this->ref($name);
		switch($rel) {
			case '':
				$links = [];
				foreach(array_keys($this->api->links()) as $link) $links[$link] = ['type' => 'string', 'format' => 'uri', 'description' => "Endpoint: /api/{$this->website->name}/$link/"];
				$info = $this->schemas[$this->websiteInfo()];
				return [$this->object($info['properties'] + $links, [], 'The website, then the URLs of its endpoints'), []];
			case 'common':
				return [$this->object(['website' => $ref($this->websiteInfo()), 'static-paths' => ['type' => 'string', 'format' => 'uri']]), []];
			case 'pages':
				return [['oneOf' => [
					$this->object(['total' => ['type' => 'integer'], 'items' => ['type' => 'array', 'items' => $ref($this->routeSchema())]], [], 'Without ?path: every public page'),
					$ref($this->pageUnion()),
				]], []];
			case 'pages/{id}':
			case 'route':
				return [$ref($this->pageUnion()), []];
			case 'static-paths':
				return [['type' => 'array', 'items' => $this->object([
					'params' => ['type' => 'object', 'description' => 'slug: the page\'s path below the home page; none for the home page', 'properties' => ['slug' => ['type' => 'string']]],
					'props' => $this->object([
						'id' => ['type' => 'integer'], 'template' => ['type' => 'string', 'enum' => $this->pageTemplates()],
						'title' => ['type' => 'string'], 'parentId' => ['type' => ['integer', 'null']],
						'depth' => ['type' => 'integer'], 'api' => ['type' => 'string', 'format' => 'uri'],
					]),
				])], []];
			case 'menus':
				$names = array_column($this->api->menuList(), 'name');
				return [$this->listOf($this->object(['name' => $this->enum($names), 'title' => ['type' => 'string'], 'api' => ['type' => 'string', 'format' => 'uri']])), []];
			case 'menus/{menu}':
				$names = array_column($this->api->menuList(), 'name');
				return [$this->object(['name' => $this->enum($names), 'items' => ['type' => 'array', 'items' => $ref($this->menuItem())]]), ['menu' => $names]];
			case 'documents':
				$names = array_column($this->api->documentList(), 'name');
				return [$this->listOf($this->document(false, $names)), []];
			case 'documents/{document}':
				$names = array_column($this->api->documentList(), 'name');
				return [$this->document(true, $names), ['document' => $names]];
			case 'data-tables':
				$names = array_column($this->api->dataTableList(), 'name');
				return [$this->listOf($this->object(['name' => $this->enum($names), 'title' => ['type' => 'string'], 'api' => ['type' => 'string', 'format' => 'uri']])), []];
			case 'data-tables/{table}':
				$names = array_column($this->api->dataTableList(), 'name');
				return [$ref($this->dataTableUnion()), ['table' => $names]];
			case 'collections':
				$names = array_column($this->api->collectionList(), 'name');
				$templates = array_values(array_unique(array_filter(array_column($this->api->collectionList(), 'itemTemplate'))));
				return [$this->listOf($this->object([
					'name' => $this->enum($names), 'title' => ['type' => 'string'],
					'itemTemplate' => count($templates) ? ['enum' => array_merge($templates, [null])] : ['type' => ['string', 'null']],
					'api' => ['type' => 'string', 'format' => 'uri'],
				])), []];
			case 'collections/{collection}':
				$collections = $this->collections();
				$names = array_keys($collections);
				return [count($collections) ? $this->oneOf(array_map(fn($c) => $ref($this->collectionSchema($c)), array_values($collections))) : null, ['collection' => $names]];
			case 'collections/{collection}/{item}':
				$items = [];
				foreach($this->collections() as $collection) {
					$template = $collection->itemTemplate();
					if($template) $items[$template->name] = $ref($this->itemSchema($template));
				}
				return [count($items) ? $this->oneOf(array_values($items)) : null, ['collection' => array_keys($this->collections())]];
			case 'globals':
				$globals = $this->globals();
				return [count($globals) ? $this->listOf($this->oneOf(array_map(fn($g) => $ref($this->globalSchema($g)), $globals))) : null, []];
			case 'globals/{name}':
				$globals = $this->globals();
				return [count($globals) ? $this->oneOf(array_map(fn($g) => $ref($this->globalSchema($g)), $globals)) : null, ['name' => array_map(fn($g) => $g->name, $globals)]];
			case 'blocks':
				$names = array_column($this->api->blockTypes(), 'name');
				return [$this->listOf($this->object(['name' => $this->enum($names), 'title' => ['type' => 'string']], ['schema' => $this->schemaProperty()])), []];
			case 'openapi':
				return [['type' => 'object', 'description' => 'This OpenAPI document'], []];
		}
		// A website module's endpoint: its `settings`, typed
		$first = explode('/', $rel)[0];
		$schema = $operation['responses']['200']['content'][self::json]['schema'] ?? null;
		if(isset(Websites::instance()->modules()[$first]) && is_array($schema) && isset(((array) ($schema['properties'] ?? []))['settings'])) {
			$settings = $this->moduleSettings($first);
			if($settings) {
				$properties = (array) $schema['properties'];
				$properties['settings'] = $ref($settings);
				$schema['properties'] = $properties;
				return [$schema, []];
			}
		}
		return [null, []];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Website, pages, menus, documents                                                   */
	/* ---------------------------------------------------------------------------------- */

	protected function websiteInfo(): string {
		return $this->schema('WebsiteInfo', function() {
			$languages = $this->website->languageNames() ?: ['default'];
			$names = [];
			foreach($this->website->template->fieldgroup as $field) {
				if(in_array($field->name, WebsiteApi::websiteCoreFields, true) || in_array($field->name, WebsiteApi::websitePrivateFields, true)) continue;
				$names[] = $field->name;
			}
			return $this->object([
				'name' => ['type' => 'string', 'const' => $this->website->name],
				'title' => ['type' => 'string'],
				'url' => ['type' => 'string', 'description' => 'Address of the website (front end)'],
				'language' => ['type' => 'string', 'enum' => $languages, 'description' => 'Language of the response'],
				'languages' => ['type' => 'array', 'items' => $this->object([
					'name' => ['type' => 'string', 'enum' => $languages], 'title' => ['type' => 'string'], 'default' => ['type' => 'boolean'],
				])],
				'settings' => $this->templateData($this->website->template, $names, 'Settings of the website (fields of the website template)'),
			]);
		});
	}

	/** Page templates of the website: the ones it allows and the ones its public pages use */
	protected function pageTemplates(): array {
		$names = $this->website->pageTemplates();
		foreach($this->api->routes() as $route) $names[] = $route['template'];
		return array_values(array_unique($names));
	}

	protected function routeProperties(?string $template = null): array {
		$languages = $this->website->languageNames() ?: ['default'];
		$paths = [];
		foreach($languages as $language) $paths[$language] = ['type' => 'string'];
		return [
			'id' => ['type' => 'integer'],
			'name' => ['type' => 'string'],
			'template' => $template !== null ? ['type' => 'string', 'const' => $template] : ['type' => 'string', 'enum' => $this->pageTemplates()],
			'title' => ['type' => 'string'],
			'path' => ['type' => 'string', 'description' => 'Path in the website in the request language, "/" for the home page'],
			'paths' => ['type' => 'object', 'description' => 'Path in each language the page is active in', 'properties' => $paths],
			'parentId' => ['type' => ['integer', 'null'], 'description' => 'Null for top-level pages'],
			'depth' => ['type' => 'integer', 'description' => '0 = top level'],
			'published' => ['type' => 'string', 'format' => 'date-time'],
			'modified' => ['type' => 'string', 'format' => 'date-time'],
			'link' => ['type' => ['string', 'null'], 'description' => 'Address on the website; null when the website has no URL'],
			'api' => ['type' => 'string', 'format' => 'uri', 'description' => 'The page\'s endpoint'],
		];
	}

	protected function routeSchema(): string {
		return $this->schema('WebsiteRoute', fn() => $this->object($this->routeProperties()));
	}

	/** WebsitePage: any page of the website, one schema per page template (custom pages: per page) */
	protected function pageUnion(): string {
		return $this->schema('WebsitePage', function() {
			$refs = [];
			foreach($this->pageTemplates() as $name) {
				$template = $this->wire()->templates->get($name);
				if(!$template) continue;
				if($name === Websites::customPageTemplate) {
					foreach($this->customPages() as $page) $refs[] = $this->ref($this->customPageSchema($page));
					continue;
				}
				$refs[] = $this->ref($this->pageSchema($template));
			}
			return ['description' => 'A page of the website; `template` tells which (custom pages: `id`)'] + $this->oneOf($refs);
		});
	}

	protected function pageSchema(Template $template): string {
		return $this->schema($this->pascal($template->name, 'Page'), function() use ($template) {
			$blocks = $template->name === PageBlocks::template
				? ['type' => 'array', 'items' => $this->ref($this->blockUnion())]
				: ['type' => 'array', 'maxItems' => 0, 'items' => new \stdClass()];
			return $this->object($this->routeProperties($template->name) + [
				'seo' => $this->ref($this->seo()),
				'data' => $this->templateData($template, $this->ownFieldNames($template), "Values of the fields of \"{$template->name}\" pages"),
				'blocks' => $blocks,
			], ['schema' => $this->schemaProperty()], $template->getLabel());
		});
	}

	/** Public custom pages of the website (custom-page template: a schema of their own) */
	protected function customPages(): array {
		$out = [];
		foreach($this->api->routes() as $route) {
			if($route['template'] !== Websites::customPageTemplate) continue;
			$page = $this->wire()->pages->get((int) $route['id']);
			if($page->id && $this->api->isPublic($page)) $out[] = $page;
		}
		return $out;
	}

	protected function customPageSchema(Page $page): string {
		return $this->schema($this->pascal($page->name, 'CustomPage'), function() use ($page) {
			$properties = $this->routeProperties(Websites::customPageTemplate);
			$properties['id'] = ['type' => 'integer', 'const' => $page->id];
			try {
				$schema = BlockSchema::parseSchema((string) $page->getUnformatted('json_schema'));
			} catch(WebsiteRuleException) {
				$schema = ['fields' => []];
			}
			return $this->object($properties + [
				'seo' => $this->ref($this->seo()),
				'data' => $this->blockData($schema['fields'], 'Values of the page\'s own fields'),
				'blocks' => ['type' => 'array', 'maxItems' => 0, 'items' => new \stdClass()],
			], ['schema' => $this->schemaProperty()], 'Custom page "' . $this->api->titleOf($page) . '"');
		});
	}

	protected function seo(): string {
		return $this->schema('WebsiteSeo', fn() => $this->object([
			'title' => ['type' => 'string', 'description' => 'The SEO title, else the page title'],
			'description' => ['type' => 'string'],
			'image' => $this->nullable($this->ref('Image')),
		]));
	}

	protected function pageRef(array $templates = []): array {
		$name = $this->schema('WebsitePageRef', fn() => $this->object([
			'id' => ['type' => 'integer'], 'name' => ['type' => 'string'], 'template' => ['type' => 'string'], 'title' => ['type' => 'string'],
		], [
			'path' => ['type' => 'string', 'description' => 'Pages of the website: its path'],
			'collection' => ['type' => 'string', 'description' => 'Collections: the collection\'s name'],
		], 'A page of the website the public may see'));
		if(!count($templates)) return $this->ref($name);
		return ['allOf' => [$this->ref($name), ['type' => 'object', 'properties' => ['template' => ['type' => 'string', 'enum' => $templates]]]]];
	}

	protected function menuItem(): string {
		return $this->schema('WebsiteMenuItem', fn() => $this->object([
			'id' => ['type' => 'integer'],
			'title' => ['type' => 'string'],
			'url' => ['type' => ['string', 'null'], 'description' => 'The linked page\'s path or the address; null for a label of a submenu'],
			'page' => $this->nullable($this->pageRef()),
			'external' => ['type' => 'boolean'],
			'newTab' => ['type' => 'boolean'],
			'children' => ['type' => 'array', 'items' => $this->ref('WebsiteMenuItem')],
		]));
	}

	protected function document(bool $full, array $names): array {
		$properties = [
			'id' => ['type' => 'integer'],
			'name' => $this->enum($names),
			'title' => ['type' => 'string'],
			'summary' => ['type' => 'string'],
		];
		if($full) $properties['body'] = ['type' => 'string', 'contentMediaType' => 'text/html'];
		$properties['pdf'] = $this->nullable($this->ref('File'));
		if($full) $properties['seo'] = $this->ref($this->seo());
		$properties['published'] = ['type' => 'string', 'format' => 'date-time'];
		$properties['modified'] = ['type' => 'string', 'format' => 'date-time'];
		if(!$full) $properties['api'] = ['type' => 'string', 'format' => 'uri'];
		return $this->object($properties);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Blocks, globals, collections, data tables, module settings                         */
	/* ---------------------------------------------------------------------------------- */

	/** The website's public block types (as GET /api/{website}/blocks/ lists them) */
	protected function blockTypes(): array {
		$out = [];
		$container = $this->website->container('blocks');
		if($container->id) foreach($container->children() as $type) {
			$schema = BlockSchema::schemaOf($type);
			if($schema !== null) $out[$type->name] = [$type, $schema];
		}
		return $out;
	}

	/** Block: a block of a page, one schema per block type, discriminated by `type` */
	protected function blockUnion(): string {
		return $this->schema('Block', function() {
			$refs = [];
			$mapping = [];
			foreach($this->blockTypes() as $name => [$type, $schema]) {
				$schemaName = $this->schema($this->pascal($name, 'Block'), fn() => $this->object([
					'id' => ['type' => 'integer'],
					'type' => ['type' => 'string', 'const' => $name],
					'data' => $this->blockData($schema['fields'], 'Values of the block type "' . $name . '"'),
				], ['schema' => $this->schemaProperty()], $this->api->titleOf($type)));
				$refs[] = $this->ref($schemaName);
				$mapping[$name] = "#/components/schemas/$schemaName";
			}
			if(!count($refs)) return ['description' => 'The website has no block types', 'not' => new \stdClass()];
			return ['description' => 'A block of a page; `type` is its block type', 'oneOf' => $refs, 'discriminator' => ['propertyName' => 'type', 'mapping' => $mapping]];
		});
	}

	/** Public globals of the website, as GET /api/{website}/globals/ lists them */
	protected function globals(): array {
		$out = [];
		$container = $this->website->container('globals');
		if($container->id) foreach($this->api->publicChildren($container, 'template=global') as $global) {
			if($this->api->isActiveInLanguage($global)) $out[] = $global;
		}
		return $out;
	}

	protected function globalSchema(Page $global): string {
		return $this->schema($this->pascal($global->name, 'Global'), function() use ($global) {
			try {
				$schema = BlockSchema::parseSchema((string) $global->getUnformatted('json_schema'));
			} catch(WebsiteRuleException) {
				$schema = ['fields' => []];
			}
			return $this->object([
				'name' => ['type' => 'string', 'const' => $global->name],
				'title' => ['type' => 'string'],
				'data' => $this->blockData($schema['fields'], "Values of the global \"$global->name\""),
			], ['schema' => $this->schemaProperty()], $this->api->titleOf($global));
		});
	}

	/** @return array<string, CollectionPage> Public collections by name */
	protected function collections(): array {
		$out = [];
		foreach($this->api->collectionList() as $entry) {
			$collection = $this->api->findCollection($entry['name']);
			if($collection) $out[$collection->name] = $collection;
		}
		return $out;
	}

	protected function collectionSchema(CollectionPage $collection): string {
		return $this->schema($this->pascal($collection->name, 'Collection'), function() use ($collection) {
			$template = $collection->itemTemplate();
			return $this->object([
				'collection' => $this->object([
					'name' => ['type' => 'string', 'const' => $collection->name],
					'title' => ['type' => 'string'],
					'itemTemplate' => $template ? ['type' => 'string', 'const' => $template->name] : ['type' => 'null'],
				]),
				'total' => ['type' => 'integer'],
				'start' => ['type' => 'integer'],
				'limit' => ['type' => 'integer'],
				'items' => $template ? ['type' => 'array', 'items' => $this->ref($this->itemSchema($template))] : ['type' => 'array', 'maxItems' => 0, 'items' => new \stdClass()],
			], ['schema' => $this->schemaProperty()], $this->api->titleOf($collection));
		});
	}

	protected function itemSchema(Template $template): string {
		return $this->schema($this->pascal($template->name, 'Item'), fn() => $this->object([
			'id' => ['type' => 'integer'],
			'name' => ['type' => 'string'],
			'template' => ['type' => 'string', 'const' => $template->name],
			'title' => ['type' => 'string'],
			'published' => ['type' => 'string', 'format' => 'date-time'],
			'modified' => ['type' => 'string', 'format' => 'date-time'],
			'data' => $this->templateData($template, $this->ownFieldNames($template), "Values of the fields of \"{$template->name}\" items"),
		], ['schema' => $this->schemaProperty()], 'Collection item: ' . $template->getLabel()));
	}

	/** WebsiteDataTable: any public data table of the website (each by `name`) */
	protected function dataTableUnion(): string {
		return $this->schema('WebsiteDataTable', function() {
			$refs = [];
			foreach($this->api->dataTableList() as $entry) {
				$table = $this->api->findDataTable($entry['name']);
				if($table) $refs[] = $this->ref($this->dataTableSchema($table));
			}
			if(count($refs)) return ['description' => 'A data table of the website; `name` tells which'] + $this->oneOf($refs);
			return ['description' => 'The website has no public data tables', 'not' => new \stdClass()];
		});
	}

	protected function dataTableSchema(DataTablePage $table): string {
		return $this->schema($this->pascal($table->name, 'DataTable'), function() use ($table) {
			$columns = $table->tableData()['columns'];
			$cells = [];
			foreach($columns as $column) {
				$cells[$column['name']] = match($column['type']) {
					'text', 'textarea' => ['type' => 'string'],
					'checkbox' => ['type' => 'boolean'],
					'number' => ['type' => ['number', 'null']],
					default => ['type' => ['string', 'null']],
				};
			}
			$names = array_column($columns, 'name');
			$types = array_values(array_unique(array_column($columns, 'type')));
			return $this->object([
				'name' => ['type' => 'string', 'const' => $table->name],
				'title' => ['type' => 'string'],
				'columns' => ['type' => 'array', 'items' => $this->object([
					'name' => count($names) ? ['type' => 'string', 'enum' => $names] : ['type' => 'string'],
					'label' => ['type' => 'string'],
					'type' => count($types) ? ['type' => 'string', 'enum' => $types] : ['type' => 'string'],
				])],
				'rows' => ['type' => 'array', 'items' => $this->object($cells, [], 'A row: every column, in the request language')],
			], [], $this->api->titleOf($table));
		});
	}

	/** A website module's settings (its container's json_schema), or null when it has none */
	protected function moduleSettings(string $name): ?string {
		$container = $this->api->moduleContainer($name);
		if(!$container || !$container->template->hasField('json_schema')) return null;
		try {
			$schema = BlockSchema::parseSchema((string) $container->getUnformatted('json_schema'));
		} catch(WebsiteRuleException) {
			return null;
		}
		$module = Websites::instance()->modules()[$name]['module'] ?? $name;
		return $this->schema($this->pascal($module, 'Settings'), fn() => $this->blockData($schema['fields'], "Settings of the website module \"$name\" for this website"));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Values: block schema fields (blocks, globals, custom pages, module settings)       */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * An object of block schema values, as BlockSchema::resolveValues() returns them: every
	 * field (but tabs), in the request language
	 *
	 * @param array $defs Field definitions (BlockSchema)
	 * @param string $description
	 * @return array
	 *
	 */
	protected function blockData(array $defs, string $description = ''): array {
		$properties = [];
		foreach($defs as $def) {
			if(($def['kind'] ?? '') === 'tab') continue;
			$schema = $this->blockValue($def);
			$label = trim((string) ($def['label'] ?? ''));
			if($label !== '') $schema = ['description' => $label] + $schema;
			$properties[$def['name']] = $schema;
		}
		return $this->object($properties, [], $description);
	}

	/**
	 * One block schema field's value (BlockSchema::resolveValue())
	 */
	protected function blockValue(array $def): array {
		$kind = $def['kind'];
		$multiple = !empty($def['multiple']) || (in_array($kind, ['image', 'file'], true) && (int) ($def['maxFiles'] ?? 0) !== 1);
		$listOr = fn(array $item) => $multiple ? ['type' => 'array', 'items' => $item] : $this->nullable($item);
		switch($kind) {
			case 'text':
			case 'textarea':
				return ['type' => 'string'];
			case 'richtext':
				return ['type' => 'string', 'contentMediaType' => 'text/html'];
			case 'integer':
			case 'decimal':
				return array_filter([
					'type' => [$kind === 'integer' ? 'integer' : 'number', 'null'],
					'minimum' => $def['min'] ?? null,
					'maximum' => $def['max'] ?? null,
				], fn($v) => $v !== null);
			case 'checkbox':
			case 'toggle':
				return ['type' => 'boolean'];
			case 'options':
				$values = array_column((array) ($def['options'] ?? []), 'value');
				$item = count($values) ? ['type' => 'string', 'enum' => $values] : ['type' => 'string'];
				return !empty($def['multiple']) ? ['type' => 'array', 'items' => $item] : ['enum' => array_merge($values, [null])];
			case 'datetime':
				return ['type' => ['string', 'null'], 'format' => 'date-time'];
			case 'email':
				return ['type' => ['string', 'null'], 'format' => 'email'];
			case 'url':
				return ['type' => ['string', 'null']];
			case 'page':
				return $listOr($this->pageRef((array) ($def['templates'] ?? [])));
			case 'datatable':
				return $this->nullable($this->ref($this->dataTableUnion()));
			case 'image':
				return $listOr($this->ref('Image'));
			case 'file':
				return $listOr($this->ref('File'));
			case 'group':
				$group = BlockSchema::groupDef((string) ($def['field'] ?? ''));
				return $group ? $this->blockData($group['fields']) : ['type' => 'null'];
			case 'repeater':
				return ['type' => 'array', 'items' => $this->blockData((array) ($def['fields'] ?? []))];
		}
		return ['description' => "Value of a $kind field"];
	}

	/* ---------------------------------------------------------------------------------- */
	/* Values: template fields (pages, collection items, website settings), JsonApi format */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * Fields of a template that go in a page's or item's `data` (WebsiteApi::ownFieldNames())
	 */
	protected function ownFieldNames(Template $template): array {
		$skip = $template->name === PageBlocks::template ? array_merge(WebsiteApi::pageOwnFields, WebsiteApi::blocksPageFields) : WebsiteApi::pageOwnFields;
		$names = [];
		foreach($template->fieldgroup as $field) if(!in_array($field->name, $skip, true)) $names[] = $field->name;
		return $names;
	}

	/**
	 * An object of a page's field values as the website API returns them (JsonApi's
	 * formatValues(), language alternates as their field, data tables as the tables)
	 *
	 * @param Template $template
	 * @param string[] $names
	 * @param string $description
	 * @return array
	 *
	 */
	protected function templateData(Template $template, array $names, string $description = ''): array {
		/** @var JsonApi $jsonApi */
		$jsonApi = $this->wire()->modules->get('JsonApi');
		$alternates = $this->api->alternateFields($template);
		$required = [];
		$optional = [];
		foreach($template->fieldgroup as $field) {
			if(!in_array($field->name, $names, true) || isset($alternates['parents'][$field->name])) continue;
			if(str_starts_with($field->name, 'repeater_')) continue; // a repeater item's own system field
			$kind = $jsonApi->fieldKind($field);
			if(in_array($kind, JsonApi::noValueKinds, true)) continue;
			$ctx = $template->fieldgroup->getFieldContext($field) ?: $field;
			$schema = ['description' => $ctx->getLabel() ?: $field->name] + $this->fieldValue($field, $kind);
			// Fields with access control can be left out for guests
			if($field->useRoles) $optional[$field->name] = $schema;
			else $required[$field->name] = $schema;
		}
		return $this->object($required, $optional, $description);
	}

	/**
	 * One template field's value (JsonApi::formatFieldValue() for a guest)
	 */
	protected function fieldValue(Field $field, string $kind): array {
		$multiple = fn() => (int) $field->get('derefAsPage') === FieldtypePage::derefAsPageArray;
		switch($kind) {
			case 'page':
				$ids = array_filter(array_merge((array) $field->get('template_ids'), [(int) $field->get('template_id')]));
				$templates = array_values(array_filter(array_map(fn($id) => $this->wire()->templates->get((int) $id)?->name, $ids)));
				if($templates === ['data_table']) {
					// WebsiteApi::fieldValues(): the tables themselves, null or left out when not public
					return $multiple() ? ['type' => 'array', 'items' => $this->ref($this->dataTableUnion())] : $this->nullable($this->ref($this->dataTableUnion()));
				}
				$page = $this->fieldPage($templates);
				return $multiple() ? ['type' => 'array', 'items' => $page] : $this->nullable($page);
			case 'pageTable':
				return ['type' => 'array', 'items' => $this->fieldPage([])];
			case 'repeater':
			case 'fieldsetPage':
				$template = $field->type->getRepeaterTemplate($field);
				$fields = $template ? $this->templateData($template, array_map(fn($f) => $f->name, $template->fieldgroup->getArray())) : ['type' => 'object'];
				if($kind === 'fieldsetPage') return $this->nullable($this->object(['id' => ['type' => 'integer'], 'fields' => $fields]));
				$item = ['id' => ['type' => 'integer'], 'published' => ['type' => 'boolean']];
				if((int) $field->get('repeaterDepth') > 0) $item['depth'] = ['type' => 'integer', 'minimum' => 0];
				return ['type' => 'array', 'items' => $this->object($item + ['fields' => $fields])];
		}
		$schema = $this->jsonApiOpenApi()->fieldSchema($field, $kind);
		// Without ?translations=1 (never in the website API) text is one string, files' descriptions too
		if(isset($schema['oneOf'][1]['description']) && str_contains((string) $schema['oneOf'][1]['description'], 'translations')) $schema = $schema['oneOf'][0];
		return $schema;
	}

	/**
	 * A page in a page reference field: JsonApi's page (within its depth) or compact reference
	 */
	protected function fieldPage(array $templates): array {
		$schema = [
			'type' => 'object',
			'description' => 'A referenced page: JsonApi\'s format (id, name, title, path, template; within the reference depth also its fields)',
			'required' => ['id', 'name', 'title', 'path', 'template'],
			'properties' => [
				'id' => ['type' => 'integer'], 'name' => ['type' => 'string'], 'title' => ['type' => 'string'],
				'path' => ['type' => 'string'], 'template' => count($templates) ? ['type' => 'string', 'enum' => $templates] : ['type' => 'string'],
				'fields' => ['type' => 'object'],
			],
		];
		return $schema;
	}

	protected function jsonApiOpenApi(): JsonApiOpenApi {
		if(!$this->jsonApiOpenApi) {
			/** @var JsonApi $jsonApi */
			$jsonApi = $this->wire()->modules->get('JsonApi');
			$this->jsonApiOpenApi = $this->wire(new JsonApiOpenApi($jsonApi));
		}
		return $this->jsonApiOpenApi;
	}

	/* ---------------------------------------------------------------------------------- */
	/* Helpers                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A named schema, made once: returns its name (a number added when another thing has it)
	 *
	 * @param string $name Wanted name
	 * @param callable $make fn(): array, the schema
	 * @param string|null $key What it is, when two things could want the same name (default: the name)
	 * @return string
	 *
	 */
	protected function schema(string $name, callable $make, ?string $key = null): string {
		$key ??= $name;
		if(isset($this->names[$key])) return $this->names[$key];
		$unique = $name;
		for($i = 2; isset($this->schemas[$unique]); $i++) $unique = $name . $i;
		$this->names[$key] = $unique;
		$this->schemas[$unique] = []; // reserved: a schema may refer to itself (menu items)
		$this->schemas[$unique] = $make();
		return $unique;
	}

	protected function ref(string $name): array {
		return ['$ref' => "#/components/schemas/$name"];
	}

	protected function nullable(array $schema): array {
		return ['oneOf' => [$schema, ['type' => 'null']]];
	}

	protected function oneOf(array $schemas): array {
		return count($schemas) === 1 ? $schemas[0] : ['oneOf' => array_values($schemas)];
	}

	/** A string that is one of these names, or any string when there are none */
	protected function enum(array $names): array {
		return count($names) ? ['type' => 'string', 'enum' => array_values($names)] : ['type' => 'string'];
	}

	/** { items: [ … ] } */
	protected function listOf(array $item): array {
		return $this->object(['items' => ['type' => 'array', 'items' => $item]]);
	}

	/** `schema`, only with ?schema=1 */
	protected function schemaProperty(): array {
		return ['type' => 'object', 'description' => 'Only with ?schema=1: the fields of `data` in the block schema format'];
	}

	/**
	 * An object schema: required properties, then optional ones
	 */
	protected function object(array $required, array $optional = [], string $description = ''): array {
		$properties = $required + $optional;
		$schema = ['type' => 'object'];
		if($description !== '') $schema['description'] = $description;
		$schema['properties'] = count($properties) ? $properties : new \stdClass();
		if(count($required)) $schema['required'] = array_keys($required);
		return $schema;
	}

	/**
	 * "company-info" + "Global" → "CompanyInfoGlobal", "faq_item" + "Item" → "FaqItem"
	 */
	protected function pascal(string $name, string $suffix): string {
		$base = implode('', array_map('ucfirst', preg_split('/[^a-z0-9]+/i', $name, -1, PREG_SPLIT_NO_EMPTY)));
		if(ctype_digit($base[0] ?? 'x')) $base = "T$base";
		return str_ends_with($base, $suffix) ? $base : $base . $suffix;
	}
}
