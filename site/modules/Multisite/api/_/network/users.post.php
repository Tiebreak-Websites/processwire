<?php namespace ProcessWire;

/**
 * Add a user (CMS app)
 *
 * Body: { email, name, role, websites?, aiAgent?, password?, invite? }. role: network-administrator (superusers only),
 * website-admin or website-editor; websites: names (website roles). Without a password they
 * log in with a link by email. `invite`: email them where to log in. 201 with the user and `invited`.
 */
$run = require __DIR__ . '/_users.php';
$data = $modules->get('Validation')->validate($body, [
	'email' => 'required|email|max:255',
	'name' => 'required|string|max:128',
	'role' => 'required|in:' . implode(',', NetworkUsers::roles),
	'websites' => 'sometimes|array',
	'websites.*' => 'string|max:128',
	'aiAgent' => 'sometimes|boolean',
	'password' => 'sometimes|string|max:128',
	'invite' => 'sometimes|boolean',
]);
$invite = !empty($data['invite']);
unset($data['invite']);
$result = $run(function (NetworkUsers $users) use ($data, $invite) {
	$user = $users->add($data);
	$invited = false;
	// The user exists by now: an invitation that can't be sent is no error
	if ($invite) {
		try {
			$invited = $users->invite($user);
		} catch (WebsiteRuleException) {
		}
	}
	return $users->item($user) + ['invited' => $invited];
});
$apiRouter->json($result, 201);
