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
