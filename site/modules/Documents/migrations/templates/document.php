<?php

namespace ProcessWire;

/**
 * Template: document
 *
 * A document of a website (terms, privacy policy, price list): title, summary (listings), rich
 * text and an optional PDF version (Content tab), then the SEO tab. A PDF per language: pdf_es…,
 * language alternate fields added after pdf by the module's afterData.php. Front ends show them
 * at their own URLs (e.g. /documents/{name}/), not in the pages tree. See site/AGENTS.md.
 */
return [
	'label' => 'Document',
	'icon' => 'file-pdf-o',
	'fields' => [
		'title',
		'default_inactive',
		'summary' => ['description' => 'A short introduction, shown in the list of documents.'],
		'body' => ['label' => 'Text'],
		'pdf' => ['label' => 'PDF version', 'description' => 'Optional: offered for download next to the text.'],
		'tab_seo',
		'seo',
		'tab_seo_END',
	],
	'parentTemplates' => ['website_documents'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
