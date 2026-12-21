<?php

namespace ProcessWire;

/**
 * Hook: sheet-and-costs/check-table
 *
 * Before a sheet and costs table is saved, by anyone: only website admins rename it; new tables
 * are active in every language (their CSV is per language); its CSV in each language within
 * the limits (SheetAndCostsTablePage::problems()). A broken rule throws WebsiteRuleException
 * (JsonApi: 422), as the structure rules (multisite/websites-check-structure-rules).
 */

return [
	'hook' => 'Pages::saveReady(template=sheet_and_costs_table)',
	'handler' => function (HookEvent $event) {
		$table = $event->arguments(0);
		if (!$table instanceof SheetAndCostsTablePage) return;
		$wire = $event->wire();
		if ($table->id && !Websites::instance()->mayChangeStructure($table) && $table->isChanged('name')) {
			throw new WebsiteRuleException('Only website admins can rename a table', ['name' => 'Only website admins can change this']);
		}
		$languages = $wire->languages;
		if (!$table->id && $languages && $wire->modules->isInstalled('LanguageSupportPageNames')) {
			foreach ($languages as $language) if (!$language->isDefault()) $table->set("status$language->id", 1);
		}
		if ($table->id && !$table->isChanged(SheetAndCosts::fieldCsv)) return;
		$value = $table->getUnformatted(SheetAndCosts::fieldCsv);
		$texts = [];
		if ($value instanceof LanguagesPageFieldValue && $languages) {
			foreach ($languages as $language) $texts[] = (string) $value->getLanguageValue($language);
		} else {
			$texts[] = (string) $value;
		}
		foreach ($texts as $text) {
			$problems = SheetAndCostsTablePage::problems($text);
			if (count($problems)) throw new WebsiteRuleException('Invalid table: ' . implode('; ', $problems), [SheetAndCosts::fieldCsv => implode('; ', $problems)]);
		}
	},
];
