<?php

namespace ProcessWire;

/**
 * Field: accent_color
 *
 * The CMS app's accent color (buttons, links, the sidebar highlight), as a hex value. On the home
 * page (network settings) for the whole network, built into the app; empty: VITE_CMS_ACCENT, else
 * the CMS theme's own accent. On a website: replaces the network's while that website is open,
 * at once (Websites::cmsWebsites()); empty: the network's.
 */
return [
	'type' => 'text',
	'label' => 'Accent color',
	'description' => 'Color of buttons and highlights in the CMS app, e.g. #0f766e. Leave empty for the default.',
	'maxlength' => 7,
	'pattern' => '^#[0-9a-fA-F]{6}$',
	'placeholder' => '#0f766e',
	'columnWidth' => 50,
];
