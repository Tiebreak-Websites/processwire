<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Shared by the global abilities (multisite/globals-*): find a website the user works on, a global
 * by name, a global in its stored form; JsonApi and structure-rule errors as ability errors.
 * Access to pages is JsonApi's (the same as in the CMS app).
 */
return new class {

	/** The website by name, when the user may work on it (superusers: every website) */
	public function website(string $name): WebsitePage {
		$name = wire()->sanitizer->pageName($name);
		$website = $name !== '' ? wire()->pages->get("parent=1, template=website, name=$name, include=all") : null;
		if (!$website instanceof WebsitePage || !$website->id || $website->isTrash()) {
			throw new AbilityException("No website \"$name\"", 'not_found', 404, ['website' => 'Unknown website']);
		}
		$user = wire()->user;
		if (!$user->isSuperuser() && !Websites::instance()->hasWebsite($website, $user)) {
			throw new AbilityException("You don't work on \"$name\"", 'forbidden', 403, ['website' => 'Not one of your websites']);
		}
		return $website;
	}

	/** The website's globals, in order (those the user may view) */
	public function all(WebsitePage $website): array {
		$container = $website->container('globals');
		if (!$container->id) return [];
		$out = [];
		foreach ($container->children('template=global, include=all') as $global) {
			if ($global->viewable(false)) $out[] = $global;
		}
		return $out;
	}

	/** A global of the website by name, as stored */
	public function global(WebsitePage $website, string $name): Page {
		$name = wire()->sanitizer->pageName($name);
		$container = $website->container('globals');
		$global = $name !== '' && $container->id ? $container->child("name=$name, template=global, include=all") : null;
		if (!$global || !$global->id || !$global->viewable(false)) {
			throw new AbilityException("No global \"$name\" in \"$website->name\"", 'not_found', 404, ['global' => 'Unknown global']);
		}
		// As stored: not a copy in memory that an earlier failed save changed
		return wire()->pages->getFresh($global->id);
	}

	/** A global's schema ({ fields: [] } when it has none or it is invalid) */
	public function schema(Page $global): array {
		try {
			return BlockSchema::parseSchema((string) $global->getUnformatted('json_schema'));
		} catch (WebsiteRuleException) {
			return ['fields' => []];
		}
	}

	/** A global's stored values: { field name: value } */
	public function values(Page $global): array {
		$values = json_decode((string) $global->getUnformatted('json_data'), true);
		return is_array($values) && !array_is_list($values) ? $values : [];
	}

	/** A title in every language: { default: "Footer", es: "Pie" } */
	public function titles(Page $page): array|string {
		$value = $page->getUnformatted('title');
		if (!$value instanceof LanguagesPageFieldValue) return (string) $value;
		$out = [];
		foreach (wire()->languages as $language) $out[$language->name] = (string) $value->getLanguageValue($language);
		return $out;
	}

	/** Names of the files in one of the global's file fields, with their URLs */
	public function files(Page $global, string $fieldName): array {
		$out = [];
		$files = $global->getUnformatted($fieldName);
		if ($files instanceof Pagefiles) foreach ($files as $file) $out[] = ['basename' => $file->basename, 'url' => $file->httpUrl];
		return $out;
	}

	/** A global as the abilities return it: its schema and stored values (every language) */
	public function data(Page $global): array {
		$values = $this->values($global);
		return [
			'name' => $global->name,
			'title' => $this->titles($global),
			'published' => !$global->isUnpublished(),
			'hidden' => $global->isHidden(),
			'schema' => $this->schema($global),
			'values' => $values ?: new \stdClass(),
			'images' => $this->files($global, 'images'),
			'files' => $this->files($global, 'files'),
		];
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
};
