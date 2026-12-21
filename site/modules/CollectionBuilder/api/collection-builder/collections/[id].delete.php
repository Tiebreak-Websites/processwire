<?php namespace ProcessWire;

/**
 * Delete an empty collection (developers)
 *
 * Deletes the collection page and its item template when nothing else uses it. Its fields
 * stay in the field library. 422 when it has items.
 */

// site/modules/CollectionBuilder/api/collection-builder/collections/[id].delete.php → DELETE /api/collection-builder/collections/{id}/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(function () use ($apiModule, $params) {
	$apiModule->delete($apiModule->getCollection((int) $params['id']));
	return ['deleted' => true];
});
