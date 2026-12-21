<?php namespace ProcessWire;

/**
 * Create a collection (developers)
 *
 * A collection page under the website's `collections/`, with its own new item template
 * (`itemTemplate`, labelled `itemLabel`: what one item is called, default "{title} item"; holding `title`; allowed only under collection pages),
 * or with `existing: true`, the existing item template `itemTemplate` (one of GET templates/,
 * tagged "collections"), shared with the collections using it. Fields are added or changed
 * next with PATCH. 201 with the collection (as GET collections/{id}/).
 */

// site/modules/CollectionBuilder/api/collection-builder/collections.post.php → POST /api/collection-builder/collections/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'title' => 'required|string|max:255',
	'name' => 'sometimes|string|max:128',
	'itemTemplate' => 'required|string|max:64',
	'itemLabel' => 'sometimes|string|max:255',
	'existing' => 'sometimes|boolean',
]);
$collection = $run(fn() => $apiModule->create(
	$apiModule->website((string) $data['website']),
	(string) $data['title'],
	(string) ($data['name'] ?? ''),
	(string) $data['itemTemplate'],
	(string) ($data['itemLabel'] ?? ''),
	(bool) ($data['existing'] ?? false),
));
$apiRouter->json($apiModule->collection($collection), 201);
