<?php

namespace ProcessWire;

/**
 * Log in with a passkey
 *
 * Body: { credential } (PublicKeyCredential.toJSON() of navigator.credentials.get()). Logs in
 * and answers as POST /api/auth/login/ (user, access, new CSRF token). A passkey is both
 * factors: no 2FA code. 404 when the passkey isn't known here (removed): the client can tell
 * the passkey provider with PublicKeyCredential.signalUnknownCredential().
 */
$credential = $body['credential'] ?? null;
if (!is_array($credential)) throw new ApiRouterException('Send the passkey as credential', 422, ['credential' => 'Required']);
$run = require __DIR__ . '/_run.php';
return $run(fn(Login $login) => $login->finish($login->passkeys()->verify($credential), 'passkey'));
