<?php

namespace ProcessWire;

/**
 * Start turning on email codes
 *
 * Emails a code to the user's address. Confirm it at POST /api/login/two-factor/email/enable/.
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->setupEmail($user));
