<?php namespace ProcessWire;

/**
 * Create a collection (developers)
 *
 * A collection page under the website's `collections/`, with its own new item template
 * (`itemTemplate`, labelled `itemLabel`: what one item is called, default "{title} item"; holding `title`; allowed only under collection pages). Its fields are
 * added next with PATCH. 201 with the collection (as GET collections/{id}/).
 */

// site/modules/CollectionBuilder/api/collections.post.php → POST /api/collection-builder/collections/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'title' => 'required|string|max:255',
	'name' => 'sometimes|string|max:128',
	'itemTemplate' => 'required|string|max:64',
	'itemLabel' => 'sometimes|string|max:255',
]);
$collection = $run(fn() => $apiModule->create(
	$apiModule->website((string) $data['website']),
	(string) $data['title'],
	(string) ($data['name'] ?? ''),
	(string) $data['itemTemplate'],
	(string) ($data['itemLabel'] ?? ''),
));
$apiRouter->json($apiModule->collection($collection), 201);
