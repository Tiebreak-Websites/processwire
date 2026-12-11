<?php namespace ProcessWire;

/**
 * The page at a path
 *
 * `?path=/about/team/` (a path in the website, "/" is the home page, or the full ProcessWire
 * path "/example/pages/about/team/") returns the same as `GET /api/{website}/pages/{id}/`.
 * Same as `pages/?path=`. For server-side rendering; static builds use `static-paths`.
 */
$query = $modules->get('Validation')->validate($input->get->getArray(), [
	'path' => 'required|max:2048',
]);
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($query) {
	$page = $api->findByPath((string) $query['path']);
	if (!$page) throw new ApiRouterException('Page not found', 404);
	return $api->page($page);
});
