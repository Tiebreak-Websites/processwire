<?php

namespace ProcessWire;

/**
 * Field: seo
 *
 * Search engine and social sharing data of a page: a field group (FieldsetPage) reusing the
 * title, summary and image fields: $page->seo->title, ->summary, ->image. Empty title or
 * description: front ends fall back to the page's (the public API does).
 */
return [
	'type' => 'FieldsetPage',
	'label' => 'SEO',
	'fields' => [
		'title' => [
			'label' => 'SEO title',
			'description' => 'Shown in search results and when the page is shared. Empty: the page title.',
			'required' => 0,
		],
		'summary' => [
			'label' => 'Description',
			'description' => 'Shown in search results and when the page is shared.',
		],
		'image' => [
			'label' => 'Social image',
			'description' => 'Shown when the page is shared (e.g. 1200 × 630).',
		],
	],
];
