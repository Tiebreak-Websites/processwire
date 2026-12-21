<?php

namespace ProcessWire;

/**
 * Field: accent_color
 *
 * The CMS app's accent color (buttons, links, the sidebar highlight) for the whole network, as a
 * hex value, on the home page (network settings). Not per website. Empty: VITE_CMS_ACCENT, else
 * the CMS theme's own accent.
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
