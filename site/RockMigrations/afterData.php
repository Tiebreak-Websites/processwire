<?php

namespace ProcessWire;

/**
 * Config migration hook: runs at the end of every migration, so it is idempotent.
 *
 * The modules this instance runs. The network's schema (fields, templates, roles) and its
 * maintenance are in the Multisite module (site/modules/Multisite/migrations/), which
 * MigrationHelper runs once Multisite is installed: so it is installed here, first.
 */

$rm = rockmigrations();

// The multisite network: its schema, classes, hooks, abilities, the public website API
// (/api/{website}/…) and the CMS app's endpoints (/api/me/, /api/cms/, /api/network/)
$rm->installModule('Multisite');

// Field groups for block forms in the CMS app (GET /api/blocks/groups/): editors need it
$rm->installModule('Blocks');

// The CMS app's builder of block types, globals, collections and custom pages' fields (developers
// only; its endpoints refuse everyone else): its screens call it on every environment
$rm->installModule('BlocksBuilder');

// One-off (2026-12-23): the CollectionBuilder module is part of BlocksBuilder now, its files are
// gone. Remove this line once every environment has run it.
if (wire()->modules->removeModuleEntry('CollectionBuilder')) wire()->modules->refresh();

// Website snapshots, taken and restored by hand (superusers only): the API, abilities and the
// admin page Setup → Website snapshots
$rm->installModule('WebsiteSnapshots');
$rm->installModule('ProcessWebsiteSnapshots');

// Revisions of pages and documents, taken on save (editors restore them): the API, abilities,
// the page editor's Revisions tab
$rm->installModule('WebsiteRevisions');

// An activity log on pages whose template allows page_activity children, recorded by hooks
$rm->installModule('PageActivity');

// Passkeys, login links and two-factor authentication for the admin and the CMS app (with its
// Tfa modules TfaAuthenticator and TfaEmailCode); Auth hands 2FA logins to it
$rm->installModule('Login');

// AI apps and agents: the network's MCP server (/api/mcp/, role ai-agent) and OAuth for
// connectors (Claude, ChatGPT…; consent screen in the CMS app)
$rm->installModule('Mcp');
$rm->installModule('Oauth');

// Website modules (WebsiteModule: a section of every website, its CMS screen in cms/src/modules/)
// come out of the box: installed wherever their folder is. To remove one, uninstall it (its pages
// and templates go) and delete site/modules/{Module}/ and cms/src/modules/{name}/, or the next
// run installs it again
foreach (['Blueprint', 'Documents', 'SheetAndCosts', 'Inbox'] as $name) {
	if (is_file(wire()->config->paths->siteModules . "$name/$name.module.php")) $rm->installModule($name);
}
