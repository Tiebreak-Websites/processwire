<?php

namespace ProcessWire;

/**
 * Start adding a passkey
 *
 * Options for navigator.credentials.create() (PublicKeyCredentialCreationOptionsJSON: decode
 * with PublicKeyCredential.parseCreationOptionsFromJSON()) for the logged-in user. Send the
 * answer to POST /api/login/passkeys/ within 5 minutes.
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->passkeys()->registrationOptions($user));
