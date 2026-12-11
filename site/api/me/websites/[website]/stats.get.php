<?php namespace ProcessWire;

/**
 * Content counts of one website (CMS app dashboard)
 *
 * { pages, documents, collections, dataTables, globals, menus }: each { total, unpublished }, of
 * the pages under the website's container (pages: the whole tree; menus: the menus, not their
 * items); collections: { name, total, unpublished } per collection, its items. A section the website doesn't have (documents or data
 * tables turned off) is null. Superusers and the website's users only.
 */
$apiRouter->requireLogin();
$websites = Websites::instance();
$website = $pages->get('parent=1, template=website, include=all, name=' . $sanitizer->pageName($params['website']));
if(!$website instanceof WebsitePage || !$website->id || $website->isTrash()) throw new ApiRouterException('Website not found', 404);
if(!$user->isSuperuser() && !$websites->hasWebsite($website)) throw new ApiRouterException('Website not found', 404);

/**
 * Pages in a container's tree (children only when $children), and how many are unpublished
 */
$count = function(Page $container, bool $deep = false) use ($pages): ?array {
	if(!$container->id) return null;
	$where = ($deep ? 'has_parent=' : 'parent=') . $container->id . ', include=all';
	return [
		'total' => $pages->count($where),
		'unpublished' => $pages->count("$where, status=unpublished"),
	];
};
$on = fn(Page $c) => $c->id && !$c->isUnpublished();

$collections = [];
foreach($website->container('collections')->children('include=all') as $collection) {
	$collections[] = ['name' => $collection->name] + $count($collection);
}
$documents = $website->container('documents');
$tables = $website->container('data-tables');
return [
	'pages' => $count($website->container('pages'), true),
	'documents' => $on($documents) ? $count($documents) : null,
	'collections' => $collections,
	'dataTables' => $on($tables) ? $count($tables) : null,
	'globals' => $count($website->container('globals')),
	'menus' => $count($website->container('menus')),
];
