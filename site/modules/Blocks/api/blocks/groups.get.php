<?php namespace ProcessWire;

/**
 * Field groups for blocks
 *
 * Every FieldsetPage field (e.g. "button", "slider") as a group block types can use:
 * `{ items: [ { name, label, description, fields: [block field definitions] } ] }`
 * (BlockSchema::groupDef). A block field `{ "kind": "group", "field": "button" }` holds the
 * group's fields. Read by block forms (editors) and the block builder.
 */

// site/modules/Blocks/api/blocks/groups.get.php → GET /api/blocks/groups/

/** @var Blocks $apiModule */
$apiRouter->requireLogin();
return ['items' => $apiModule->groups()];
