<?php

namespace ProcessWire;

/**
 * Change my email address: confirm the new one
 *
 * Body: { code } from the email of POST /api/login/email/, valid for 10 minutes. Returns the new
 * { email }. 422 wrong code, 400 expired, 429 after 5 wrong codes.
 */
/** @var User $user */
$apiRouter->requireLogin();
if ($modules->get('Auth')->getApiKeyRequestUser()) {
	throw new ApiRouterException('Email addresses are changed in the CMS, logged in, not with an API key or app token', 403);
}
$code = is_string($body['code'] ?? null) ? $body['code'] : '';
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => ['email' => $login->account()->confirmEmail($user, $code)]);
