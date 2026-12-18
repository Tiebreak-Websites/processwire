<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Shared by the page abilities (site/pages-*), the MCP tools for a website's pages, collection
 * items and menu items: find a website the user works on, a page of it, a page's values in the
 * form update_page takes back (blocks with their json_data as objects and their block type by
 * name), and JsonApi and structure-rule errors as ability errors. Every read and write goes
 * through JsonApi as the current user, so the website access hooks apply as in the CMS app.
 */
return new class {

	/** Sections of a website whose pages the tools reach: container name => what it holds */
	const sections = [
		'pages' => 'pages of the website (the page tree)',
		'collections' => 'collections and their items',
		'menus' => 'menus and their items',
	];

	/** The website by name, when the user may work on it (superusers: every website) */
	public function website(string $name): WebsitePage {
		$name = wire()->sanitizer->pageName($name);
		$website = $name !== '' ? wire()->pages->get("parent=1, template=website, name=$name, include=all") : null;
		if (!$website instanceof WebsitePage || !$website->id || $website->isTrash()) {
			throw new AbilityException("No website \"$name\". Use list_websites for the names.", 'not_found', 404, ['website' => 'Unknown website']);
		}
		$user = wire()->user;
		if (!$user->isSuperuser() && !Websites::instance()->hasWebsite($website, $user)) {
			throw new AbilityException("You don't work on \"$name\"", 'forbidden', 403, ['website' => 'Not one of your websites']);
		}
		return $website;
	}

	/** A section's container page (pages, collections, menus) */
	public function container(WebsitePage $website, string $section): Page {
		$container = $website->container($section);
		if (!$container->id) throw new AbilityException("The website has no $section", 'not_found', 404);
		return $container;
	}

	/**
	 * A page of the website, by ID, that the user may see: a page, collection, collection item,
	 * menu or menu item (not the website page, containers or block types)
	 */
	public function page(WebsitePage $website, int $id, string $key = 'page'): Page {
		$page = $id > 0 ? wire()->pages->get("id=$id, include=all") : null;
		$websites = Websites::instance();
		$ok = $page && $page->id && !$page->isTrash()
			&& $websites->websiteOf($page)?->id === $website->id
			&& in_array($websites->sectionOf($page), array_keys(self::sections), true)
			&& $page->parent->id !== $website->id // not a container itself
			&& ($page->viewable(false) || $page->editable());
		if (!$ok) throw new AbilityException("No page $id in \"$website->name\"", 'not_found', 404, [$key => 'Unknown page in this website']);
		return wire()->pages->getFresh($page->id);
	}

	/** A parent for new pages: a page of the website, or a section's container */
	public function parent(WebsitePage $website, ?int $id): Page {
		if (!$id) return $this->container($website, 'pages');
		foreach (array_keys(self::sections) as $section) {
			$container = $website->container($section);
			if ($container->id === $id) return $container;
		}
		return $this->page($website, $id, 'parent');
	}

	/** A page in lists: id, title, template, parent, path, status, children, modified, what the user may do */
	public function summary(array $item): array {
		return [
			'id' => $item['id'],
			'title' => $item['title'] ?? '',
			'name' => $item['name'],
			'template' => $item['template'],
			'parent' => $item['parentId'],
			'path' => $item['path'],
			'published' => $item['published'],
			'hidden' => $item['hidden'],
			'children' => $item['numChildren'] ?? 0,
			'modified' => $item['modified'] ?? null,
			'access' => $item['access'] ?? null,
		];
	}

	/**
	 * A page with all its values in the form update_page takes back (files and images left out),
	 * the descriptions of its fields, and the templates it may have as children
	 */
	public function data(Page $page): array {
		/** @var JsonApi $api */
		$api = wire()->modules->get('JsonApi');
		$values = $api->exportValues($page, ['file', 'image']);
		if (isset($values['blocks']) && is_array($values['blocks'])) $values['blocks'] = array_map([$this, 'blockOut'], $values['blocks']);
		// A custom page: its own values and schema as objects
		foreach (['json_data', 'json_schema'] as $name) {
			if (isset($values[$name]) && is_string($values[$name])) $values[$name] = json_decode($values[$name], true) ?: new \stdClass();
		}
		$websites = Websites::instance();
		$children = $websites->allowedChildTemplates($page);
		return [
			'id' => $page->id,
			'name' => $page->name,
			'template' => $page->template->name,
			'parent' => $page->parent->id,
			'path' => $page->path,
			'section' => $websites->sectionOf($page),
			'published' => !$page->isUnpublished(),
			'hidden' => $page->isHidden(),
			'modified' => date('c', $page->modified),
			'access' => ['edit' => $page->editable(), 'publish' => $page->publishable(), 'trash' => $page->trashable(), 'addChildren' => $page->addable()],
			'fields' => $values,
			'schema' => $this->schema($page->template),
			'childTemplates' => $children === null ? null : array_values($children),
		];
	}

	/** Descriptions of a template's fields: name, label, kind, required, multilanguage, description */
	public function schema(Template $template): array {
		/** @var JsonApi $api */
		$api = wire()->modules->get('JsonApi');
		$out = [];
		foreach ($template->fieldgroup as $field) {
			/** @var Field $field */
			if ($field->type instanceof FieldtypeFieldsetOpen || $field->type instanceof FieldtypeFieldsetClose) continue;
			$context = $template->fieldgroup->getFieldContext($field) ?: $field;
			$kind = $api->fieldKind($field);
			$item = [
				'name' => $field->name,
				'label' => (string) ($context->getLabel() ?: $field->name),
				'kind' => $kind,
				'required' => (bool) $context->required,
				'multilanguage' => $field->type instanceof FieldtypeLanguageInterface,
			];
			if ($context->description) $item['description'] = (string) $context->description;
			if (in_array($kind, ['file', 'image'], true)) $item['readOnly'] = 'Files are changed in the CMS';
			if ($field->name === 'json_data' && $template->hasField('json_schema')) {
				$item['description'] = 'The page\'s own content: { field name: value } by the fields in json_schema (block schema format, as a global\'s: list_globals). Writing merges by field name (null removes a value; an object such as a translation or a field group is merged with the stored one). Translatable text: { language: text } or a string (the default language). Images and files: names of files already uploaded to the page in the CMS.';
			}
			if ($field->name === 'json_schema') {
				$item['readOnly'] = 'Developers build the page\'s fields in the CMS';
				$item['description'] = 'The fields of json_data: { fields: [ { name, kind, label, … } ] }';
			}
			if ($field->name === 'blocks') $item['description'] = 'Blocks of the page in order: a list of { id?, published?, fields: { block: block type name, json_data: { values by the block type\'s schema }, languages?: [language names, none = all] } }. Writing replaces the whole list: keep the ids of blocks that stay, leave out ids for new blocks, leave out blocks to remove. Block types and their schemas: list_block_types.';
			$out[] = $item;
		}
		return $out;
	}

	/** A block (blocks repeater item) for the AI: json_data as an object, the block type by name */
	public function blockOut(array $item): array {
		$fields = $item['fields'] ?? [];
		if (isset($fields['json_data']) && is_string($fields['json_data'])) {
			$fields['json_data'] = json_decode($fields['json_data'], true) ?? new \stdClass();
		}
		if (isset($fields['block']['name'])) $fields['block'] = $fields['block']['name'];
		$item['fields'] = $fields;
		return $item;
	}

	/**
	 * Field values from the AI, for JsonApi: blocks with json_data as JSON and the block type by
	 * name resolved to the website's block type
	 */
	public function fieldsIn(WebsitePage $website, array $fields, ?Page $page = null): array {
		// A custom page's own values (and schema, developers) as objects
		if (isset($fields['json_data']) && (is_array($fields['json_data']) || is_object($fields['json_data']))) {
			$values = $this->mergeValues($page, (array) $fields['json_data']);
			$fields['json_data'] = $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '';
		}
		if (isset($fields['json_schema']) && (is_array($fields['json_schema']) || is_object($fields['json_schema']))) {
			$fields['json_schema'] = json_encode($fields['json_schema'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
		}
		if (!isset($fields['blocks']) || !is_array($fields['blocks'])) return $fields;
		$types = [];
		foreach ($website->container('blocks')->children('template=block, include=all') as $type) $types[$type->name] = $type->id;
		foreach ($fields['blocks'] as $i => $item) {
			if (!is_array($item) || !is_array($item['fields'] ?? null)) continue;
			$f = $item['fields'];
			if (isset($f['block']) && is_string($f['block']) && !ctype_digit($f['block'])) {
				if (!isset($types[$f['block']])) {
					throw new AbilityException("Unknown block type \"{$f['block']}\"", 'invalid_input', 422, ["fields.blocks.$i.fields.block" => 'Unknown block type: see list_block_types']);
				}
				$f['block'] = $types[$f['block']];
			}
			if (isset($f['json_data']) && (is_array($f['json_data']) || is_object($f['json_data']))) {
				$f['json_data'] = json_encode($f['json_data'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
			}
			$fields['blocks'][$i]['fields'] = $f;
		}
		return $fields;
	}

	/**
	 * A custom page's values merged by field name into its stored ones (as update_global's):
	 * null removes a value, an object (translations, a field group) is merged with the stored
	 * object. A new page (null) has none stored.
	 */
	public function mergeValues(?Page $page, array $input): array {
		$values = $page ? json_decode((string) $page->getUnformatted('json_data'), true) : [];
		if (!is_array($values) || array_is_list($values)) $values = [];
		foreach ($input as $name => $value) {
			$name = (string) $name;
			if ($value === null) {
				unset($values[$name]);
			} else if (is_array($value) && !array_is_list($value) && is_array($values[$name] ?? null) && !array_is_list($values[$name])) {
				$values[$name] = array_replace($values[$name], $value);
			} else {
				$values[$name] = $value;
			}
		}
		return $values;
	}

	/** Run a write, with structure-rule and JsonApi errors as ability errors */
	public function write(callable $fn): mixed {
		try {
			return $fn(wire()->modules->get('JsonApi'));
		} catch (WebsiteRuleException $e) {
			throw new AbilityException($e->getMessage(), 'invalid_input', 422, $e->errors);
		} catch (JsonApiException $e) {
			$status = (int) $e->getCode() ?: 422;
			$code = match ($status) { 403 => 'forbidden', 404 => 'not_found', default => 'invalid_input' };
			throw new AbilityException($e->getMessage(), $code, $status, $e->errors);
		}
	}

	/** Who may use the page tools: superusers and website users */
	public function allowed(User $user): bool {
		return $user->isSuperuser() || Websites::instance()->isWebsiteUser($user);
	}

	/** Input schema of the website name */
	public function websiteSchema(): array {
		return ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name, from list_websites (e.g. "example")'];
	}

	/** Input schema of field values */
	public function fieldsSchema(): array {
		return [
			'type' => 'object',
			'description' => 'Field values by field name, as get_page returns them (its schema lists the fields). Text in several languages: { "default": "…", "es": "…" } (a language left out keeps its text) or a string for the default language. Page references: IDs. Only the fields given change. Files and images can\'t be changed here.',
		];
	}
};
