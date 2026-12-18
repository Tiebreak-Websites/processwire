<?php namespace ProcessWire;

/**
 * The blocks of a page (see site/AGENTS.md, "Blocks")
 *
 * A blocks page (template `blocks-page`) holds its blocks in its `json_data`, their files in its
 * own `images` and `files` (as a global or a custom page):
 *
 * ~~~~~
 * { "blocks": [
 *   { "id": 1180, "type": "hero", "published": true, "languages": [], "data": { "headline": { "default": "Hi" } } }
 * ] }
 * ~~~~~
 *
 * - id: a positive integer, unique on the page and stable across saves (front-end keys,
 *   revisions, the CMS). Blocks without one get the next free number when the page is saved.
 * - type: the name of a block type of the page's website (a `block` page under its `blocks/`;
 *   a block type pages use can't be renamed). Unknown types are refused on save.
 * - published: false leaves the block out of the public API (editors still see it).
 * - languages: names of the website's languages the block shows in; none = all.
 * - data: the values, by the block type's schema (BlockSchema's value format); image and file
 *   values are basenames of the page's `images` / `files`.
 *
 * Checked and stored normalized on every save (Websites::checkBlocksPage()). An empty list is
 * stored as an empty json_data.
 *
 */
class PageBlocks {

	/** The page template whose json_data holds blocks */
	const template = 'blocks-page';

	/** Does the page hold blocks in its json_data? */
	public static function isBlocksPage(Page $page): bool {
		return $page->template && $page->template->name === self::template;
	}

	/**
	 * The blocks of a json_data value, as stored: [ { id, type, published, languages, data } ]
	 * ([] when empty or unreadable)
	 */
	public static function decode(string $json): array {
		$json = trim($json);
		if($json === '') return [];
		$data = json_decode($json, true);
		$blocks = is_array($data) ? ($data['blocks'] ?? null) : null;
		return is_array($blocks) && array_is_list($blocks) ? array_values(array_filter($blocks, 'is_array')) : [];
	}

	/** The blocks of a page, as stored */
	public static function of(Page $page): array {
		return self::isBlocksPage($page) ? self::decode((string) $page->getUnformatted('json_data')) : [];
	}

	/**
	 * Blocks as json_data: '' for none; empty values and objects stay objects
	 *
	 * @param array $blocks [ { id, type, published, languages, data } ]
	 */
	public static function encode(array $blocks): string {
		if(!count($blocks)) return '';
		$out = [];
		foreach(array_values($blocks) as $block) {
			$data = $block['data'] ?? [];
			$out[] = [
				'id' => (int) ($block['id'] ?? 0),
				'type' => (string) ($block['type'] ?? ''),
				'published' => ($block['published'] ?? true) !== false,
				'languages' => array_values($block['languages'] ?? []),
				'data' => is_array($data) && count($data) ? $data : new \stdClass(),
			];
		}
		return json_encode(['blocks' => $out], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
	}

	/**
	 * The block types of a website by name: their `block` pages (unpublished too, not in the trash)
	 *
	 * @param WebsitePage $website
	 * @return array<string, Page>
	 */
	public static function types(WebsitePage $website): array {
		$container = $website->container('blocks');
		$out = [];
		if($container->id) foreach($container->children('template=block, include=all') as $type) $out[$type->name] = $type;
		return $out;
	}

	/** The next id for a new block among these blocks */
	public static function nextId(array $blocks): int {
		$max = 0;
		foreach($blocks as $block) $max = max($max, (int) ($block['id'] ?? 0));
		return $max + 1;
	}
}
