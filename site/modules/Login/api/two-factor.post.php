<?php

namespace ProcessWire;

/**
 * Finish logging in with a 2FA code
 *
 * Body: { code } (from the authenticator app or the email, or a recovery code). After a login
 * that answered { authenticated: false, twoFactor: {…} } (POST /api/auth/login/ or
 * /api/login/link/). Logs in and answers as POST /api/auth/login/. 401 wrong code, 400 the
 * login expired (10 minutes), 429 too many wrong codes (5): log in again.
 */
$code = is_string($body['code'] ?? null) ? $body['code'] : '';
if (trim($code) === '') throw new ApiRouterException('Enter the code', 422, ['code' => 'Enter the code']);
$run = require __DIR__ . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->verify($code));
