<?php namespace ProcessWire;

/**
 * The collections of a website (developers)
 *
 * `?website={name}`: `{ items: [ { id, name, title, published, itemTemplate, items, fields } ] }`
 * (`items`: number of items, `fields`: number of fields of the item template).
 */

// site/modules/CollectionBuilder/api/collection-builder/collections.get.php → GET /api/collection-builder/collections/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$website = (string) $input->get->text('website');
if ($website === '') throw new ApiRouterException('website is required', 422, ['website' => 'Required']);
return $run(fn() => ['items' => $apiModule->collections($apiModule->website($website))]);
