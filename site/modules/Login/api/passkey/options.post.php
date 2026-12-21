<?php

namespace ProcessWire;

/**
 * Start logging in with a passkey
 *
 * Options for navigator.credentials.get() (PublicKeyCredentialRequestOptionsJSON: decode with
 * PublicKeyCredential.parseRequestOptionsFromJSON()). The challenge is kept in the session for
 * 5 minutes; send the answer to POST /api/login/passkey/.
 */
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->passkeys()->loginOptions());
