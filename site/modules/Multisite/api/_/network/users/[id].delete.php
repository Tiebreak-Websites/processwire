<?php namespace ProcessWire;

/**
 * Delete a user (CMS app)
 *
 * For good: users have no trash. The content they made stays. Not superusers, nor
 * network administrators unless you are a superuser (403), nor yourself (422).
 */
$run = require dirname(__DIR__) . '/_users.php';
return $run(function (NetworkUsers $users) use ($params) {
	$users->delete($users->get((int) $params['id']));
	return ['success' => true];
});
