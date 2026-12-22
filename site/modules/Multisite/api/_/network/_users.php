<?php namespace ProcessWire;

/**
 * Shared by the /api/network/users/ endpoints: who may manage users, and NetworkUsers' errors
 *
 * As _network.php (superusers and network administrators), and only logged in to the CMS app:
 * a leaked API key or an AI app can't make itself users.
 *
 * $run = require __DIR__ . '/_users.php';
 * return $run(fn(NetworkUsers $users) => …);
 */
$network = require __DIR__ . '/_network.php';
$auth = wire()->modules->get('Auth');
/** @var Auth $auth */
if ($auth->getApiKeyRequestUser()) {
	throw new ApiRouterException('Users are managed in the CMS, logged in, not with an API key or app token', 403);
}

return function (callable $call) use ($network) {
	try {
		return $network(fn() => $call(wire(new NetworkUsers())));
	} catch (Wire404Exception $e) {
		throw new ApiRouterException($e->getMessage(), 404);
	} catch (WirePermissionException $e) {
		throw new ApiRouterException($e->getMessage(), 403);
	} catch (ApiRouterException $e) {
		throw $e;
	} catch (WireException $e) {
		// The Login and Auth modules' errors have an HTTP status as code
		if ($e->getCode() < 400 || $e->getCode() > 599) throw $e;
		throw new ApiRouterException($e->getMessage(), $e->getCode());
	}
};
