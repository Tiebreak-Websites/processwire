<?php namespace ProcessWire;

/**
 * WordPressScan: fetches everything the migration needs from one WordPress site
 *
 * Reads the tiebreak plugin's migration endpoints (field groups, languages, translations),
 * the pages and custom post type items in every language and status, the ACF options and the
 * menus in every language. Content only: nothing is downloaded (files are fetched when the
 * migration needs them).
 *
 * The result is one array, saved as scan.json in the website's work folder:
 *
 * ~~~~~
 * {
 *   url, fetched,
 *   languages: [{ code, default, … }], defaultLanguage: "en",
 *   fieldGroups: [...], optionsPages: [...], translations: { post_page: [...], … },
 *   types: { announcement: { rest_base, … } },
 *   pages: { en: [...], de: [...] },
 *   posts: { announcement: { en: [...], … } },
 *   options: { en: {...}, … },
 *   menus: { en: [...], … }
 * }
 * ~~~~~
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class WordPressScan extends Wire {

	/** WordPress's own post types that never become collections */
	const builtinTypes = ['page', 'attachment', 'nav_menu_item', 'wp_block', 'wp_template', 'wp_template_part',
		'wp_global_styles', 'wp_navigation', 'wp_font_family', 'wp_font_face'];

	/** Keys kept from each page or item */
	const itemKeys = ['id', 'date', 'date_gmt', 'modified', 'modified_gmt', 'slug', 'status', 'type', 'link', 'title', 'content', 'excerpt',
		'parent', 'menu_order', 'template', 'featured_media', 'acf'];

	protected WordPressClient $client;

	/** @var callable|null fn(string $message) */
	protected $log;

	public function __construct(WordPressClient $client, ?callable $log = null) {
		parent::__construct();
		$this->client = $client;
		$this->log = $log;
	}

	protected function log(string $message): void {
		if($this->log) ($this->log)($message);
	}

	/**
	 * Fetch everything
	 *
	 * @return array
	 * @throws WireException
	 */
	public function run(): array {
		$client = $this->client;
		$this->log('Languages, field groups, translations');
		$languages = $client->get('tiebreak/v1/migration/languages');
		if(!is_array($languages) || !count($languages)) throw new WireException('The site returned no languages (tiebreak/v1/migration/languages)');
		$default = null;
		foreach($languages as $language) if(!empty($language['default'])) $default = (string) $language['code'];
		$default ??= (string) $languages[0]['code'];
		$codes = array_map(fn($l) => (string) $l['code'], $languages);

		$groups = $client->get('tiebreak/v1/migration/field-groups');
		$translations = $client->get('tiebreak/v1/migration/translations');
		$types = $client->get('wp/v2/types');

		$scan = [
			'url' => $client->base(),
			'fetched' => date('c'),
			'languages' => $languages,
			'defaultLanguage' => $default,
			'fieldGroups' => $groups['field_groups'] ?? [],
			'optionsPages' => $groups['options_pages'] ?? [],
			'translations' => is_array($translations) ? $translations : [],
			'types' => [],
			'pages' => [],
			'posts' => [],
			'options' => [],
			'menus' => [],
		];

		// Post types with REST routes, except WordPress's own (posts are kept: a site may use them)
		foreach((array) $types as $name => $type) {
			if(in_array($name, self::builtinTypes, true) || empty($type['rest_base'])) continue;
			$scan['types'][$name] = [
				'name' => $name,
				'label' => (string) ($type['name'] ?? $name),
				'rest_base' => (string) $type['rest_base'],
				'hierarchical' => !empty($type['hierarchical']),
			];
		}

		foreach($codes as $code) {
			$this->log("Pages ($code)");
			$scan['pages'][$code] = $this->items('wp/v2/pages', $code);
			foreach($scan['types'] as $name => $type) {
				$this->log("$name ($code)");
				$scan['posts'][$name][$code] = $this->items("wp/v2/$type[rest_base]", $code);
			}
			$this->log("Options and menus ($code)");
			$scan['options'][$code] = $client->get('tiebreak/v1/options', ['lang' => $code]);
			$scan['menus'][$code] = $client->get('tiebreak/v2/menu/all', ['lang' => $code]);
		}
		return $scan;
	}

	/**
	 * The items of a list route in one language, every status, with only the keys we use
	 */
	protected function items(string $route, string $language): array {
		$items = $this->client->all($route, ['lang' => $language, 'status' => 'any', 'context' => 'view']);
		$out = [];
		foreach($items as $item) {
			if(!is_array($item)) continue;
			// Which language an item is in comes from the translations (WPML), not from this list
			$out[] = array_intersect_key($item, array_flip(self::itemKeys));
		}
		return $out;
	}
}
