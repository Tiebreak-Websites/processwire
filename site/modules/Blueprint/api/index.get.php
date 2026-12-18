<?php namespace ProcessWire;

/**
 * Blueprint in your websites
 *
 * `websites` [ { name, title, on, items } ]: the websites you work on, whether the Blueprint
 * module is on for each (its blueprint page exists and is published) and its number of items.
 * For logged-in CMS users; an example of a module endpoint outside the public website API.
 */
$apiRouter->requireLogin();
/** @var Blueprint $apiModule */
$out = [];
foreach (Websites::instance()->cmsWebsites() as $site) {
	$website = $pages->get($site['id']);
	if (!$website instanceof WebsitePage) continue;
	$container = $website->container(Blueprint::name);
	$items = $apiModule->items($website);
	$out[] = [
		'name' => $website->name,
		'title' => $site['title'],
		'on' => $container->id > 0 && !$container->isUnpublished(),
		'items' => $items->id ? $items->numChildren(false) : 0,
	];
}
return ['websites' => $out];
