<?php

namespace ProcessWire;

/**
 * Remove a passkey
 *
 * One of the logged-in user's passkeys: it can no longer log in. Tell the passkey provider
 * with PublicKeyCredential.signalAllAcceptedCredentials() (GET /api/login/passkeys/).
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
$run(fn(Login $login) => $login->passkeys()->delete($user, (int) $params['id']));
return ['success' => true];
