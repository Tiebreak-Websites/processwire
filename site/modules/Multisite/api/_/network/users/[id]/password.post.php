<?php namespace ProcessWire;

/**
 * Give a user a new password (CMS app)
 *
 * Body: { password }, with the ProcessWire admin's requirements (422). Ends their sessions. Not
 * your own (422).
 */
$run = require dirname(__DIR__, 2) . '/_users.php';
$data = $modules->get('Validation')->validate($body, ['password' => 'required|string|max:128']);
return $run(function (NetworkUsers $users) use ($data, $params) {
	$users->setPassword($users->getForSignIn((int) $params['id']), $data['password']);
	return ['success' => true];
});
