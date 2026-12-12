<?php

namespace ProcessWire;

/**
 * Send a new 2FA email code
 *
 * For the pending login, when the user gets codes by email. Once every 30 seconds.
 */
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => ['twoFactor' => $login->twoFactor()->resend()]);
