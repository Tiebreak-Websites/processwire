<?php namespace ProcessWire;

/**
 * The globals of a website (developers)
 *
 * `?website={name}`: `{ items: [ { id, name, title, published, hidden, website, filled, schema } ] }`
 * (`filled`: names of fields with a value; `schema`: `{ fields }`, site/classes/BlockSchema.php).
 * Their values are read and written through JsonApi (`json_data`, `images`, `files`).
 */

// site/modules/BlocksBuilder/api/blocks-builder/globals.get.php → GET /api/blocks-builder/globals/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$website = (string) $input->get->text('website');
if ($website === '') throw new ApiRouterException('website is required', 422, ['website' => 'Required']);
return $run(fn() => ['items' => $apiModule->globals($apiModule->website($website))]);
