<?php

namespace ProcessWire;

/**
 * Field: logo
 *
 * The logo of a website, on its card in the CMS app's Network → Websites (cmsWebsites() `logo`)
 * and in the public API's website `settings`. SVG too: served as it is, never resized.
 */
return [
	'type' => 'image',
	'label' => 'Logo',
	'description' => 'Shown in the list of websites in the CMS and available to the website\'s front end. SVG, or PNG with a transparent background.',
	'extensions' => 'svg png webp jpg jpeg gif',
	'maxFiles' => 1,
	'outputFormat' => 2,
	'descriptionRows' => 1,
];
