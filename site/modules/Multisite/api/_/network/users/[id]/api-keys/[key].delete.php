<?php namespace ProcessWire;

/**
 * Revoke a user's API key (CMS app)
 *
 * It stops working at once. Not your own (422): Account does that. Returns `signIn`.
 */
$run = require dirname(__DIR__, 3) . '/_users.php';
return $run(function (NetworkUsers $users) use ($params) {
	$user = $users->getForSignIn((int) $params['id']);
	$users->revokeApiKey($user, (int) $params['key']);
	return $users->signIn($user);
});
