<?php

namespace ProcessWire;

/**
 * Template: website_documents
 *
 * Documents container of a website ({website}/documents/), created when the
 * Documents module is installed or a website is added. Its "Children
 * sorted by" setting is the documents' order (manual: drag and drop in the CMS app). Optional:
 * delete or unpublish it to turn documents off for the website (the CMS app hides them, the public API
 * leaves them out).
 */
return [
	'label' => 'Documents',
	'icon' => 'file-pdf-o',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['document'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
