<?php

namespace ProcessWire;

/**
 * Ways to log in
 *
 * Which ways besides a password are on (module settings), for login screens to show their
 * buttons: passkeys, login links.
 */
$run = require __DIR__ . '/_run.php';
return $run(fn(Login $login) => $login->methods());
