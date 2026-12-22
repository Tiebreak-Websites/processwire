<?php namespace ProcessWire;

/**
 * Remove a user's passkey (CMS app)
 *
 * A lost or old device. Not your own (422): Account does that. Returns `signIn`.
 */
$run = require dirname(__DIR__, 3) . '/_users.php';
return $run(function (NetworkUsers $users) use ($params) {
	$user = $users->getForSignIn((int) $params['id']);
	$users->removePasskey($user, (int) $params['passkey']);
	return $users->signIn($user);
});
