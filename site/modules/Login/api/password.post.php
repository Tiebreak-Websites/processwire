<?php

namespace ProcessWire;

/**
 * Change my password
 *
 * Body: { password, current? }. current: see GET. 422 with errors by field (current, password);
 * 429 after 5 wrong current passwords. Ends the user's other sessions, not this one. Only when
 * logged in: not with an API key or app token (403).
 */
/** @var User $user */
$apiRouter->requireLogin();
if ($modules->get('Auth')->getApiKeyRequestUser()) {
	throw new ApiRouterException('Passwords are changed in the CMS, logged in, not with an API key or app token', 403);
}
$data = $modules->get('Validation')->validate($body, [
	'password' => 'required|string|max:128',
	'current' => 'sometimes|string|max:128',
]);
$run = require __DIR__ . '/_run.php';
return $run(function (Login $login) use ($user, $data) {
	$login->account()->changePassword($user, (string) ($data['current'] ?? ''), $data['password']);
	return ['success' => true];
});
