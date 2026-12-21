<?php namespace ProcessWire;

/**
 * One custom page with its schema (developers)
 *
 * `{ id, name, title, path, published, hidden, website, filled, schema: { fields } }`.
 */

// site/modules/BlocksBuilder/api/blocks-builder/custom-pages/[id].get.php → GET /api/blocks-builder/custom-pages/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(fn() => $apiModule->customPageInfo($apiModule->getCustomPage((int) $params['id'])));
