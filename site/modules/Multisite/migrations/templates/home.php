<?php

namespace ProcessWire;

/**
 * Template: home
 *
 * The root page. Not a website: its children are the websites. It holds the network
 * settings: the brand name (its title), the CMS app's theme, accent color and duo sidebar color (GET /api/cms/settings/, read when the CMS app
 * is built). An exact field list (`fields-`): fields not listed here are removed.
 */
return [
	'fields-' => [
		'title' => [
			'label' => 'Brand name',
			'description' => 'Name of the CMS app (login, sidebar, browser tab), its documentation, login emails and the MCP server. Shows in the CMS app after it is built again. "Home": VITE_CMS_NAME, else "CMS".',
		],
		'cms_theme',
		'accent_color' => [
			'description' => 'Color of buttons and highlights in the CMS app for every website, e.g. #0f766e. A website\'s own accent color replaces it. Shows after the CMS app is built again. Empty: VITE_CMS_ACCENT, else the theme\'s.',
		],
		// The duo theme only (option 2 of cms_theme)
		'cms_sidebar_color' => ['showIf' => 'cms_theme=2'],
	],
	'childTemplates' => ['website'],
];
