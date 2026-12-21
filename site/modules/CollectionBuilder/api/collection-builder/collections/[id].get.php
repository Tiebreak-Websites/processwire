<?php namespace ProcessWire;

/**
 * One collection with its item fields (developers)
 *
 * `{ id, name, title, published, website, itemTemplate, itemLabel, items, columns, sharedTemplate, fields }`.
 * `fields`: the item template's fields in order as field definitions (the block builder's
 * format, see CollectionFields.php), each with `type` and `shared` (other templates using the
 * field: only its label, help text, required and width can change here). `tab`: a tab;
 * `other`: a field the builder can't edit, kept as is.
 */

// site/modules/CollectionBuilder/api/collection-builder/collections/[id].get.php → GET /api/collection-builder/collections/{id}/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(fn() => $apiModule->collection($apiModule->getCollection((int) $params['id'])));
