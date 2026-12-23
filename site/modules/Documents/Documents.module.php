<?php namespace ProcessWire;

// The interface is needed before this class is declared, whichever module loads first
require_once wire()->config->paths->siteModules . 'Multisite/classes/WebsiteModule.php';

/**
 * Documents
 *
 * A website's documents (terms, privacy policy, price lists), as a website module (see
 * site/AGENTS.md → Website modules): rich text with an optional PDF version per language, under
 * each website's documents/. Its CMS screens: cms/src/modules/documents/.
 *
 *   Documents.module.php   defines the section (websiteModule()), installs and uninstalls it
 *   classes/               DocumentsApi: the section in the public website API
 *   migrations/            templates website_documents, document; a PDF field per language
 *   api/[website]/         /api/{website}/documents/… (public)
 *   abilities/             documents/list, get, create, update (MCP tools list_documents, get_document…)
 *   hooks/                 website import (WebsiteImport), types in the website's OpenAPI spec
 *
 * Page tree, in every website:
 *
 *   {website}/documents/      template website_documents: the container
 *     {document}              template document
 *
 * Per website: delete or unpublish {website}/documents/ to turn it off there.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class Documents extends WireData implements Module, WebsiteModule {

	/** Section name: container page name, API and CMS path segment */
	const name = 'documents';

	/** Templates */
	const template = 'website_documents';
	const templateDocument = 'document';

	/** Field of a document's PDF version; another language's is its language alternate (pdf_es) */
	const fieldPdf = 'pdf';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Documents',
			'version' => 1,
			'summary' => 'A website\'s documents (terms, privacy policy, price lists): rich text with an optional PDF version per language',
			'author' => 'Ivan Milincic',
			'icon' => 'file-pdf-o',
			'singular' => true,
			// Websites finds loaded modules that implement WebsiteModule (Websites::modules())
			'autoload' => true,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'RockMigrations', 'MigrationHelper', 'ApiRouter', 'JsonApi', 'Multisite'],
		];
	}

	public function init(): void {
		$this->wire()->classLoader->addNamespace('ProcessWire', __DIR__ . '/classes/');
	}

	/**
	 * The module's section of every website (WebsiteModule): documents directly in the
	 * container; website admins and editors add, edit, sort and delete them
	 */
	public function websiteModule(): array {
		return [
			'name' => self::name,
			'title' => 'Documents',
			'template' => self::template,
			'children' => [self::template => [self::templateDocument]],
			'revisions' => [self::templateDocument],
		];
	}

	/**
	 * Install: the migrations have made the templates; add the section to every website (a
	 * website that has it already keeps it, with its documents)
	 */
	public function ___install(): void {
		$added = Websites::instance()->installModule($this);
		$this->message(sprintf('Documents added to %d website(s)', $added));
	}

	/**
	 * Uninstall: delete the section with its documents in every website, then the templates. The
	 * pdf field stays: it is a shared field (Multisite's migrations/)
	 */
	public function ___uninstall(): void {
		$deleted = Websites::instance()->uninstallModule($this);
		$rm = $this->wire()->modules->get('RockMigrations');
		foreach([self::templateDocument, self::template] as $name) {
			if($rm && $this->wire()->templates->get($name)) $rm->deleteTemplate($name, true);
		}
		$this->message(sprintf('Documents removed: %d page(s) deleted', $deleted));
	}
}
