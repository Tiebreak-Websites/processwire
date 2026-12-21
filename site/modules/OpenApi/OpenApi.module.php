<?php

namespace ProcessWire;

/**
 * OpenApi
 *
 * One OpenAPI 3.1 document for all API modules, plus interactive docs.
 *
 *   GET /api/openapi/              the spec (JSON)
 *   GET /api/openapi/ui/           docs: Scalar (default) or Swagger UI, see the "Docs UI" setting
 *   GET /api/openapi/website/      the website spec: the public website API only, for front-end
 *                                  developers (public, see getWebsiteSpec())
 *   GET /api/openapi/website/ui/   its docs
 *
 * One typed spec per website (its collections, globals, block types…) is served by the
 * Multisite module at /api/{website}/openapi/, built on getWebsiteSpec().
 *
 * The docs page HTML lives in views/ (scalar.php, swagger.php, login.php).
 *
 * Any loaded module can contribute by implementing a public method:
 *
 *   public function getOpenApi(): array {
 *     return ['paths' => [...], 'components' => ['schemas' => [...]], 'tags' => [...]];
 *   }
 *
 * No interface is needed, so contributing modules keep working when OpenApi isn't
 * installed. Contributions can reference the shared schemas this module defines:
 * #/components/schemas/Error and #/components/schemas/ValidationError.
 *
 * Access goes through the Auth module (CORS, API key, "Require Login" for OpenApi).
 *
 * @author Ivan Milincic <ivan@milincic.com>
 * @license MIT
 *
 * @method array getSpec() Complete OpenAPI document (hookable)
 * @method array getWebsiteSpec() OpenAPI document of the public website API (hookable)
 * @method array getProviders() Modules that contribute to the spec (hookable)
 */
class OpenApi extends WireData implements Module, ConfigurableModule {

	/** URL path of the spec, relative to the site root. ApiRouter skips this path. */
	const urlPath = '/api/openapi/';

	/** URL path of the website spec, public (Auth's public paths, see addPublicPath()) */
	const websitePath = '/api/openapi/website/';

	/**
	 * Docs UIs: view file and pinned CDN version. Versions are pinned exactly and kept at
	 * least two weeks old when updated, so a broken or compromised release can't slip in.
	 */
	const docsUis = [
		'scalar'  => ['label' => 'Scalar',     'view' => 'scalar.php',  'version' => '1.80.0'],
		'swagger' => ['label' => 'Swagger UI', 'view' => 'swagger.php', 'version' => '5.17.14'],
	];

	public static function getModuleInfo(): array {
		return [
			'title'    => 'OpenAPI',
			'version'  => 112,
			'summary'  => 'One OpenAPI 3.1 spec for all API modules (/api/openapi/) and one for the public website API (/api/openapi/website/), with interactive docs (…/ui/).',
			'author'   => 'Ivan Milincic',
			'singular' => true,
			'autoload' => true,
			'icon'     => 'book',
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.0', 'Auth'],
		];
	}

	public static function getDefaultData(): array {
		return [
			'title'       => '',
			'description' => '',
			'docsUi'      => 'scalar',
		];
	}

	public function __construct() {
		parent::__construct();
		foreach (self::getDefaultData() as $key => $value) $this->set($key, $value);
	}

	public function init(): void {
		$this->addHook(self::urlPath, function (HookEvent $event) {
			/** @var Auth $auth */
			$auth = $this->wire()->modules->get('Auth');
			if ($auth->authorizeApiRequest('OpenApi')) $this->sendSpec();
			$event->return = true;
		});
		$this->addHook(self::urlPath . 'ui/', function (HookEvent $event) {
			$this->sendUi();
			$event->return = true;
		});
		$this->addHook(self::websitePath, function (HookEvent $event) {
			/** @var Auth $auth */
			$auth = $this->wire()->modules->get('Auth');
			if ($auth->authorizeApiRequest('OpenApi')) $this->sendSpec(true);
			$event->return = true;
		});
		$this->addHook(self::websitePath . 'ui/', function (HookEvent $event) {
			$this->sendUi(true);
			$event->return = true;
		});
	}

	/**
	 * New installs require login for the spec, since it describes the whole content model
	 */
	public function ___install(): void {
		$modules = $this->wire()->modules;
		$config  = $modules->getConfig('Auth');
		$apis    = is_array($config['requireLogin'] ?? null) ? $config['requireLogin'] : ['JsonApi'];
		if (!in_array('OpenApi', $apis, true)) {
			$config['requireLogin'] = array_values(array_merge($apis, ['OpenApi']));
			$modules->saveConfig('Auth', $config);
			$this->message('Auth: login is now required for the OpenAPI spec (Modules → Auth → Require Login).');
		}
		$this->addPublicPath();
	}

	public function ___upgrade($fromVersion, $toVersion): void {
		if ((int) $fromVersion < 112) $this->addPublicPath();
	}

	/**
	 * The website spec describes only the public website API, so it is public too, even when
	 * Auth requires login for the full spec: /api/openapi/website/ goes in Auth's public paths
	 * ("Require API Key" still applies, as it does to the website endpoints themselves)
	 */
	public function addPublicPath(): void {
		$modules = $this->wire()->modules;
		/** @var Auth $auth */
		$auth = $modules->get('Auth');
		if (!$auth || $auth->isPublicPath(self::websitePath)) return;
		$paths = trim((string) ($modules->getConfig('Auth', 'publicPaths') ?? ''));
		$modules->saveConfig('Auth', 'publicPaths', ltrim("$paths\n" . self::websitePath));
		$this->message('Auth: ' . self::websitePath . ' (the website API spec) is now a public path.');
	}

	/**
	 * Absolute URL of the spec or the docs page (the website spec's with $website)
	 */
	public function url(bool $ui = false, bool $website = false): string {
		return rtrim($this->wire()->config->urls->httpRoot, '/') . ($website ? self::websitePath : self::urlPath) . ($ui ? 'ui/' : '');
	}

	// ─────────────────────────────────────────────────────────────────
	// Spec
	// ─────────────────────────────────────────────────────────────────

	/**
	 * Modules contributing to the spec: loaded modules with a public getOpenApi() method
	 *
	 * @return Module[]
	 */
	public function ___getProviders(): array {
		$providers = [];
		foreach ($this->wire()->modules as $module) {
			if ($module instanceof ModulePlaceholder || $module === $this) continue;
			if (method_exists($module, 'getOpenApi') && is_callable([$module, 'getOpenApi'])) {
				$providers[$module->className()] = $module;
			}
		}
		ksort($providers);
		return array_values($providers);
	}

	/**
	 * The complete OpenAPI document
	 */
	public function ___getSpec(): array {
		$config = $this->wire()->config;
		$title  = trim((string) $this->get('title')) ?: $config->httpHost . ' API';

		$spec = [
			'openapi' => '3.1.0',
			'info'    => array_filter([
				'title'       => $title,
				'version'     => date('Y-m-d', $this->lastModified()),
				'description' => trim((string) $this->get('description')) ?: null,
			]),
			'servers'    => [['url' => rtrim($config->urls->httpRoot, '/')]],
			'tags'       => [],
			'paths'      => [],
			'components' => ['schemas' => $this->sharedSchemas()],
		];

		foreach ($this->getProviders() as $module) {
			try {
				$part = $module->getOpenApi();
			} catch (\Throwable $e) {
				$this->wire()->log->error('OpenApi: ' . $module->className() . '::getOpenApi() failed: ' . $e->getMessage());
				continue;
			}
			if (is_array($part)) $spec = $this->merge($spec, $part);
		}

		$spec = $this->addLanguageParameter($spec);

		ksort($spec['paths']);
		foreach ($spec['components'] as $key => $items) {
			if (is_array($items)) ksort($spec['components'][$key]);
		}
		if (!count($spec['tags'])) unset($spec['tags']);

		return $spec;
	}

	/**
	 * OpenAPI document of the public website API, for front-end developers
	 *
	 * ApiRouter's operations that belong to the website API (isWebsiteOperation()): every route
	 * whose first segment is [website] (Multisite's api/_/[website]/, website modules'
	 * api/[website]/, site/api/[website]/) and every operation whose _openapi.php entry opts in
	 * with `'audience' => ['website']` (e.g. the contact form). Nothing else: no abilities,
	 * JsonApi, Auth or CMS endpoints. Components (shared schemas, JsonApi's file schemas, Auth's
	 * security schemes) only as far as these operations use them (withComponents()).
	 */
	public function ___getWebsiteSpec(): array {
		$config = $this->wire()->config;
		$title  = trim((string) $this->get('title')) ?: $config->httpHost . ' API';
		$spec = [
			'openapi' => '3.1.0',
			'info'    => [
				'title'       => "$title: websites",
				'version'     => date('Y-m-d', $this->lastModified()),
				'description' => 'The public website API that front ends read content from, at /api/{website}/: '
					. 'read-only, no login, no API key. Only published content; hidden content only in development with ?env=dev. '
					. 'For types of one website\'s own content (its collections, globals, data tables and block types), '
					. 'use that website\'s spec at /api/{website}/openapi/ (docs at /api/{website}/openapi/ui/).',
			],
			'servers'    => [['url' => rtrim($config->urls->httpRoot, '/')]],
			'tags'       => [],
			'paths'      => [],
			'components' => ['schemas' => $this->sharedSchemas()],
		];
		$router = $this->wire()->modules->get('ApiRouter');
		if ($router instanceof ApiRouter) {
			try {
				$spec = $this->merge($spec, $router->getOpenApi([$this, 'isWebsiteOperation']));
			} catch (\Throwable $e) {
				$this->wire()->log->error('OpenApi: ApiRouter::getOpenApi() failed: ' . $e->getMessage());
			}
		}
		$spec = $this->withComponents($this->addLanguageParameter($spec));
		ksort($spec['paths']);
		// Tags of the operations left
		$used = [];
		foreach ($spec['paths'] as $operations) {
			foreach ((array) $operations as $operation) {
				foreach ((array) ($operation['tags'] ?? []) as $tag) $used[$tag] = true;
			}
		}
		$spec['tags'] = array_values(array_filter($spec['tags'], fn($tag) => isset($used[$tag['name'] ?? ''])));
		if (!count($spec['tags'])) unset($spec['tags']);
		return $spec;
	}

	/**
	 * Does an ApiRouter operation belong to the website spec? Its route starts with [website]
	 * (/api/{website}/…), or its _openapi.php entry has `'audience' => ['website']`
	 *
	 * @param array $route ApiRouter route
	 * @param string $method HTTP method
	 * @param array $meta The operation's _openapi.php metadata
	 */
	public function isWebsiteOperation(array $route, string $method, array $meta): bool {
		if (($route['segments'][0] ?? '') === '[website]') return true;
		return in_array('website', (array) ($meta['audience'] ?? []), true);
	}

	/**
	 * Components of a partial spec: the ones its operations reference (`$ref`, security
	 * requirements), taken from the spec itself or from every provider's components (shared
	 * schemas, JsonApi's File and Image, Auth's security schemes…), and nothing else
	 *
	 * For specs built from some operations only (getWebsiteSpec(), Multisite's per-website spec).
	 */
	public function withComponents(array $spec): array {
		$pool = $spec['components'] ?? [];
		foreach ($this->componentPool() as $type => $items) {
			foreach ($items as $name => $item) $pool[$type][$name] ??= $item;
		}
		$out  = [];
		$todo = [];
		$collect = function (mixed $node) use (&$collect, &$todo) {
			if ($node instanceof \stdClass) $node = (array) $node;
			if (!is_array($node)) return;
			foreach ($node as $key => $value) {
				if ($key === '$ref' && is_string($value) && preg_match('#^\#/components/([^/]+)/(.+)$#', $value, $m)) {
					$todo[] = [$m[1], $m[2]];
				} else {
					$collect($value);
				}
			}
		};
		foreach ($spec['paths'] as $operations) {
			$collect($operations);
			foreach ((array) $operations as $operation) {
				if (!is_array($operation)) continue;
				foreach ((array) ($operation['security'] ?? []) as $requirement) {
					foreach (array_keys((array) $requirement) as $scheme) $todo[] = ['securitySchemes', $scheme];
				}
			}
		}
		while ($todo) {
			[$type, $name] = array_pop($todo);
			if (isset($out[$type][$name]) || !isset($pool[$type][$name])) continue;
			$out[$type][$name] = $pool[$type][$name];
			$collect($pool[$type][$name]);
		}
		foreach ($out as $type => $items) ksort($out[$type]);
		ksort($out);
		$spec['components'] = $out ?: new \stdClass();
		return $spec;
	}

	/** Components of every provider, once per request (componentPool()) */
	protected ?array $componentPool = null;

	/**
	 * Every provider's components (schemas, parameters, security schemes), merged as in getSpec()
	 */
	protected function componentPool(): array {
		if ($this->componentPool !== null) return $this->componentPool;
		$spec = ['paths' => [], 'tags' => [], 'components' => ['schemas' => $this->sharedSchemas()]];
		foreach ($this->getProviders() as $module) {
			if ($module instanceof ApiRouter) continue; // paths only
			try {
				$part = $module->getOpenApi();
			} catch (\Throwable $e) {
				continue;
			}
			if (is_array($part)) $spec = $this->merge($spec, ['components' => $part['components'] ?? []]);
		}
		return $this->componentPool = $spec['components'];
	}

	/**
	 * Add the shared ?lang parameter to every operation, when LanguageSupport is installed
	 *
	 * Auth applies ?lang to every API request (see Auth::applyRequestLanguage()), so it is
	 * documented once as #/components/parameters/Lang. Operations that already define a
	 * `lang` parameter keep their own.
	 */
	protected function addLanguageParameter(array $spec): array {
		$languages = $this->wire()->languages;
		if (!$languages) return $spec;

		$names = [];
		foreach ($languages as $language) $names[] = $language->name;

		$spec['components']['parameters']['Lang'] ??= [
			'name'        => 'lang',
			'in'          => 'query',
			'required'    => false,
			'description' => 'Language name. Without it, the default language is used. An unknown name returns 400. '
				. 'Values, labels and messages are in this language; a plain string written to a multi-language field is saved in it.',
			'schema'      => ['type' => 'string', 'enum' => $names],
		];
		$ref = ['$ref' => '#/components/parameters/Lang'];

		foreach ($spec['paths'] as $path => $operations) {
			foreach ($operations as $method => $operation) {
				if (!is_array($operation) || !in_array($method, ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'], true)) continue;
				$params = (array) ($operation['parameters'] ?? []);
				if (in_array('lang', array_column($params, 'name'), true) || in_array($ref, $params, true)) continue;
				$params[] = $ref;
				$spec['paths'][$path][$method]['parameters'] = $params;
			}
		}
		return $spec;
	}

	/**
	 * Schemas every contributing module can reference
	 */
	protected function sharedSchemas(): array {
		return [
			'Error' => [
				'type'       => 'object',
				'required'   => ['success', 'message'],
				'properties' => [
					'success' => ['type' => 'boolean', 'const' => false],
					'message' => ['type' => 'string'],
				],
			],
			'ValidationError' => [
				'type'       => 'object',
				'required'   => ['success', 'message', 'errors'],
				'properties' => [
					'success' => ['type' => 'boolean', 'const' => false],
					'message' => ['type' => 'string'],
					'errors'  => [
						'type'                 => 'object',
						'description'          => 'Messages keyed by field path, e.g. "gallery.0.caption"',
						'additionalProperties' => ['type' => 'string'],
					],
				],
			],
		];
	}

	/**
	 * Merge a module's contribution into the spec
	 *
	 * Paths merge per method, components per name (first definition wins), tags by name,
	 * root security requirements are de-duplicated.
	 */
	protected function merge(array $spec, array $part): array {
		foreach ((array) ($part['paths'] ?? []) as $path => $operations) {
			foreach ((array) $operations as $method => $operation) {
				$spec['paths'][$path][$method] ??= $operation;
			}
		}
		foreach ((array) ($part['components'] ?? []) as $type => $items) {
			foreach ((array) $items as $name => $item) {
				$spec['components'][$type][$name] ??= $item;
			}
		}
		$tagNames = array_column($spec['tags'], 'name');
		foreach ((array) ($part['tags'] ?? []) as $tag) {
			if (isset($tag['name']) && !in_array($tag['name'], $tagNames, true)) {
				$spec['tags'][] = $tag;
				$tagNames[] = $tag['name'];
			}
		}
		foreach ((array) ($part['security'] ?? []) as $requirement) {
			$spec['security'] ??= [];
			if (!in_array($requirement, $spec['security'], false)) $spec['security'][] = $requirement;
		}
		return $spec;
	}

	/**
	 * Last change to templates, fields or modules, used as the spec version
	 */
	protected function lastModified(): int {
		$database = $this->wire()->database;
		$time = 0;
		try {
			$time = (int) $database->query('SELECT UNIX_TIMESTAMP(MAX(modified)) FROM modules')->fetchColumn();
		} catch (\Throwable $e) {
			// modules table without "modified" column: fall back to now
		}
		return $time ?: time();
	}

	// ─────────────────────────────────────────────────────────────────
	// Output
	// ─────────────────────────────────────────────────────────────────

	/** JSON flags for the spec */
	const jsonFlags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR;

	protected function sendSpec(bool $website = false): void {
		$flags = self::jsonFlags;
		if ($this->wire()->input->get->bool('pretty')) $flags |= JSON_PRETTY_PRINT;
		try {
			$json = json_encode($website ? $this->getWebsiteSpec() : $this->getSpec(), $flags);
			$status = 200;
		} catch (\Throwable $e) {
			$this->wire()->log->error('OpenApi: ' . $e->getMessage());
			$json = '{"success":false,"message":"Server error"}';
			$status = 500;
		}
		while (ob_get_level()) ob_end_clean();
		http_response_code($status);
		header('Content-Type: application/json; charset=utf-8');
		header('Cache-Control: no-store');
		echo $json;
	}

	/**
	 * Docs page (views/scalar.php or views/swagger.php)
	 *
	 * The spec is embedded in the page, so it is shown only to visitors who may see it:
	 * logged in when "Require Login" includes OpenApi (the website spec: unless its path is
	 * public) or when API keys are required (a browser can't send one). "Try it" requests use
	 * the visitor's session.
	 */
	protected function sendUi(bool $website = false): void {
		/** @var Auth $auth */
		$auth   = $this->wire()->modules->get('Auth');
		$config = $this->wire()->config;
		$user   = $this->wire()->user;
		$title  = trim((string) $this->get('title')) ?: $config->httpHost . ' API';
		$path   = $website ? self::websitePath : self::urlPath;

		while (ob_get_level()) ob_end_clean();
		header('Content-Type: text/html; charset=utf-8');
		header('Cache-Control: no-store');
		header('X-Robots-Tag: noindex');

		$loginRequired = $auth->requiresLogin('OpenApi') && !($website && $auth->isPublicPath($path));
		if (($loginRequired || $auth->requiresApiKey()) && !$user->isLoggedin()) {
			http_response_code(401);
			echo $this->renderView('login.php', [
				'title'    => htmlspecialchars($title),
				'loginUrl' => htmlspecialchars($config->urls->admin . '?' . http_build_query(['redirect' => $path . 'ui/'])),
			]);
			return;
		}

		try {
			echo $this->docsPage($website ? $this->getWebsiteSpec() : $this->getSpec(), $website ? "$title: websites" : $title);
		} catch (\Throwable $e) {
			$this->wire()->log->error('OpenApi: ' . $e->getMessage());
			http_response_code(500);
			echo 'Server error';
		}
	}

	/**
	 * HTML of the docs page (the "Docs UI" setting) for a spec, e.g. Multisite's per-website
	 * spec. Who may see it is the caller's decision: the spec is embedded in the page.
	 *
	 * @param array|\stdClass $spec OpenAPI document
	 * @param string $title Page title (plain text)
	 * @throws \JsonException
	 */
	public function docsPage(array|\stdClass $spec, string $title): string {
		$user = $this->wire()->user;
		$ui   = self::docsUis[$this->get('docsUi')] ?? self::docsUis['scalar'];
		// JSON_HEX_* keep "</script>" and quotes inside strings from ending the script block
		$safe = self::jsonFlags | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
		$csrf = $user->isLoggedin() ? (string) $this->wire()->session->CSRF()->getTokenValue() : '';
		return $this->renderView($ui['view'], [
			'title'    => htmlspecialchars($title),
			'specJson' => json_encode($spec, $safe),
			'csrfJson' => json_encode($csrf, $safe),
			'version'  => $ui['version'],
		]);
	}

	/**
	 * Render a file from views/ with the given variables
	 */
	protected function renderView(string $file, array $vars): string {
		return $this->wire()->files->render(__DIR__ . "/views/$file", $vars, [
			'allowedPaths' => [__DIR__ . '/views/'],
		]);
	}

	// ─────────────────────────────────────────────────────────────────
	// Module config
	// ─────────────────────────────────────────────────────────────────

	public static function getModuleConfigInputfields(array $data): InputfieldWrapper {
		$data    = array_merge(self::getDefaultData(), $data);
		$modules = wire('modules');
		$wrap    = new InputfieldWrapper();

		$f = $modules->get('InputfieldMarkup');
		$f->label = 'Links';
		$root = rtrim(wire('config')->urls->root, '/');
		$f->value = "<p><a href='$root/api/openapi/ui/' target='_blank'>API docs</a> · "
			. "<a href='$root/api/openapi/?pretty=1' target='_blank'>OpenAPI spec (JSON)</a></p>"
			. "<p><a href='$root/api/openapi/website/ui/' target='_blank'>Website API docs</a> · "
			. "<a href='$root/api/openapi/website/?pretty=1' target='_blank'>Website API spec (JSON)</a> "
			. '(public; one per website with its own types: /api/{website}/openapi/)</p>'
			. '<p>Who may view the full spec is set in Modules → Auth → Require Login (OpenAPI).</p>';
		$wrap->add($f);

		$f = $modules->get('InputfieldRadios');
		$f->attr('name', 'docsUi');
		$f->label = 'Docs UI';
		$f->description = 'Interactive docs at /api/openapi/ui/, loaded from cdn.jsdelivr.net.';
		$f->notes = 'Scalar renders unions (page templates) and nullable values best and shows code samples. Telemetry is turned off for both.';
		foreach (self::docsUis as $key => $ui) $f->addOption($key, "{$ui['label']} {$ui['version']}");
		$f->optionColumns = 1;
		$f->value = isset(self::docsUis[$data['docsUi']]) ? $data['docsUi'] : 'scalar';
		$wrap->add($f);

		$f = $modules->get('InputfieldText');
		$f->attr('name', 'title');
		$f->label = 'API title';
		$f->notes = 'Default: "{host} API"';
		$f->value = $data['title'];
		$wrap->add($f);

		$f = $modules->get('InputfieldTextarea');
		$f->attr('name', 'description');
		$f->label = 'API description';
		$f->description = 'Shown at the top of the docs. Markdown is supported.';
		$f->value = $data['description'];
		$f->rows = 4;
		$wrap->add($f);

		return $wrap;
	}
}
