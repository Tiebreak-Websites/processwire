<?php namespace ProcessWire;

/**
 * The page at a path
 *
 * `?path=/about/team/` (a path in the website, as in `routes`; "/" is the home page) returns
 * the same as `GET /api/{website}/pages/{id}/`. For server-side rendering; static builds use
 * the routes from `common` or `pages`.
 */
$query = $modules->get('Validation')->validate($input->get->getArray(), [
	'path' => 'required|max:2048',
]);
$api = WebsiteApi::forRequest($params['website']);
$page = $api->findByPath((string) $query['path']);
if (!$page) throw new ApiRouterException('Page not found', 404);
return $api->page($page);
