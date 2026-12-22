<?php namespace ProcessWire;

/**
 * Page templates a website can offer (CMS app)
 *
 * `items`: name, label and `default` (offered by a new website unless others are chosen: the
 * core ones). For superusers and network administrators.
 */
$run = require __DIR__ . '/_network.php';
return $run(function (Websites $websites) {
	$items = [];
	foreach ($websites->pageTemplateOptions() as $name => $label) {
		$items[] = ['name' => $name, 'label' => $label, 'default' => in_array($name, WebsitePage::pageTemplateOrder, true)];
	}
	return ['items' => $items];
});
