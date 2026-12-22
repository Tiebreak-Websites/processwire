<?php namespace ProcessWire;

/**
 * A user and how they log in (CMS app)
 *
 * As in the list, plus `signIn`: links (whether login links are on), passkeys and apiKeys. Not superusers, nor network
 * administrators unless you are a superuser (403).
 */
$run = require dirname(__DIR__) . '/_users.php';
return $run(function (NetworkUsers $users) use ($params) {
	$user = $users->get((int) $params['id']);
	return $users->item($user) + ['signIn' => $users->signIn($user)];
});
