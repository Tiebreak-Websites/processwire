<?php namespace ProcessWire;

/**
 * One website of the current user (CMS app)
 *
 * The website with the user's role (admin: also settings and block types; editor: pages,
 * items, menus) and what the CMS needs to edit it: languages, page templates, containers,
 * collections, menus, data tables (none while the website's data-tables container is
 * unpublished), globals, block types (`usage`: blocks of pages using each) and the website
 * modules that are on for it (`sort`: the order of the pages in its container).
 * 404 when it doesn't exist or isn't one of the user's websites. Content is read and written
 * through JsonApi (/api/pw/).
 */
$apiRouter->requireLogin();
$website = Websites::instance()->cmsWebsite((string) $params['website']);
if ($website === null) throw new ApiRouterException('Website not found', 404);
return $website;
