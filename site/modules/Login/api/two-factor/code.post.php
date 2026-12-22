<?php

namespace ProcessWire;

/**
 * Email me a 2FA code
 *
 * For users with email codes, to confirm turning 2FA off. Once every 30 seconds.
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->sendCode($user));
