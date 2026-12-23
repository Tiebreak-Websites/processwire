<?php namespace ProcessWire;

/**
 * One collection with its items' fields (developers)
 *
 * `{ id, name, title, published, hidden, website, items, itemLabel, titleLabel, columns, filled, schema: { fields } }`.
 */

// site/modules/BlocksBuilder/api/collections/[id].get.php → GET /api/blocks-builder/collections/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(fn() => $apiModule->collectionInfo($apiModule->getCollection((int) $params['id'])));
