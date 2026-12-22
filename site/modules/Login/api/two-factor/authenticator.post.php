<?php

namespace ProcessWire;

/**
 * Start turning on the authenticator app
 *
 * A new secret with its otpauth:// URI and QR code (SVG data URI). Confirm with a code from
 * the app at POST /api/login/two-factor/authenticator/enable/ within 10 minutes.
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->setupAuthenticator($user));
