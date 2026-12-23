<?php namespace ProcessWire;

/**
 * BlocksBuilder
 *
 * Builds the block types, the globals, the collections and the custom pages' fields of the
 * headless multisite CMS from the CMS app's builders:
 *
 * - a block type: a `block` page under a website's `blocks/` with its schema in `json_schema`
 * - a global: a `global` page under a website's `globals/` with its schema in `json_schema`
 *   (its values, edited by website users, are in its `json_data`)
 * - a collection: a `collection` page under a website's `collections/` with its items' fields in
 *   `json_schema` (CollectionPage); each item (`collection_item`) holds its values in its `json_data`
 * - a custom page: a `custom-page` page under a website's `pages/` with its schema in
 *   `json_schema` (its values in its `json_data`, as a global's). Website users create and
 *   edit custom pages; developers build their fields here, or copy another one's.
 *
 * Schemas use the block schema's format (site/modules/Multisite/classes/BlockSchema.php, which checks every save).
 * They are content, not ProcessWire schema, but they decide what blocks, globals and items hold, so
 * only developers build them.
 *
 *   BlocksBuilder.module.php   types(), type(), create(), update(), delete();
 *                              globals(), global(), createGlobal(), updateGlobal(), deleteGlobal();
 *                              collections(), collectionInfo(), createCollection(), updateCollection(), deleteCollection();
 *                              customPages(), getCustomPage(), updateCustomPage()
 *   api/                       /api/blocks-builder/… (developers only)
 *
 * Developers only: superusers with the developer role. Nobody else can add, edit or
 * delete block types anywhere (Websites::developerOnlyTemplates), nor add, delete, rename or
 * change the schema of globals and collections (Websites::developerStructureTemplates) or custom pages
 * (Websites::developerTemplateFields); editors read block types to add blocks to pages and
 * fill in the values of globals, collection items and custom pages.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class BlocksBuilder extends WireData implements Module {

	/** Role that may build block types, together with superuser */
	const role = 'developer';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Blocks builder',
			'version' => 100,
			'summary' => 'Build the block types, globals, collections and custom pages\' fields of the CMS websites from the CMS app',
			'author' => 'Ivan Milincic',
			'icon' => 'cube',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'JsonApi', 'Validation'],
		];
	}

	/**
	 * May the user build block types? Superusers with the developer role
	 */
	public function canBuild(?User $user = null): bool {
		$user ??= $this->wire()->user;
		return $user->isSuperuser() && $user->hasRole(self::role);
	}

	/**
	 * A website by name
	 *
	 * @throws Wire404Exception
	 */
	public function website(string $name): WebsitePage {
		$website = $this->wire()->pages->get('parent=1, template=website, include=all, name=' . $this->wire()->sanitizer->pageName($name));
		if(!$website instanceof WebsitePage || !$website->id) throw new Wire404Exception('Unknown website');
		return $website;
	}

	/**
	 * A block type by ID
	 *
	 * @throws Wire404Exception
	 */
	public function getType(int $id): Page {
		$type = $this->wire()->pages->get("id=$id, template=block, include=all");
		if(!$type->id || $type->isTrash()) throw new Wire404Exception('Unknown block type');
		return $type;
	}

	/**
	 * The block types of a website, in order
	 *
	 * @param WebsitePage $website
	 * @return array[] type() of each
	 *
	 */
	public function types(WebsitePage $website): array {
		$out = [];
		$types = $website->container('blocks')->children('template=block, include=all');
		$usage = Websites::instance()->blockUsage($types->explode('id'));
		foreach($types as $type) $out[] = $this->type($type, $usage[$type->id]);
		return $out;
	}

	/**
	 * One block type
	 *
	 * @param Page $type
	 * @param int|null $usage Its usage when known (see types()), otherwise counted
	 * @return array { id, name, title, published, website, usage, schema: { fields } }
	 *
	 */
	public function type(Page $type, ?int $usage = null): array {
		$schema = ['fields' => []];
		try {
			$schema = BlockSchema::parseSchema((string) $type->getUnformatted('json_schema'));
		} catch(WebsiteRuleException) {
			// An invalid stored schema shows as empty; saving replaces it
		}
		return [
			'id' => $type->id,
			'name' => $type->name,
			'title' => (string) $type->getUnformatted('title'),
			'published' => !$type->isUnpublished(),
			'website' => Websites::instance()->websiteOf($type)?->name,
			'usage' => $usage ?? $this->usage($type),
			'schema' => $schema,
		];
	}

	/**
	 * Blocks on pages that use a type (also unpublished ones and in the trash)
	 */
	public function usage(Page $type): int {
		return Websites::instance()->blockUsage([$type->id])[$type->id] ?? 0;
	}

	/**
	 * Create a block type without fields
	 *
	 * @param WebsitePage $website
	 * @param string $title
	 * @param string $name Page name: its type name in the API (default: from the title)
	 * @return Page
	 * @throws WebsiteRuleException With errors keyed by input name
	 *
	 */
	public function create(WebsitePage $website, string $title, string $name = ''): Page {
		$container = $website->container('blocks');
		if(!$container->id) throw new WebsiteRuleException('The website has no blocks container', ['website' => 'Has no blocks']);
		$errors = [];
		$title = trim($title);
		if($title === '') $errors['title'] = 'Required';
		$name = $this->wire()->sanitizer->pageName($name ?: $title, true);
		if($name === '') $errors['name'] = 'Required';
		else if($container->child("name=$name, include=all")->id) $errors['name'] = "A block type named \"$name\" exists";
		if($errors) throw new WebsiteRuleException('Check the block type', $errors);

		$type = $this->wire()->pages->newPage(['template' => 'block', 'parent' => $container, 'name' => $name]);
		$type->title = $title;
		$type->set('json_schema', json_encode(['fields' => []]));
		$type->save();
		return $type;
	}

	/**
	 * Change a block type: title, fields (its whole schema)
	 *
	 * @param Page $type
	 * @param array $data { title?, fields?: block field definitions (BlockSchema) }
	 * @throws WebsiteRuleException With errors keyed by input path ("fields.2.kind")
	 *
	 */
	public function update(Page $type, array $data): void {
		if(array_key_exists('title', $data) && trim((string) $data['title']) === '') {
			throw new WebsiteRuleException('Check the block type', ['title' => 'Required']);
		}
		$type->of(false);
		if(array_key_exists('title', $data)) $type->title = trim((string) $data['title']);
		if(array_key_exists('fields', $data)) {
			if(!is_array($data['fields'])) throw new WebsiteRuleException('Check the fields', ['fields' => 'Must be a list of field definitions']);
			// Checked and normalized on save (Websites::checkBlockType → BlockSchema::parseSchema)
			$type->set('json_schema', json_encode(['fields' => array_values($data['fields'])], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		}
		$type->save();
	}

	/**
	 * Move an unused block type to the trash
	 *
	 * @param Page $type
	 * @throws WebsiteRuleException When blocks on pages use it
	 *
	 */
	public function delete(Page $type): void {
		$used = $this->usage($type);
		if($used) throw new WebsiteRuleException("$used block" . ($used === 1 ? '' : 's') . ' on pages use this type', ['usage' => 'In use']);
		$this->wire()->pages->trash($type);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Globals                                                                            */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A global by ID
	 *
	 * @throws Wire404Exception
	 */
	public function getGlobal(int $id): Page {
		$global = $this->wire()->pages->get("id=$id, template=global, include=all");
		if(!$global->id || $global->isTrash()) throw new Wire404Exception('Unknown global');
		return $global;
	}

	/**
	 * The globals of a website, in order
	 *
	 * @param WebsitePage $website
	 * @return array[] globalInfo() of each
	 *
	 */
	public function globals(WebsitePage $website): array {
		$out = [];
		foreach($website->container('globals')->children('template=global, include=all') as $global) $out[] = $this->globalInfo($global);
		return $out;
	}

	/**
	 * One global
	 *
	 * @param Page $global
	 * @return array { id, name, title, published, hidden, website, filled, schema: { fields } }
	 *   `filled`: names of the fields that have a value (renaming them would lose it)
	 *
	 */
	public function globalInfo(Page $global): array {
		return $this->schemaInfo($global);
	}

	/**
	 * A page with its own schema (global, custom page)
	 *
	 * @param Page $page
	 * @return array { id, name, title, published, hidden, website, filled, schema: { fields } }
	 *   `filled`: names of the fields that have a value (renaming them would lose it)
	 *
	 */
	protected function schemaInfo(Page $page): array {
		$schema = ['fields' => []];
		try {
			$schema = BlockSchema::parseSchema((string) $page->getUnformatted('json_schema'));
		} catch(WebsiteRuleException) {
			// An invalid stored schema shows as empty; saving replaces it
		}
		$values = json_decode((string) $page->getUnformatted('json_data'), true);
		return [
			'id' => $page->id,
			'name' => $page->name,
			'title' => (string) $page->getUnformatted('title'),
			'published' => !$page->isUnpublished(),
			'hidden' => $page->isHidden(),
			'website' => Websites::instance()->websiteOf($page)?->name,
			'filled' => is_array($values) && !array_is_list($values) ? array_keys($values) : [],
			'schema' => $schema,
		];
	}

	/**
	 * Create a global without fields
	 *
	 * @param WebsitePage $website
	 * @param string $title
	 * @param string $name Page name: its name in the API (default: from the title)
	 * @return Page
	 * @throws WebsiteRuleException With errors keyed by input name
	 *
	 */
	public function createGlobal(WebsitePage $website, string $title, string $name = ''): Page {
		$container = $website->container('globals');
		if(!$container->id) throw new WebsiteRuleException('The website has no globals container', ['website' => 'Has no globals']);
		$errors = [];
		$title = trim($title);
		if($title === '') $errors['title'] = 'Required';
		$name = $this->wire()->sanitizer->pageName($name ?: $title, true);
		if($name === '') $errors['name'] = 'Required';
		else if($container->child("name=$name, include=all")->id) $errors['name'] = "A global named \"$name\" exists";
		if($errors) throw new WebsiteRuleException('Check the global', $errors);

		$global = $this->wire()->pages->newPage(['template' => 'global', 'parent' => $container, 'name' => $name]);
		$global->title = $title;
		$global->set('json_schema', json_encode(['fields' => []]));
		$global->save();
		return $global;
	}

	/**
	 * Change a global: title, name, fields (its whole schema). Its values stay: values of
	 * removed fields disappear from the API at once and from json_data on the next save of
	 * the values.
	 *
	 * @param Page $global
	 * @param array $data { title?, name?, fields?: block field definitions (BlockSchema) }
	 * @throws WebsiteRuleException With errors keyed by input path ("fields.2.kind")
	 *
	 */
	public function updateGlobal(Page $global, array $data): void {
		$errors = [];
		if(array_key_exists('title', $data) && trim((string) $data['title']) === '') $errors['title'] = 'Required';
		if(array_key_exists('name', $data)) {
			$name = $this->wire()->sanitizer->pageName((string) $data['name'], true);
			if($name === '') $errors['name'] = 'Required';
			else if($name !== $global->name && $global->parent->child("name=$name, include=all")->id) $errors['name'] = "A global named \"$name\" exists";
		}
		if(array_key_exists('fields', $data) && !is_array($data['fields'])) $errors['fields'] = 'Must be a list of field definitions';
		if($errors) throw new WebsiteRuleException('Check the global', $errors);

		$global->of(false);
		if(array_key_exists('title', $data)) $global->title = trim((string) $data['title']);
		if(isset($name)) $global->name = $name;
		$this->saveSchema($global, $data);
	}

	/**
	 * Save a page with its own schema (global, collection, custom page): `fields` (if given)
	 * become its whole schema
	 *
	 * @param Page $page
	 * @param array $data { fields?: block field definitions }
	 * @param array $labels Other keys of the schema (a collection's CollectionPage::schemaLabels)
	 * @throws WebsiteRuleException With errors keyed by input path ("fields.2.kind")
	 *
	 */
	protected function saveSchema(Page $page, array $data, array $labels = []): void {
		if(array_key_exists('fields', $data)) {
			$page->set('json_schema', json_encode(['fields' => array_values($data['fields'])] + $labels, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
		}
		try {
			// Checked and normalized on save (Websites::checkSchemaValues, checkCollection → BlockSchema::parseSchema)
			$page->save();
		} catch(WebsiteRuleException $e) {
			// Schema errors as the builder's input paths: "json_schema.fields.2.kind" → "fields.2.kind"
			$errors = [];
			foreach($e->errors as $key => $message) $errors[str_starts_with($key, 'json_schema.') ? substr($key, 12) : $key] = $message;
			throw new WebsiteRuleException($e->getMessage(), $errors);
		}
	}

	/**
	 * Move a global to the trash (front ends asking for it get a 404)
	 *
	 * @param Page $global
	 *
	 */
	public function deleteGlobal(Page $global): void {
		$this->wire()->pages->trash($global);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Collections                                                                        */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A collection by ID
	 *
	 * @throws Wire404Exception
	 */
	public function getCollection(int $id): CollectionPage {
		$collection = $this->wire()->pages->get("id=$id, template=collection, include=all");
		if(!$collection instanceof CollectionPage || !$collection->id || $collection->isTrash()) throw new Wire404Exception('Unknown collection');
		return $collection;
	}

	/**
	 * The collections of a website in order, or every website's (to copy fields from)
	 *
	 * @param WebsitePage|null $website
	 * @return array[] collectionInfo() of each, without `filled`
	 *
	 */
	public function collections(?WebsitePage $website = null): array {
		$found = $website
			? $website->container('collections')->children('template=collection, include=all')
			: $this->wire()->pages->find('template=collection, include=all, sort=path');
		$out = [];
		foreach($found as $collection) if(!$collection->isTrash()) $out[] = $this->collectionInfo($collection, false);
		return $out;
	}

	/**
	 * One collection
	 *
	 * @param CollectionPage $collection
	 * @param bool $withFilled Find the fields with values, in every item
	 * @return array { id, name, title, published, hidden, website, items, itemLabel, titleLabel, columns, filled?, schema: { fields } }
	 *   `items`: how many it has; `filled`: names of the fields that have a value in an item
	 *   (renaming them would lose it)
	 *
	 */
	public function collectionInfo(CollectionPage $collection, bool $withFilled = true): array {
		$schema = $collection->schema();
		$info = [
			'id' => $collection->id,
			'name' => $collection->name,
			'title' => (string) $collection->getUnformatted('title'),
			'published' => !$collection->isUnpublished(),
			'hidden' => $collection->isHidden(),
			'website' => Websites::instance()->websiteOf($collection)?->name,
			'items' => $collection->numChildren('include=all'),
			'itemLabel' => $schema['itemLabel'] ?? '',
			'titleLabel' => $schema['titleLabel'] ?? '',
			'columns' => $collection->columnNames(),
			'schema' => ['fields' => $schema['fields']],
		];
		if($withFilled) {
			$filled = [];
			foreach(Websites::instance()->itemData($collection) as $values) $filled += $values;
			$info['filled'] = array_keys($filled);
		}
		return $info;
	}

	/**
	 * Create a collection
	 *
	 * @param WebsitePage $website
	 * @param string $title
	 * @param string $name Page name: its name in the API (default: from the title)
	 * @param array $data { itemLabel?, titleLabel?, columns?, fields? } as updateCollection()
	 * @return CollectionPage
	 * @throws WebsiteRuleException With errors keyed by input name
	 *
	 */
	public function createCollection(WebsitePage $website, string $title, string $name = '', array $data = []): CollectionPage {
		$container = $website->container('collections');
		if(!$container->id) throw new WebsiteRuleException('The website has no collections container', ['website' => 'Has no collections']);
		$errors = [];
		$title = trim($title);
		if($title === '') $errors['title'] = 'Required';
		$name = $this->wire()->sanitizer->pageName($name ?: $title, true);
		if($name === '') $errors['name'] = 'Required';
		else if($container->child("name=$name, include=all")->id) $errors['name'] = "A collection named \"$name\" exists";
		if($errors) throw new WebsiteRuleException('Check the collection', $errors);

		/** @var CollectionPage $collection */
		$collection = $this->wire()->pages->newPage(['template' => 'collection', 'parent' => $container, 'name' => $name]);
		$this->updateCollection($collection, ['title' => $title] + $data + ['fields' => []]);
		return $collection;
	}

	/**
	 * Change a collection: title, labels, table columns, its items' fields (the whole schema).
	 * The items' values stay: values of removed fields disappear from the API at once and from
	 * an item's json_data on its next save.
	 *
	 * @param CollectionPage $collection
	 * @param array $data { title?, itemLabel?, titleLabel?, columns?: string[], fields?: field definitions (BlockSchema) }
	 * @throws WebsiteRuleException With errors keyed by input path ("fields.2.kind")
	 *
	 */
	public function updateCollection(CollectionPage $collection, array $data): void {
		$errors = [];
		if(array_key_exists('title', $data) && trim((string) $data['title']) === '') $errors['title'] = 'Required';
		if(array_key_exists('fields', $data) && !is_array($data['fields'])) $errors['fields'] = 'Must be a list of field definitions';
		if($errors) throw new WebsiteRuleException('Check the collection', $errors);

		$collection->of(false);
		if(array_key_exists('title', $data)) $collection->title = trim((string) $data['title']);
		if(array_key_exists('columns', $data)) $collection->set('columns', implode(' ', array_filter(array_map('strval', (array) $data['columns']), 'strlen')));
		$schema = $collection->schema();
		foreach(CollectionPage::schemaLabels as $key) if(array_key_exists($key, $data)) $schema[$key] = (string) $data[$key];
		$this->saveSchema($collection, ['fields' => $data['fields'] ?? $schema['fields']], $schema);
	}

	/**
	 * Move an empty collection to the trash
	 *
	 * @param CollectionPage $collection
	 * @throws WebsiteRuleException When it has items
	 *
	 */
	public function deleteCollection(CollectionPage $collection): void {
		$items = $collection->numChildren('include=all');
		if($items) throw new WebsiteRuleException("The collection has $items item" . ($items === 1 ? '' : 's') . ': delete them first', ['items' => 'Not empty']);
		$this->wire()->pages->trash($collection);
	}

	/* ---------------------------------------------------------------------------------- */
	/* Custom pages                                                                       */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A custom page by ID
	 *
	 * @throws Wire404Exception
	 */
	public function getCustomPage(int $id): Page {
		$page = $this->wire()->pages->get("id=$id, template=" . Websites::customPageTemplate . ', include=all');
		if(!$page->id || $page->isTrash()) throw new Wire404Exception('Unknown custom page');
		return $page;
	}

	/**
	 * The custom pages of a website, in page tree order: to copy fields from
	 *
	 * @param WebsitePage $website
	 * @return array[] customPageInfo() of each
	 *
	 */
	public function customPages(WebsitePage $website): array {
		$out = [];
		$container = $website->container('pages');
		if(!$container->id) return $out;
		$found = $this->wire()->pages->find("has_parent=$container->id, template=" . Websites::customPageTemplate . ', include=all, sort=path');
		foreach($found as $page) if(!$page->isTrash()) $out[] = $this->customPageInfo($page);
		return $out;
	}

	/**
	 * One custom page
	 *
	 * @param Page $page
	 * @return array { id, name, title, path, published, hidden, website, filled, schema: { fields } }
	 *   `path`: its path in the website ("/pricing/"); `filled`: names of the fields that have
	 *   a value (renaming them would lose it)
	 *
	 */
	public function customPageInfo(Page $page): array {
		$info = $this->schemaInfo($page);
		$container = Websites::instance()->websiteOf($page)?->container('pages');
		$path = $container && $container->id && str_starts_with($page->path, $container->path) ? '/' . substr($page->path, strlen($container->path)) : $page->path;
		return array_slice($info, 0, 3, true) + ['path' => $path] + $info;
	}

	/**
	 * Change a custom page's fields (its whole schema). Its values stay: values of removed
	 * fields disappear from the API at once and from json_data on the next save of the
	 * values. Title, name and the rest are the page's, edited as any page's.
	 *
	 * @param Page $page
	 * @param array $data { fields?: block field definitions (BlockSchema) }
	 * @throws WebsiteRuleException With errors keyed by input path ("fields.2.kind")
	 *
	 */
	public function updateCustomPage(Page $page, array $data): void {
		if(array_key_exists('fields', $data) && !is_array($data['fields'])) {
			throw new WebsiteRuleException('Check the page', ['fields' => 'Must be a list of field definitions']);
		}
		$page->of(false);
		$this->saveSchema($page, $data);
	}
}
