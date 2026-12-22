<?php namespace ProcessWire;

/**
 * Email a user where to log in (CMS app)
 *
 * The page that emails them a login link. 422 when they can't log in that way (inactive, no
 * address, login links turned off).
 */
$run = require dirname(__DIR__, 2) . '/_users.php';
return $run(function (NetworkUsers $users) use ($params) {
	if (!$users->invite($users->get((int) $params['id']))) throw new ApiRouterException('The email could not be sent', 502);
	return ['success' => true];
});
