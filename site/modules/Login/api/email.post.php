<?php

namespace ProcessWire;

/**
 * Change my email address
 *
 * Body: { email, current? }. current: see GET /api/login/password/. 422 with errors by field
 * (current, email); 429 after 5 wrong current passwords. Only when logged in: not with an API
 * key or app token (403).
 */
$apiRouter->requireLogin();
if ($modules->get('Auth')->getApiKeyRequestUser()) {
	throw new ApiRouterException('Email addresses are changed in the CMS, logged in, not with an API key or app token', 403);
}
$data = $modules->get('Validation')->validate($body, [
	'email' => 'required|email|max:255',
	'current' => 'sometimes|string|max:128',
]);
$run = require __DIR__ . '/_run.php';
return $run(function (Login $login) use ($user, $data) {
	$login->account()->changeEmail($user, (string) ($data['current'] ?? ''), $data['email']);
	return ['success' => true];
});
