<?php namespace ProcessWire;

require_once __DIR__ . '/CollectionFields.php';

/**
 * CollectionBuilder
 *
 * Builds the collections of the headless multisite CMS from the CMS app: a collection page
 * under a website's `collections/`, its own item template (allowed only under `collection`
 * pages) and that template's fields, existing ones from the shared field library or new ones
 * of the block builder's kinds. Everything it makes is ordinary ProcessWire schema, shown and
 * editable in the admin too.
 *
 *   CollectionBuilder.module.php   collections(), collection(), create(), update(), delete()
 *   CollectionFields.php           template fields ↔ field definitions (format, rules)
 *   api/                           /api/collection-builder/… (developers only)
 *
 * Developers only: superusers with the developer role (it creates templates and fields,
 * which all websites share).
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class CollectionBuilder extends WireData implements Module {

	/** Role that may build collections, together with superuser */
	const role = 'developer';

	/** Template names: as ProcessWire allows, lowercase */
	const templateNamePattern = '/^[a-z][a-z0-9_-]{0,63}$/';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Collection builder',
			'version' => 100,
			'summary' => 'Build collections (item template and fields) of the CMS websites from the CMS app',
			'author' => 'Ivan Milincic',
			'icon' => 'database',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'JsonApi', 'Validation'],
		];
	}

	/**
	 * May the user build collections? Superusers with the developer role
	 */
	public function canBuild(?User $user = null): bool {
		$user ??= $this->wire()->user;
		return $user->isSuperuser() && $user->hasRole(self::role);
	}

	/**
	 * The fields helper (definitions ↔ fields)
	 */
	public function fields(): CollectionFields {
		return $this->wire(new CollectionFields());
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
	 * A collection by ID
	 *
	 * @throws Wire404Exception
	 */
	public function getCollection(int $id): CollectionPage {
		$collection = $this->wire()->pages->get("id=$id, template=collection, include=all");
		if(!$collection instanceof CollectionPage || !$collection->id) throw new Wire404Exception('Unknown collection');
		return $collection;
	}

	/**
	 * The collections of a website, in order
	 *
	 * @param WebsitePage $website
	 * @return array[] { id, name, title, published, itemTemplate, items, fields }
	 *
	 */
	public function collections(WebsitePage $website): array {
		$out = [];
		foreach($website->container('collections')->children('template=collection, include=all') as $collection) {
			/** @var CollectionPage $collection */
			$template = $collection->itemTemplate();
			$fields = 0;
			if($template) {
				foreach($template->fieldgroup as $field) {
					if(!$field->type instanceof FieldtypeFieldsetClose) $fields++;
				}
			}
			$out[] = [
				'id' => $collection->id,
				'name' => $collection->name,
				'title' => (string) $collection->getUnformatted('title'),
				'published' => !$collection->isUnpublished(),
				'itemTemplate' => $template?->name,
				'items' => $collection->numChildren('include=all'),
				'fields' => $fields,
			];
		}
		return $out;
	}

	/**
	 * One collection with its item template's fields as definitions
	 *
	 * @param CollectionPage $collection
	 * @return array { id, name, title, published, website, itemTemplate, itemLabel, items, columns, sharedTemplate, fields }
	 *
	 */
	public function collection(CollectionPage $collection): array {
		$template = $collection->itemTemplate();
		$website = Websites::instance()->websiteOf($collection);
		$others = [];
		if($template) {
			foreach($this->wire()->pages->find("template=collection, templates=$template->name, id!=$collection->id, include=all") as $other) {
				$others[] = Websites::instance()->websiteOf($other)?->name . '/' . $other->name;
			}
		}
		return [
			'id' => $collection->id,
			'name' => $collection->name,
			'title' => (string) $collection->getUnformatted('title'),
			'published' => !$collection->isUnpublished(),
			'website' => $website?->name,
			'itemTemplate' => $template?->name,
			// The item template's label: what one item is called ("New FAQ item")
			'itemLabel' => $template ? (string) $template->label : '',
			'items' => $collection->numChildren('include=all'),
			'columns' => $collection->columnNames(),
			// Other collections with the same item template: changing its fields changes theirs
			'sharedTemplate' => $others,
			'fields' => $template ? $this->fields()->read($template) : [],
		];
	}

	/**
	 * Item templates a new collection can use: templates tagged "collections"
	 * (Websites::itemTemplateTag), in the admin or by this builder
	 *
	 * Reusing one keeps the shared schema small: with hundreds of websites, a template per
	 * collection would make every request slower (ProcessWire loads all templates).
	 *
	 * @return array[] { name, label, fields: number of fields, usedBy: ["website/collection"] }
	 *
	 */
	public function templates(): array {
		$pages = $this->wire()->pages;
		// Collections by item template, with their website's name: three queries, however many
		$collections = $pages->findRaw('template=collection, templates!=, include=all', ['name', 'templates', 'parent_id']);
		$containers = [];
		$parentIds = array_unique(array_map(fn($c) => (int) $c['parent_id'], $collections));
		if(count($parentIds)) $containers = $pages->findRaw('id=' . implode('|', $parentIds) . ', include=all', ['parent_id']);
		$websites = [];
		$websiteIds = array_unique(array_map(fn($c) => (int) $c['parent_id'], $containers));
		if(count($websiteIds)) $websites = $pages->findRaw('id=' . implode('|', $websiteIds) . ', include=all', 'name');
		$usedBy = [];
		foreach($collections as $c) {
			$website = $websites[$containers[(int) $c['parent_id']]['parent_id'] ?? 0] ?? '?';
			$names = Websites::splitNames((string) $c['templates']);
			if(count($names)) $usedBy[$names[0]][] = "$website/{$c['name']}";
		}

		$out = [];
		foreach(Websites::instance()->itemTemplates() as $name => $label) {
			$template = $this->wire()->templates->get($name);
			$fields = 0;
			foreach($template->fieldgroup as $field) {
				if(!$field->type instanceof FieldtypeFieldsetClose) $fields++;
			}
			$used = $usedBy[$name] ?? [];
			sort($used);
			$out[] = ['name' => $name, 'label' => $label, 'fields' => $fields, 'usedBy' => $used];
		}
		return $out;
	}

	/**
	 * Create a collection (title only; fields come next) with its own, new item template, or
	 * with an existing item template (shared with the collections using it)
	 *
	 * @param WebsitePage $website
	 * @param string $title
	 * @param string $name Page name: its API path /api/{website}/collections/{name}/
	 * @param string $itemTemplate Name of the new item template, or of an existing one (templates())
	 * @param string $itemLabel Label of a new item template, the name of one item ("FAQ item"); default "{title} item"
	 * @param bool $existing Use the existing item template $itemTemplate instead of creating it
	 * @return CollectionPage
	 * @throws WebsiteRuleException With errors keyed by input name
	 *
	 */
	public function create(WebsitePage $website, string $title, string $name, string $itemTemplate, string $itemLabel = '', bool $existing = false): CollectionPage {
		$sanitizer = $this->wire()->sanitizer;
		$templates = $this->wire()->templates;
		$container = $website->container('collections');
		if(!$container->id) throw new WebsiteRuleException('The website has no collections container', ['website' => 'Has no collections']);

		$errors = [];
		$title = trim($title);
		if($title === '') $errors['title'] = 'Required';
		$name = $sanitizer->pageName($name ?: $title, true);
		if($name === '') $errors['name'] = 'Required';
		else if($container->child("name=$name, include=all")->id) $errors['name'] = "A collection named \"$name\" exists";
		if($existing) {
			if(!array_key_exists($itemTemplate, Websites::instance()->itemTemplates())) {
				$tag = Websites::itemTemplateTag;
				$errors['itemTemplate'] = "\"$itemTemplate\" is not an item template (templates tagged \"$tag\")";
			}
		} else if(!preg_match(self::templateNamePattern, $itemTemplate)) {
			$errors['itemTemplate'] = 'Lowercase letters, digits, - and _, starting with a letter';
		} else if($templates->get($itemTemplate) || $this->wire()->fieldgroups->get($itemTemplate)) {
			$errors['itemTemplate'] = "A template named \"$itemTemplate\" exists: choose another name";
		} else if(str_starts_with($itemTemplate, 'repeater_') || str_starts_with($itemTemplate, 'field-')) {
			$errors['itemTemplate'] = 'This name is reserved by ProcessWire';
		}
		if($errors) throw new WebsiteRuleException('Check the collection', $errors);

		if($existing) {
			$collection = $this->wire()->pages->newPage(['template' => 'collection', 'parent' => $container, 'name' => $name]);
			$collection->title = $title;
			$collection->set('templates', $itemTemplate);
			$collection->save();
			return $collection;
		}

		// The item template: title, only under collection pages, no children
		$fieldgroup = $this->wire(new Fieldgroup());
		$fieldgroup->name = $itemTemplate;
		$fieldgroup->add($this->wire()->fields->get('title'));
		$fieldgroup->save();
		$template = $this->wire(new Template());
		$template->name = $itemTemplate;
		$template->label = trim($itemLabel) ?: "$title item";
		$template->fieldgroup = $fieldgroup;
		$template->parentTemplates = [$templates->get('collection')->id];
		$template->noChildren = 1;
		$template->tags = Websites::itemTemplateTag;
		$template->save();

		$collection = $this->wire()->pages->newPage(['template' => 'collection', 'parent' => $container, 'name' => $name]);
		$collection->title = $title;
		$collection->set('templates', $template->name);
		try {
			$collection->save();
		} catch(\Throwable $e) {
			$templates->delete($template);
			$this->wire()->fieldgroups->delete($fieldgroup);
			throw $e;
		}
		return $collection;
	}

	/**
	 * Change a collection: title, table columns, item fields
	 *
	 * @param CollectionPage $collection
	 * @param array $data { title?, itemLabel?, columns?: string[], fields?: definitions (CollectionFields) }
	 * @throws WebsiteRuleException With errors keyed by input path ("fields.2.name")
	 *
	 */
	public function update(CollectionPage $collection, array $data): void {
		$template = $collection->itemTemplate();
		$fields = $this->fields();
		$errors = [];
		if(array_key_exists('title', $data) && trim((string) $data['title']) === '') $errors['title'] = 'Required';
		if(array_key_exists('itemLabel', $data) && trim((string) $data['itemLabel']) === '') $errors['itemLabel'] = 'Required';
		if(array_key_exists('fields', $data)) {
			if(!$template) $errors['fields'] = 'The collection has no item template';
			else if(!is_array($data['fields'])) $errors['fields'] = 'Must be a list of field definitions';
			else $errors += $fields->check($data['fields'], $template);
		}
		if($errors) throw new WebsiteRuleException('Check the highlighted fields', $errors);

		if($template && is_array($data['fields'] ?? null)) $fields->apply($template, $data['fields']);
		if($template && array_key_exists('itemLabel', $data) && trim((string) $data['itemLabel']) !== $template->label) {
			$template->label = trim((string) $data['itemLabel']);
			$template->save();
		}

		$collection->of(false);
		if(array_key_exists('title', $data)) $collection->title = trim((string) $data['title']);
		if(array_key_exists('columns', $data) || array_key_exists('fields', $data)) {
			// Columns: fields of the item template (and the dates), in the order given
			$columns = array_key_exists('columns', $data) ? (array) $data['columns'] : $collection->columnNames();
			$allowed = ['created' => true, 'modified' => true];
			if($template) foreach($template->fieldgroup as $f) $allowed[$f->name] = true;
			$columns = array_values(array_unique(array_filter(array_map('strval', $columns), fn($c) => isset($allowed[$c]))));
			$collection->set('columns', implode(' ', $columns));
		}
		$collection->save();
	}

	/**
	 * Delete an empty collection and its item template (when no other page uses it and it isn't
	 * a core one, Websites::coreItemTemplates). Fields stay: they are the shared field library.
	 *
	 * @param CollectionPage $collection
	 * @throws WebsiteRuleException When it has items
	 *
	 */
	public function delete(CollectionPage $collection): void {
		$items = $collection->numChildren('include=all');
		if($items) throw new WebsiteRuleException("The collection has $items item" . ($items === 1 ? '' : 's') . ': delete them first', ['items' => 'Not empty']);
		$template = $collection->itemTemplate();
		$pages = $this->wire()->pages;
		$pages->delete($collection);
		if(!$template || in_array($template->name, Websites::coreItemTemplates, true)) return;
		$used = $pages->count("template=$template->name, include=all, check_access=0")
			+ $pages->count("template=collection, templates=$template->name, include=all, check_access=0");
		if($used) return;
		$fieldgroup = $template->fieldgroup;
		$this->wire()->templates->delete($template);
		if(!$fieldgroup) return;
		foreach($this->wire()->templates as $t) if($t->fieldgroup && $t->fieldgroup->id === $fieldgroup->id) return;
		$this->wire()->fieldgroups->delete($fieldgroup);
	}
}
