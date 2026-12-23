<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-field-options
 *
 * Options of the website structure fields in forms:
 * - templates: page templates of a website
 * - columns: the fields of the collection's items (its schema)
 * - link_page: pages of the menu item's website
 * - data_table: data tables of the page's website
 */

return [
	'hook' => 'Field::getInputfield',
	'handler' => function (HookEvent $event) {
		/** @var Field $field */
		$field = $event->object;
		$name = $field->name;
		if($name !== 'templates' && $name !== 'columns' && $name !== 'link_page' && $name !== 'data_table') return;
		$inputfield = $event->return;
		$page = $event->arguments(0);
		if(!$inputfield instanceof Inputfield || !$page instanceof Page) return;
		$websites = Websites::instance();

		if($name === 'templates') {
			$inputfield->set('tagsList', $websites->pageTemplateOptions());

		} else if($name === 'columns') {
			$schema = $page instanceof CollectionPage ? $page->schema() : ['fields' => []];
			$tags = ['title' => $schema['titleLabel'] ?? 'Title'];
			foreach($schema['fields'] as $def) if($def['kind'] !== 'tab') $tags[$def['name']] = $def['label'];
			$tags['created'] = 'Date created';
			$tags['modified'] = 'Date modified';
			$inputfield->set('tagsList', $tags);

		} else {
			$website = $websites->websiteOf($page);
			$container = $website ? $website->container($name === 'data_table' ? 'data-tables' : 'pages') : null;
			if($container && $container->id) $inputfield->set('parent_id', $container->id);
		}
	},
];
