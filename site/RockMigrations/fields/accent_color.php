<?php

namespace ProcessWire;

/**
 * Field: accent_color
 *
 * A website's accent color in the CMS app (buttons, links, the sidebar highlight), as a hex
 * value. Empty: the CMS theme's own accent.
 */
return [
	'type' => 'text',
	'label' => 'Accent color',
	'description' => 'Color of buttons and highlights in the CMS while editing this website, e.g. #0f766e. Leave empty for the default.',
	'maxlength' => 7,
	'pattern' => '^#[0-9a-fA-F]{6}$',
	'placeholder' => '#0f766e',
	'columnWidth' => 50,
];
