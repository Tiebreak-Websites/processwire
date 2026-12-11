<?php namespace ProcessWire;

/**
 * BlocksBuilder
 *
 * Builds the block types of the headless multisite CMS from the CMS app's block builder: a
 * `block` page under a website's `blocks/` with its schema in `json_data`
 * (site/classes/BlockSchema.php, which checks every save). Block types are content, not
 * ProcessWire schema, but their fields decide what every block of every page holds, so
 * only developers build them.
 *
 *   BlocksBuilder.module.php   types(), type(), create(), update(), delete()
 *   api/                       /api/blocks-builder/… (developers only)
 *
 * Developers only: superusers with the developer role. Website users can't add, edit or
 * delete block types anywhere (Websites::superuserOnlyTemplates); editors read them to add
 * blocks to pages.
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
			'summary' => 'Build the block types of the CMS websites from the CMS app',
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
			$schema = BlockSchema::parseSchema((string) $type->getUnformatted('json_data'));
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
		$type->set('json_data', json_encode(['fields' => []]));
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
			$type->set('json_data', json_encode(['fields' => array_values($data['fields'])], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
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
}
