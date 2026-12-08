<?php

namespace ProcessWire;

/**
 * Hook: site/websites-block-type-options
 *
 * The block field (block type of a block on a page) offers the block types of the page's
 * website only.
 */

return [
	'hook' => 'InputfieldPage::getSelectablePages',
	'handler' => function (HookEvent $event) {
		/** @var InputfieldPage $inputfield */
		$inputfield = $event->object;
		if($inputfield->hasField?->name !== 'block') return;
		$page = $event->arguments(0);
		$selectable = $event->return;
		if(!$page instanceof Page || !$selectable instanceof PageArray) return;
		$websites = Websites::instance();
		$website = $websites->websiteOf($page);
		foreach($selectable as $item) {
			if(!$website || !Websites::same($websites->websiteOf($item), $website)) $selectable->remove($item);
		}
	},
];
