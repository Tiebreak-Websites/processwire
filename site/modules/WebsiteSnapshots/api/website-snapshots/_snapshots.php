<?php namespace ProcessWire;

/**
 * Shared by the snapshot endpoints: superusers only; the website from the URL; busy → 409,
 * unknown → 404
 *
 * @var WebsiteSnapshots $apiModule
 * @var User $user
 * @var array $params
 */
if (!$user->isLoggedin()) throw new ApiRouterException('Not authenticated', 401);
if (!$apiModule->canManage()) throw new ApiRouterException('Only superusers can manage website snapshots', 403);

/**
 * Run a call with the website of the URL, turning its errors into API errors
 */
return function (callable $fn) use ($apiModule, $params) {
	try {
		return $fn($apiModule->website((string) $params['website']));
	} catch (WebsiteRuleException $e) {
		throw new ApiRouterException($e->getMessage(), 409, $e->errors);
	} catch (Wire404Exception $e) {
		throw new ApiRouterException($e->getMessage(), 404);
	}
};
