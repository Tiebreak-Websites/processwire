<?php

namespace ProcessWire;

/**
 * Field: cms_sidebar_color
 *
 * The sidebar color of the CMS app's duo theme for the whole network (on the home page), as a
 * hex value; the theme keeps it dark so the sidebar's text stays readable. Empty:
 * VITE_CMS_SIDEBAR, else duo's dark gray. Read when the CMS app is built
 * (GET /api/cms/settings/), so a change shows after the next build.
 */
return [
	'type' => 'text',
	'label' => 'Sidebar color',
	'description' => 'Color of the CMS app\'s sidebar in the Duo theme, e.g. #1e293b. Light colors are darkened so the text stays readable. Shows after the CMS app is built again. Empty: VITE_CMS_SIDEBAR, else dark gray.',
	'maxlength' => 7,
	'pattern' => '^#[0-9a-fA-F]{6}$',
	'placeholder' => '#1e293b',
	'columnWidth' => 50,
];
