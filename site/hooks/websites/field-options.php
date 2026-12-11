<?php

namespace ProcessWire;

/**
 * Hook: site/websites-field-options
 *
 * Options of the website structure fields in forms:
 * - templates: the content templates (page templates of a website, item template of a collection)
 * - columns: the fields of the collection's item template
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
			$inputfield->set('tagsList', $websites->contentTemplates());

		} else if($name === 'columns') {
			$template = $page instanceof CollectionPage ? $page->itemTemplate() : null;
			$tags = [];
			if($template) {
				foreach($template->fieldgroup as $f) {
					/** @var Field $f */
					if($f->type instanceof FieldtypeFieldsetOpen) continue;
					$tags[$f->name] = $f->getLabel() ?: $f->name;
				}
			}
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
