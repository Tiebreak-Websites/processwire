<?php

namespace ProcessWire;

/**
 * Template: website
 *
 * One website: its settings, options and info. Its name is its API path (/api/{name}/).
 * Settings fields specific to websites are added in the admin; this file only adds the core
 * ones (additive). Its containers are created by a hook (site/hooks/).
 */
return [
	'label' => 'Website',
	'icon' => 'globe',
	'fields' => [
		'title' => ['label' => 'Website name'],
		'link_url' => ['label' => 'Website URL', 'description' => 'Address of the website front end, e.g. https://acme.com'],
		'contact_email',
		'languages',
		'accent_color',
		'dashboard_hidden',
		'templates' => [
			'label' => 'Page templates',
			'description' => 'Templates this website offers for new pages.',
		],
	],
	'parentTemplates' => ['home'],
	'childTemplates' => ['website_pages', 'website_documents', 'website_menus', 'website_data_tables', 'website_sheet_and_costs', 'website_collections', 'website_globals', 'website_blocks'],
	'noChangeTemplate' => 1,
];
