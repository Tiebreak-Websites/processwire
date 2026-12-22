<?php namespace ProcessWire;

/**
 * Users of the network (CMS app)
 *
 * `items`: id, name, email, role (superuser, network-administrator, website-admin,
 * website-editor or null: no access), websites (names), aiAgent, active, self and
 * editable (superusers aren't; network administrators only for superusers).
 * `roles`: those you may give. `aiAgents`: whether users can be given AI access. For
 * superusers and network administrators.
 */
$run = require __DIR__ . '/_users.php';
return $run(fn(NetworkUsers $users) => ['items' => $users->items(), 'roles' => $users->assignableRoles(), 'aiAgents' => $users->hasAiAgents()]);
