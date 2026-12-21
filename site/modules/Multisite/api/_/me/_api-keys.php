<?php

namespace ProcessWire;

/**
 * Shared by the /api/me/api-keys/ endpoints: the logged-in user's own personal API keys
 *
 * Only a session (the CMS app) manages keys: a request made with an API key or an OAuth token
 * can't make, rename or revoke keys (403), so a leaked key can't make itself more keys.
 * Runs a call to the Auth module and turns its WireException (404, 422) into the API's error.
 *
 * $run = require __DIR__ . '/_api-keys.php';
 * return $run(fn(Auth $auth, User $user) => $auth->apiKeys($user));
 */

return function (callable $call) {
	/** @var ApiRouter $apiRouter */
	$apiRouter = wire()->modules->get('ApiRouter');
	$apiRouter->requireLogin();
	/** @var Auth $auth */
	$auth = wire()->modules->get('Auth');
	if ($auth->getApiKeyRequestUser()) {
		throw new ApiRouterException('API keys are managed in the CMS, logged in, not with an API key or app token', 403);
	}
	try {
		return $call($auth, wire()->user);
	} catch (WireException $e) {
		$code = (int) $e->getCode();
		throw new ApiRouterException($e->getMessage(), in_array($code, [404, 422], true) ? $code : 500);
	}
};
