<?php

namespace ProcessWire;

/**
 * Add a passkey
 *
 * Body: { credential, name? } (PublicKeyCredential.toJSON() of navigator.credentials.create(),
 * optional name; default: the provider's name, such as "iCloud Keychain"). Returns the passkey (201).
 */
/** @var User $user */
$apiRouter->requireSession();
$credential = $body['credential'] ?? null;
if (!is_array($credential)) throw new ApiRouterException('Send the passkey as credential', 422, ['credential' => 'Required']);
$name = is_string($body['name'] ?? null) ? $body['name'] : '';
$run = require dirname(__DIR__) . '/_run.php';
$item = $run(fn(Login $login) => $login->passkeys()->register($user, $credential, $name));
$apiRouter->json($item, 201);
