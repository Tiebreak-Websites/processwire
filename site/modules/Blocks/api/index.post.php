<?php namespace ProcessWire;

/**
 * Add a block to a page
 *
 * `{ "page": 1052, "block": 1044 }`: appends an empty block of that block type (of the page's
 * website) to the page's blocks and returns it like JsonApi's repeater items (`{ id, fields }`),
 * so files can be uploaded to it right away (`POST /api/pw/pages/{id}/files/images/`). An empty
 * block is a placeholder: the public API leaves it out. Saving the page without it deletes it.
 * 403 when the user can't edit the page's blocks, 422 for a block type of another website.
 */

// site/modules/Blocks/api/index.post.php → POST /api/blocks/

/** @var Blocks $apiModule */
$apiRouter->requireLogin();
$data = $modules->get('Validation')->validate($body, [
	'page' => 'required|integer',
	'block' => 'required|integer',
]);
try {
	$item = $apiModule->add($pages->get((int) $data['page']), $pages->get((int) $data['block']));
} catch (WirePermissionException $e) {
	throw new ApiRouterException($e->getMessage(), 403);
} catch (WebsiteRuleException $e) {
	throw new ApiRouterException('Validation failed', 422, $e->errors);
}
$apiRouter->json([
	'id' => $item->id,
	'fields' => $modules->get('JsonApi')->formatValues($item),
], 201);
