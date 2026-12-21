<?php namespace ProcessWire;

/**
 * Delete an unused block type (developers)
 *
 * Moves it to the trash. 422 when blocks on pages use it.
 */

// site/modules/BlocksBuilder/api/blocks-builder/types/[id].delete.php → DELETE /api/blocks-builder/types/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(function () use ($apiModule, $params) {
	$apiModule->delete($apiModule->getType((int) $params['id']));
	return ['deleted' => true];
});
