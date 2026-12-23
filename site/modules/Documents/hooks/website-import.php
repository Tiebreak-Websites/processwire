<?php

namespace ProcessWire;

/**
 * Hook: documents/website-import
 *
 * Website import (WebsiteImport module, WebsiteImporter::importSections()): documents from
 * `documents` documents ({ name, title, summary, body, pdf, seo }, the public API's): text from
 * every language, SEO as a page's, the default language's PDF in `pdf` and another language's in
 * its language alternate field (`pdf_es`) when it isn't the default's (each replaced when its
 * name or size differs; a document without one keeps the CMS's). A document missing from a
 * language is inactive in it. Never fires without WebsiteImport.
 */

return [
	'hook' => 'WebsiteImporter::importSections',
	'handler' => function (HookEvent $event) {
		/** @var WebsiteImporter $importer */
		$importer = $event->object;
		if ($importer->hasErrors() || !$importer->website()) return;
		$wire = $event->wire();
		$default = $importer->defaultLanguage();
		$byName = $importer->byKey('documents', fn($doc) => isset($doc['name']) ? $wire->sanitizer->pageName((string) $doc['name']) ?: null : null);
		if (!count($byName[$default] ?? [])) return;
		$container = $importer->website()->container(Documents::name);
		if (!$container->id) {
			$importer->warn('documents: the website has no documents page (turned off), skipped');
			return;
		}
		if ($container->isUnpublished()) $importer->warn('documents: imported, but they are turned off for this website (its documents page is unpublished)');
		$template = $wire->templates->get(Documents::templateDocument);
		foreach ($byName[$default] as $name => $doc) {
			$name = (string) $name;
			$where = "document $name";
			$fields = [];
			foreach (['summary', 'body'] as $fieldName) {
				$texts = [];
				foreach ($importer->languages() as $language) {
					$text = $byName[$language][$name][$fieldName] ?? null;
					$texts[$language] = is_scalar($text) ? (string) $text : null;
				}
				$fields[$fieldName] = $importer->mergeText($texts, $importer->inherits($template, $fieldName));
			}
			$titles = [];
			foreach ($importer->languages() as $language) $titles[$language] = $byName[$language][$name]['title'] ?? null;
			if (($titles[$default] ?? '') === '') $titles[$default] = ucfirst($name);
			$data = ['title' => $importer->mergeText($titles, $importer->inherits($template, 'title')), 'fields' => $fields];
			if ($importer->languageStatusSupported()) $data['languageStatus'] = $importer->languageStatus($byName, $name);
			$page = $importer->upsert($container, Documents::templateDocument, $name, $data, $where);
			if (!$page) return;

			$page = $wire->pages->get($page->id);
			$page->of(false);
			$importer->setSeo($page, $byName, $name, $where);
			if (!$importer->save($page, $where)) return;
			// The default language's PDF in pdf; another language's in its language alternate field
			// (pdf_es), unless it's the default's (the API's fallback for a language without one)
			$defaultPdf = is_array($doc['pdf'] ?? null) ? $doc['pdf'] : null;
			foreach ($importer->languages() as $language) {
				$isDefault = $language === $default;
				$pdf = $isDefault ? $defaultPdf : ($byName[$language][$name]['pdf'] ?? null);
				if (!is_array($pdf) || empty($pdf['url'])) continue;
				if (!$isDefault && $defaultPdf && ($defaultPdf['url'] ?? null) === $pdf['url']) continue;
				$fieldName = $isDefault || $wire->languages->get($language)->isDefault() ? Documents::fieldPdf : Documents::fieldPdf . '_' . str_replace(['-', '.'], '_', $language);
				if (!$page->template->hasField($fieldName)) {
					$importer->warn("$where: no field $fieldName for the $language PDF (run the migrations), skipped");
					continue;
				}
				$current = $page->getUnformatted($fieldName);
				$current = $current instanceof Pagefiles ? $current->first() : null;
				$same = $current && $current->basename === basename((string) ($pdf['basename'] ?? $pdf['url'])) && (int) $current->filesize === (int) ($pdf['filesize'] ?? -1);
				if (!$same) $importer->addFile($page, $fieldName, $pdf, "$where.$fieldName", true);
			}
		}
	},
];
