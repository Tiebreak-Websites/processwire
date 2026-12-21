<?php namespace ProcessWire;
// site/modules/Multisite/api/_/cms/settings.get.php → GET /api/cms/settings/

/**
 * Network settings of the CMS app
 *
 * The settings on the home page (ProcessWire admin, Pages → Home) for the whole network:
 * `name`, the brand (the home page's title; empty while it is "Home"), `theme`, the CMS app's theme (a file name in cms/src/themes/, e.g. "duo"), and
 * `accentColor`, its accent color (#rrggbb), and `sidebarColor`, the sidebar color of the duo
 * theme (#rrggbb). Empty strings when not set. Read when the CMS app is built
 * (cms/vite.config.ts), which uses VITE_CMS_NAME, VITE_CMS_THEME, VITE_CMS_ACCENT and VITE_CMS_SIDEBAR for
 * empty ones;
 * a change shows after the next build. Public: the build has no session, and nothing here is
 * secret.
 */
$home = $pages->get(1);
$theme = $home->template->hasField('cms_theme') ? $home->getUnformatted('cms_theme') : null;
return [
	'name' => Websites::instance()->brandName(),
	'theme' => $theme instanceof SelectableOptionArray && $theme->count() ? (string) $theme->first()->value : '',
	'accentColor' => Websites::instance()->accentColor($home),
	'sidebarColor' => preg_match('/^#[0-9a-fA-F]{6}$/', $sidebar = trim((string) $home->getUnformatted('cms_sidebar_color'))) ? strtolower($sidebar) : '',
];
