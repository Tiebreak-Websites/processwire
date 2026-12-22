<?php

namespace ProcessWire;

/**
 * Turn on the authenticator app
 *
 * Body: { code } shown by the app for the new secret. Returns the 2FA settings plus
 * recoveryCodes, shown once.
 */
/** @var User $user */
$apiRouter->requireSession();
$code = is_string($body['code'] ?? null) ? $body['code'] : '';
$run = require dirname(__DIR__, 2) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->enableAuthenticator($user, $code));
