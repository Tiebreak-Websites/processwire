<?php namespace ProcessWire;

/**
 * Websites of the current user (CMS app)
 *
 * The websites the user works on, with their role (admin: also settings and block types;
 * editor: pages, items, menus) and what the CMS needs to show them: languages, page
 * templates, containers, collections, menus, data tables (none while the website's data-tables
 * container is unpublished), documents (documentsId null while its documents container is
 * unpublished; documentsSort: their order), globals and block types. Superusers get every website
 * as admin, and `adminUrl` (the ProcessWire admin; null for others). `docsUrl` is the
 * documentation site ($config->docsUrl, DOCS_URL; null when not set). Content is read and
 * written through JsonApi (/api/pw/).
 */
$apiRouter->requireLogin();
return [
	'items' => Websites::instance()->cmsWebsites(),
	'adminUrl' => $user->isSuperuser() ? $pages->get($config->adminRootPageID)->httpUrl() : null,
	'docsUrl' => $config->docsUrl ? $config->docsUrl . '/' : null,
];
