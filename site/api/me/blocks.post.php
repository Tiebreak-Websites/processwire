<?php namespace ProcessWire;

/**
 * Add a block to a page (CMS app)
 *
 * `{ "page": 1052, "block": 1044 }`: appends an empty block of that block type to the page's
 * blocks and returns it like JsonApi's repeater items (`{ id, fields }`), so files can be
 * uploaded to it right away. An empty block is a placeholder: the public API leaves it out.
 * Removing it from the page's blocks (saving the page without it) deletes it.
 */
$apiRouter->requireLogin();
$data = $modules->get('Validation')->validate($body, [
	'page' => 'required|integer',
	'block' => 'required|integer',
]);

$page = $pages->get((int) $data['page']);
if (!$page->id || !$page->template->hasField('blocks') || !$page->editable('blocks')) {
	throw new ApiRouterException('Not allowed to add blocks to this page', 403);
}
$websites = Websites::instance();
$type = $pages->get((int) $data['block']);
if (!$type->id || $type->template->name !== 'block' || !Websites::same($websites->websiteOf($type), $websites->websiteOf($page))) {
	throw new ApiRouterException('Validation failed', 422, ['block' => 'Not a block type of this website']);
}

$page->of(false);
$item = $page->getUnformatted('blocks')->getNewItem();
$item->of(false);
$item->block = $type;
$item->json_data = '';
$item->save();
$page->save('blocks');

$apiRouter->json([
	'id' => $item->id,
	'fields' => $modules->get('JsonApi')->formatValues($item),
], 201);
