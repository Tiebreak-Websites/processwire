<?php

namespace ProcessWire;

/**
 * Migration hook (MigrationHelper): runs after the settings of every module's migrations/
 * items. Runs on every migration, so it is idempotent.
 *
 * Also runs while Multisite itself is installed (a new database), before its module file
 * is loaded: register its classes here then.
 */

if(!class_exists(__NAMESPACE__ . '\\Websites')) {
	wire()->classLoader->addNamespace('ProcessWire', dirname(__DIR__) . '/classes/');
	wire()->classLoader->addNamespace('ProcessWire', dirname(__DIR__) . '/page-classes/');
}

$rm = rockmigrations();

// One-off (2026-12): blocks move from the `blocks` repeater to their page's json_data, images
// and files (site/modules/Multisite/classes/BlocksRepeaterMigration.php; backs up first, deletes the repeater
// once every page is converted). Nothing happens once the repeater is gone.
if (wire()->fields->get('blocks')) {
	$blocksMigration = wire(new BlocksRepeaterMigration());
	$blocksMigration->run();
	foreach ($blocksMigration->log as $line) $rm->log($line);
}

// Website modules' settings schemas (websiteModule() 'settings', the code is the source) in every container
Websites::instance()->syncModuleSettings();

// Containers added after websites were created (data-tables, globals and documents, 2026-12): every website gets
// the ones it misses. New websites get them when they are saved (create-containers hook)
foreach (wire()->pages->find('parent=1, template=website, include=all') as $website) {
	if (!$website instanceof WebsitePage) continue;
	$website->ensureContainers();
	// One-off (2026-12): data-tables containers made before containers were active in every
	// language, so tables added to them are too. Remove once every environment has run it.
	$website->activateInAllLanguages($website->container('data-tables'));
}

// One-off (2026-12-15): multi-language fields remain blank in a language without a value
// (Websites::inheritBlankFields excepted), also those made in the admin before the
// multisite/websites-blank-language-values hook. Once per environment, so a field set back to
// inherit in the admin stays that way.
if (!wire()->cache->get('migrations.blank-language-values')) {
	foreach (wire()->fields as $field) {
		if (!$field->type instanceof FieldtypeLanguageInterface || in_array($field->name, Websites::inheritBlankFields, true)) continue;
		if ((int) $field->get('langBlankInherit') === LanguagesPageFieldValue::langBlankInheritNone) continue;
		$field->set('langBlankInherit', LanguagesPageFieldValue::langBlankInheritNone);
		$field->save();
	}
	wire()->cache->save('migrations.blank-language-values', 1, WireCache::expireNever);
}

// One-off (2026-12-16): definitions are in json_schema, content in json_data. Block types had
// their schema in json_data and data tables their columns next to their rows: moved
// (Websites::moveSchemas()), then block types lose json_data. Remove once every environment
// has run it (snapshots from before are moved when they are restored).
Websites::instance()->moveSchemas();
if (wire()->templates->get('block')?->hasField('json_data')) $rm->removeFieldFromTemplate('json_data', 'block');

// One-off (2026-12-21): the accent color is the network's only (home page), not per website.
// Remove once every environment has run it.
if (wire()->templates->get('website')?->hasField('accent_color')) $rm->removeFieldFromTemplate('accent_color', 'website');

// Collection item templates carry the "collections" tag (Websites::itemTemplateTag): only tagged
// templates can be item templates. Templates collections use already get it, so collections
// made before the tag existed (2026-12) stay valid.
foreach (wire()->pages->find('template=collection, templates!=, include=all') as $collection) {
	$template = $collection instanceof CollectionPage ? $collection->itemTemplate() : null;
	if (!$template || $template->hasTag(Websites::itemTemplateTag)) continue;
	$template->addTag(Websites::itemTemplateTag);
	$template->save();
}

// Language alternate fields (LanguageSupportFields, site/modules/Multisite/classes/LanguageAlternates.php): a field
// per language, named {field}_{language} (pdf_es), that ProcessWire uses instead of {field} in that
// language when it holds a value, else {field} (the default language's). For files, which have no
// language values of their own. The document's PDF is per language; the CMS builders make other
// file fields per language (collections, field groups). Every field that is per language in a
// template gets the alternates it misses (a language added later), their settings the field's.
$alternates = wire(new LanguageAlternates());
if ($alternates->languages()) {
	$perLanguage = ['pdf' => ['document']];
	foreach (wire()->templates as $template) {
		foreach (array_keys($alternates->of($template)) as $fieldName) $perLanguage[$fieldName][] = $template->name;
	}
	foreach ($perLanguage as $fieldName => $templateNames) {
		$field = wire()->fields->get($fieldName);
		if (!$field) continue;
		foreach (array_unique($templateNames) as $templateName) {
			$template = wire()->templates->get($templateName);
			if ($template) $alternates->add($template, $field);
		}
	}
}

// The default language's "Active" status (default_inactive) on every content template: page and
// collection item templates made in the admin too. New ones get it when they are added
// (site/modules/Multisite/hooks/websites/default-inactive-field.php)
foreach (array_keys(Websites::instance()->contentTemplates()) as $name) {
	$template = wire()->templates->get($name);
	if ($template) Websites::instance()->addDefaultInactive($template);
}

// The websites field on every user template
foreach (wire()->config->userTemplateIDs as $id) {
	$template = wire()->templates->get((int) $id);
	if ($template) $rm->addFieldToTemplate('websites', $template);
}

// One-off (2026-12): the page's description and social image moved into the seo field group.
// Remove once every environment has run it.
$rm->removeFieldsFromTemplate(['summary', 'image'], 'page');

// One-off (2026-12): fields outside tabs are the admin's own Content tab, so tab_content
// (a second "Content" tab) is removed. Remove these lines once every environment has run them.
$rm->removeFieldsFromTemplate(['tab_content', 'tab_content_END'], 'page');
$rm->deleteField('tab_content', true);

// One-off (2026-12): basic-page is title + rich text (+ SEO); the site profile's summary and
// image fields are removed from it. Remove once every environment has run it.
$rm->removeFieldsFromTemplate(['summary', 'image'], 'basic-page');

// Contacts are personal data: website users view them, on their websites (access hooks); guests never
foreach ([Websites::roleAdmin, Websites::roleEditor] as $role) $rm->setTemplateAccess('contact', $role, 'view');
