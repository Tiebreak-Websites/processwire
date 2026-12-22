<?php

namespace ProcessWire;

/**
 * My passkeys
 *
 * The logged-in user's passkeys, newest first, with the relying party ID and the account's
 * user ID inside its passkeys (both for the Signal API).
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
return $run(function (Login $login) use ($user) {
	$passkeys = $login->passkeys();
	$passkeys->requireOn();
	return ['rpId' => $passkeys->rpId(), 'userId' => $passkeys->userId($user), 'items' => $passkeys->all($user)];
});
