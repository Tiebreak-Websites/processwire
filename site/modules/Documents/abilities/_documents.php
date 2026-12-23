<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Shared by the document abilities (documents/*): find a website the user works on, its
 * documents container, a document by name, a document in its stored form; JsonApi and
 * structure-rule errors as ability errors. Access to pages is JsonApi's (the same as in the
 * CMS app).
 */
return new class {

	/** Translatable fields of a document, as the abilities read and write them */
	const textFields = ['title', 'summary', 'body'];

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

	/** The website's documents page; 409 when documents are off for it (deleted or unpublished) */
	public function container(WebsitePage $website): Page {
		$container = $website->container(Documents::name);
		if (!$container->id || $container->isUnpublished()) {
			throw new AbilityException("Documents are off for \"$website->name\": its documents page is deleted or unpublished in ProcessWire", 'conflict', 409);
		}
		return $container;
	}

	/** A document of the website by name, as stored */
	public function document(WebsitePage $website, string $name): Page {
		$name = wire()->sanitizer->pageName($name);
		$document = $name !== '' ? $this->container($website)->child("name=$name, template=document, include=all") : null;
		if (!$document || !$document->id || !$document->viewable(false)) {
			throw new AbilityException("No document \"$name\" in \"$website->name\"", 'not_found', 404, ['document' => 'Unknown document']);
		}
		// As stored: not a copy in memory that an earlier failed save changed
		return wire()->pages->getFresh($document->id);
	}

	/** A text field in every language: { default: "Terms", es: "Términos" } (a string without languages) */
	public function texts(Page $page, string $field): array|string {
		$value = $page->getUnformatted($field);
		if (!$value instanceof LanguagesPageFieldValue) return (string) $value;
		$out = [];
		foreach (wire()->languages as $language) $out[$language->name] = (string) $value->getLanguageValue($language);
		return $out;
	}

	/**
	 * The document's PDFs by language: { default: { basename, url, filesize }, es: null }. A
	 * language's PDF is its language alternate field (pdf_es); null: the default's is used.
	 */
	public function pdf(Page $document): array {
		$out = [];
		foreach (wire()->languages ?? [] as $language) {
			$fieldName = $language->isDefault() ? 'pdf' : 'pdf_' . str_replace(['-', '.'], '_', $language->name);
			if (!$document->template->hasField($fieldName)) continue;
			$files = $document->getUnformatted($fieldName);
			$file = $files instanceof Pagefiles ? $files->first() : null;
			$out[$language->name] = $file ? ['basename' => $file->basename, 'url' => $file->httpUrl, 'filesize' => (int) $file->filesize] : null;
		}
		if (!$out) {
			$files = $document->getUnformatted('pdf');
			$file = $files instanceof Pagefiles ? $files->first() : null;
			$out['default'] = $file ? ['basename' => $file->basename, 'url' => $file->httpUrl, 'filesize' => (int) $file->filesize] : null;
		}
		return $out;
	}

	/** A document in the list: name, title, published, hidden, pdf (no text) */
	public function summary(Page $document): array {
		return [
			'name' => $document->name,
			'title' => (string) $document->getUnformatted('title'),
			'published' => !$document->isUnpublished(),
			'hidden' => $document->isHidden(),
			'pdf' => $this->pdf($document),
		];
	}

	/** A document as the abilities return it: its stored text in every language */
	public function data(Page $document): array {
		$out = ['name' => $document->name];
		foreach (self::textFields as $field) $out[$field] = $this->texts($document, $field);
		return $out + [
			'published' => !$document->isUnpublished(),
			'hidden' => $document->isHidden(),
			'pdf' => $this->pdf($document),
			'modified' => date('c', $document->modified),
		];
	}

	/** The JsonApi fields of an ability's input: the text fields given */
	public function fields(array $input): array {
		$fields = [];
		foreach (self::textFields as $field) if (array_key_exists($field, $input)) $fields[$field] = $input[$field];
		return $fields;
	}

	/** Input schema of a text field */
	public function textSchema(string $what): array {
		return ['description' => "$what: a string (the website's default language) or { language name: text }, e.g. { \"default\": \"…\", \"es\": \"…\" }"];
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
