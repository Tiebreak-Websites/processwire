<?php

namespace ProcessWire;

/**
 * Field: staging_url
 *
 * Address of a website's staging front end, where changes are checked before they go live.
 * Shown on the website's dashboard in the CMS app (cmsWebsite() `stagingUrl`).
 */
return [
	'type' => 'URL',
	'label' => 'Staging URL',
	'description' => 'Address of the staging front end, e.g. https://staging.acme.com',
	'noRelative' => 1,
	'maxlength' => 1024,
	'columnWidth' => 50,
];
