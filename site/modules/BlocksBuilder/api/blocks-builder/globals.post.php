<?php namespace ProcessWire;

/**
 * Create a global (developers)
 *
 * A `global` page under the website's `globals/`, without fields (they are set next with
 * PATCH). `name` (its name in the API) defaults to one made from the title. 201 with the
 * global (as GET globals/{id}/).
 */

// site/modules/BlocksBuilder/api/blocks-builder/globals.post.php → POST /api/blocks-builder/globals/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'title' => 'required|string|max:255',
	'name' => 'sometimes|string|max:128',
]);
$global = $run(fn() => $apiModule->createGlobal($apiModule->website((string) $data['website']), (string) $data['title'], (string) ($data['name'] ?? '')));
$apiRouter->json($apiModule->globalInfo($global), 201);
