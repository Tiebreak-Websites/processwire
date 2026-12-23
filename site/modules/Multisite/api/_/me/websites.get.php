<?php namespace ProcessWire;

/**
 * Websites of the current user (CMS app)
 *
 * `items`: a short summary of each website the user works on (id, name, title, published,
 * hidden, role, logo, accentColor), for the website switcher and the app's accent. Light enough for hundreds of websites: the details
 * of the website being edited come from GET /api/me/websites/{name}/. Superusers get every
 * website as admin, and `adminUrl` (the ProcessWire admin; null for others,
 * network administrators too). `docsUrl` is the
 * documentation site ($config->docsUrl, DOCS_URL) for superusers (developers too) and website
 * admins; null for website editors and when not set. `astroUrl` is the Astro starter
 * ($config->astroUrl, ASTRO_URL) for developers (superusers with the developer role); null for
 * others and when not set.
 */
$apiRouter->requireLogin();
return [
	'items' => Websites::instance()->cmsWebsites(),
	'adminUrl' => Websites::instance()->canUseAdmin($user) ? $pages->get($config->adminRootPageID)->httpUrl() : null,
	'astroUrl' => $config->astroUrl && $user->isSuperuser() && $user->hasRole('developer') ? $config->astroUrl . '/' : null,
	'docsUrl' => $config->docsUrl && ($user->isSuperuser() || Websites::instance()->isWebsiteAdmin($user)) ? $config->docsUrl . '/' : null,
];
