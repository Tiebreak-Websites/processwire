<?php namespace ProcessWire;

/**
 * After the seed's import: delete every user but the superuser, and give it a new password
 *
 * The seed's users and their passwords are in the repository, so they must not stay. Used by
 * setup.sh and docker/processwire/entrypoint.sh. The new password comes on stdin, so it never
 * appears in a process list; its strength isn't checked. Run from the ProcessWire root:
 *
 *   printf '%s' "$password" | php reset-users.php [superuser name]
 *
 * Without a name: the install's first superuser.
 */

if(PHP_SAPI !== 'cli') exit(1);
$pass = (string) stream_get_contents(STDIN);
if($pass === '') {
	fwrite(STDERR, "No password given\n");
	exit(1);
}

include getcwd() . '/index.php';
/** @var ProcessWire $wire */
$users = $wire->users;
$name = $wire->sanitizer->pageName((string) ($argv[1] ?? ''));
$admin = $users->get($name !== '' ? "name=$name" : (int) $wire->config->superUserPageID);
// The role itself: network administrators are superusers for isSuperuser()
if(!$admin->id || !$admin->hasRole('superuser')) {
	fwrite(STDERR, "No such superuser\n");
	exit(1);
}
$users->setCurrentUser($admin);

$admin->of(false);
$admin->pass = $pass;
$users->save($admin);

$keep = [$admin->id, (int) $wire->config->guestUserPageID];
$deleted = 0;
foreach($users->find('include=all') as $user) {
	if(in_array($user->id, $keep, true)) continue;
	$users->delete($user);
	$deleted++;
}
$left = $users->count('include=all, id!=' . implode('|', $keep));
if($left) {
	fwrite(STDERR, "$left user(s) could not be deleted\n");
	exit(1);
}
echo "$deleted user(s) of the seed deleted, new password for '$admin->name'\n";
