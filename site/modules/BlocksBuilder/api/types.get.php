<?php namespace ProcessWire;

/**
 * The block types of a website (developers)
 *
 * `?website={name}`: `{ items: [ { id, name, title, published, website, usage, schema } ] }`
 * (`usage`: blocks on pages using the type; `schema`: `{ fields }`, site/modules/Multisite/classes/BlockSchema.php).
 */

// site/modules/BlocksBuilder/api/types.get.php → GET /api/blocks-builder/types/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$website = (string) $input->get->text('website');
if ($website === '') throw new ApiRouterException('website is required', 422, ['website' => 'Required']);
return $run(fn() => ['items' => $apiModule->types($apiModule->website($website))]);
