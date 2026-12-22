<?php namespace ProcessWire;

/**
 * Change a user (CMS app)
 *
 * Body: { email?, name?, role?, websites?, aiAgent?, active? }: only what is given changes.
 * active false: they can't log in. Not superusers, nor
 * network administrators unless you are a superuser (403), nor your own role and status (422).
 * Returns the user.
 */
$run = require dirname(__DIR__) . '/_users.php';
$data = $modules->get('Validation')->validate($body, [
	'email' => 'sometimes|required|email|max:255',
	'name' => 'sometimes|required|string|max:128',
	'role' => 'sometimes|required|in:' . implode(',', NetworkUsers::roles),
	'websites' => 'sometimes|array',
	'websites.*' => 'string|max:128',
	'aiAgent' => 'sometimes|boolean',
	'active' => 'sometimes|boolean',
]);
return $run(function (NetworkUsers $users) use ($data, $params) {
	$user = $users->get((int) $params['id']);
	$users->update($user, $data);
	return $users->item($user);
});
