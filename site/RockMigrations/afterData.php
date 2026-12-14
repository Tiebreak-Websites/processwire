<?php

namespace ProcessWire;

/**
 * Config migration hook: runs after all fields and templates have their settings.
 * Runs on every migration, so it is idempotent.
 */

$rm = rockmigrations();

// Blocks on pages for the CMS app (POST /api/blocks/, GET /api/blocks/groups/): editors need it
$rm->installModule('Blocks');

// The CMS app's builders (developers only; their endpoints refuse everyone else): the
// Blocks and Collection builder screens call them on every environment
$rm->installModule('BlocksBuilder');
$rm->installModule('CollectionBuilder');

// Website snapshots, taken and restored by hand (superusers only): the API, abilities and the
// admin page Setup → Website snapshots
$rm->installModule('WebsiteSnapshots');
$rm->installModule('ProcessWebsiteSnapshots');

// Revisions of pages and documents, taken on save (editors restore them): the API, abilities,
// the page editor's Revisions tab
$rm->installModule('WebsiteRevisions');

// Passkeys, login links and two-factor authentication for the admin and the CMS app (with its
// Tfa modules TfaAuthenticator and TfaEmailCode); Auth hands 2FA logins to it
$rm->installModule('Login');

// AI apps and agents: the network's MCP server (/api/mcp/, role ai-agent) and OAuth for
// connectors (Claude, ChatGPT…; consent screen in the CMS app)
$rm->installModule('Mcp');
$rm->installModule('Oauth');

// Containers added after websites were created (data-tables, globals and documents, 2026-12): every website gets
// the ones it misses. New websites get them when they are saved (create-containers hook)
foreach (wire()->pages->find('parent=1, template=website, include=all') as $website) {
	if (!$website instanceof WebsitePage) continue;
	$website->ensureContainers();
	// One-off (2026-12): data-tables containers made before containers were active in every
	// language, so tables added to them are too. Remove once every environment has run it.
	$website->activateInAllLanguages($website->container('data-tables'));
}

// Collection item templates carry the "collections" tag (Websites::itemTemplateTag): only tagged
// templates can be item templates. Templates collections use already get it, so collections
// made before the tag existed (2026-12) stay valid.
foreach (wire()->pages->find('template=collection, templates!=, include=all') as $collection) {
	$template = $collection instanceof CollectionPage ? $collection->itemTemplate() : null;
	if (!$template || $template->hasTag(Websites::itemTemplateTag)) continue;
	$template->addTag(Websites::itemTemplateTag);
	$template->save();
}

// Language alternate fields (LanguageSupportFields): a field per language, named
// {field}_{language} (pdf_es), that ProcessWire uses instead of {field} in that language when it
// holds a value, else {field} (the default language's). For files, which have no language
// values of their own. One per non-default language, after its field in the template; a
// language added later gets its fields on the next migration. Read by WebsiteApi, shown by the
// CMS app as one field following the language switch.
$alternates = ['pdf' => ['document']];
foreach (wire()->languages ?? [] as $language) {
	if ($language->isDefault()) continue;
	$suffix = str_replace(['-', '.'], '_', $language->name);
	$languageTitle = (string) $language->getLanguageValue(wire()->languages->getDefault(), 'title') ?: $language->name;
	foreach ($alternates as $fieldName => $templateNames) {
		$options = require __DIR__ . "/fields/$fieldName.php";
		$altName = "{$fieldName}_$suffix";
		$rm->createField($altName, array_merge($options, [
			'label' => "{$options['label']} ($languageTitle)",
			'description' => "The {$options['label']} in $languageTitle. Empty: the default language's is used.",
			'tags' => 'language-alternates',
		]));
		foreach ($templateNames as $templateName) {
			$template = wire()->templates->get($templateName);
			if (!$template) continue;
			// After the field and the alternates before it, in the languages' order
			$after = $fieldName;
			foreach ($template->fieldgroup as $f) if (str_starts_with($f->name, "{$fieldName}_") && $f->name !== $altName) $after = $f->name;
			if (!$template->hasField($altName)) $rm->addFieldToTemplate($altName, $template, $after);
			$context = $template->fieldgroup->getFieldContext($fieldName);
			$label = ($context ? $context->label : '') ?: $options['label'];
			$rm->setFieldData($altName, ['label' => "$label ($languageTitle)", 'description' => "Empty: the default language's is used."], $template);
		}
	}
}

// The default language's "Active" status (default_inactive) on every content template: page and
// collection item templates made in the admin too. New ones get it when they are added
// (site/hooks/websites/default-inactive-field.php)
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
