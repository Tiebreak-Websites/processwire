<?php namespace ProcessWire;

/**
 * Field groups for blocks (CMS app)
 *
 * Every FieldsetPage field (e.g. "button", "slider") as a group block types can use:
 * `[ { name, label, description, fields: [block field definitions] } ]`
 * (BlockSchema::groupDef). A block field
 * `{ "kind": "group", "field": "button" }` holds the group's fields.
 */
$apiRouter->requireLogin();
return ['items' => BlockSchema::groups()];
