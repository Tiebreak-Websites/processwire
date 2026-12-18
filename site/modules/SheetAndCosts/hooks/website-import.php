<?php

namespace ProcessWire;

/**
 * Hook: sheet-and-costs/website-import
 *
 * Website import (WebsiteImport module, WebsiteImporter::importSections()): sheet and costs
 * tables from `sheetAndCosts` documents ({ name, title, columns, rows }, the public API's): each
 * language's CSV rebuilt from its columns' labels and its rows (SheetAndCostsTablePage::fromTable());
 * a language whose table is the default language's (the API's fallback) stays blank. New tables
 * are added in the documents' order (the tabs'). Never fires without WebsiteImport.
 */

return [
	'hook' => 'WebsiteImporter::importSections',
	'handler' => function (HookEvent $event) {
		/** @var WebsiteImporter $importer */
		$importer = $event->object;
		if ($importer->hasErrors() || !$importer->website()) return;
		$default = $importer->defaultLanguage();
		$byName = $importer->byKey('sheetAndCosts', fn($doc) => isset($doc['name']) ? $event->wire()->sanitizer->pageName((string) $doc['name']) ?: null : null);
		if (!count($byName[$default] ?? [])) return;
		$container = $importer->website()->container(SheetAndCosts::name);
		if (!$container->id) {
			$importer->warn('sheet and costs: the website has no sheet-and-costs page (turned off), skipped');
			return;
		}
		if ($container->isUnpublished()) $importer->warn('sheet and costs: imported, but they are turned off for this website (its sheet-and-costs page is unpublished)');
		$template = $event->wire()->templates->get(SheetAndCosts::templateTable);
		foreach (array_keys($byName[$default]) as $name) {
			$name = (string) $name;
			$csvs = [];
			$titles = [];
			foreach ($importer->languages() as $language) {
				$doc = $byName[$language][$name] ?? null;
				$csvs[$language] = is_array($doc) ? SheetAndCostsTablePage::fromTable((array) ($doc['columns'] ?? []), (array) ($doc['rows'] ?? [])) : null;
				$titles[$language] = is_array($doc) ? ($doc['title'] ?? null) : null;
			}
			if (($titles[$default] ?? '') === '') $titles[$default] = ucfirst($name);
			$data = [
				'title' => $importer->mergeText($titles, $importer->inherits($template, 'title')),
				'fields' => [SheetAndCosts::fieldCsv => $importer->mergeText($csvs, $importer->inherits($template, SheetAndCosts::fieldCsv))],
			];
			if ($importer->languageStatusSupported()) $data['languageStatus'] = $importer->languageStatus($byName, $name);
			if (!$importer->upsert($container, SheetAndCosts::templateTable, $name, $data, "sheet and costs table $name")) return;
		}
	},
];
