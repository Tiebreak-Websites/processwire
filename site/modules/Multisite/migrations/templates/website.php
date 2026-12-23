<?php

namespace ProcessWire;

/**
 * Template: website
 *
 * One website: its settings, options and info. Its name is its API path (/api/{name}/).
 * Settings fields specific to websites are added in the admin; this file only adds the core
 * ones (additive). Its containers are created by hooks (site/modules/Multisite/hooks/websites/).
 */
return [
	'label' => 'Website',
	'icon' => 'globe',
	'fields' => [
		'title' => ['label' => 'Website name'],
		'logo',
		'link_url' => ['label' => 'Website URL', 'description' => 'Address of the website front end, e.g. https://acme.com'],
		'staging_url',
		'contact_email',
		'languages',
		'accent_color' => [
			'description' => 'Color of buttons and highlights in the CMS app while editing this website, e.g. #0f766e. Leave empty for the network\'s.',
		],
		'dashboard_hidden',
		'templates' => [
			'label' => 'Page templates',
			'description' => 'Templates this website offers for new pages.',
		],
	],
	'parentTemplates' => ['home'],
	// The core containers, then those already allowed: website modules' (WebsiteModule), which
	// Websites::installModule() adds and uninstallModule() takes off
	'childTemplates' => array_values(array_unique(array_merge(
		['website_pages', 'website_documents', 'website_menus', 'website_data_tables', 'website_collections', 'website_globals', 'website_blocks'],
		array_map(fn($id) => (string) wire()->templates->get((int) $id), wire()->templates->get('website')?->childTemplates ?? []),
	))),
	'noChangeTemplate' => 1,
];
