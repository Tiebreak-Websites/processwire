<?php namespace ProcessWire;

/**
 * WordPress migration from the command line: the same steps as Setup → WordPress migration
 *
 *   ddev exec php site/modules/WordPressMigration/cli.php scan    <website> <https://…/wp-json/>
 *   ddev exec php site/modules/WordPressMigration/cli.php plan    <website> [--decisions=path.json]
 *   ddev exec php site/modules/WordPressMigration/cli.php report  <website>
 *   ddev exec php site/modules/WordPressMigration/cli.php migrate <website> [--reset]
 *   ddev exec php site/modules/WordPressMigration/cli.php reset   <website> --yes
 *   ddev exec php site/modules/WordPressMigration/cli.php status  <website>
 *
 * Runs as a superuser (with the developer role when there is one). The module must be
 * installed; the WordPress credentials are its settings.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */

if(PHP_SAPI !== 'cli') exit(1);

$root = dirname(__DIR__, 3);
chdir($root);
include "$root/index.php";

$args = array_slice($argv, 1);
$options = [];
$positional = [];
foreach($args as $arg) {
	if(preg_match('/^--([a-z-]+)(?:=(.*))?$/', $arg, $m)) $options[$m[1]] = $m[2] ?? true;
	else $positional[] = $arg;
}
[$command, $name, $url] = $positional + [null, null, null];

$usage = <<<TXT
Usage: php site/modules/WordPressMigration/cli.php <command> <website> [options]

  scan <website> <url>     Fetch the WordPress site (REST API root, …/wp-json/), then plan
  plan <website>           Plan with the rules and decisions/{website}.json
                           --decisions=path.json  another decisions file (e.g. a previous site's)
  report <website>         Print the plan's report (report.md)
  migrate <website>        Migrate into the empty website  --reset  empty it first
  reset <website> --yes    Delete the website's content (keeps the website page)
  status <website>         Where the website is

TXT;

if(!$command || !$name || ($command === 'scan' && !$url)) {
	fwrite(STDERR, $usage);
	exit(1);
}

$users = $wire->users;
$user = $users->get('roles=superuser, roles=developer') ?: $users->get('roles=superuser');
if(!$user->id) {
	fwrite(STDERR, "No superuser\n");
	exit(1);
}
$users->setCurrentUser($user);

if(!$wire->modules->isInstalled('ProcessWordPressMigration')) {
	fwrite(STDERR, "Install the module first: Modules → Refresh → Site → ProcessWordPressMigration\n");
	exit(1);
}
/** @var ProcessWordPressMigration $migration */
$migration = $wire->modules->get('ProcessWordPressMigration');
$log = fn(string $message) => fwrite(STDERR, "· $message\n");

$print = function(array $plan) use ($migration, $name) {
	$website = $migration->website($name);
	echo file_get_contents($migration->workDir($website) . 'report.md'), "\n";
	echo 'Files: ', $migration->workDir($website), "\n";
	echo 'Decisions: ', $plan['decisions'] ?? '(none, rules only)', "\n";
};

try {
	$website = $migration->website($name);
	switch($command) {
		case 'scan':
			$scan = $migration->scan($website, $url, $log);
			$log('Plan');
			$print($migration->plan($website, is_string($options['decisions'] ?? null) ? $options['decisions'] : null));
			break;
		case 'plan':
			$plan = $migration->plan($website, is_string($options['decisions'] ?? null) ? $options['decisions'] : null);
			$print($plan);
			exit(count($plan['errors']) ? 2 : 0);
		case 'report':
			$plan = $migration->read($website, 'plan.json');
			if(!$plan) throw new WireException('No plan yet');
			$print($plan);
			break;
		case 'migrate':
			if(!empty($options['reset'])) {
				$log('Reset: ' . $migration->reset($website) . ' pages deleted');
				$website = $migration->website($name);
			}
			$result = $migration->migrate($website, $log);
			echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), "\n";
			exit(count((array) $result['errors']) ? 2 : 0);
		case 'reset':
			if(empty($options['yes'])) throw new WireException("This deletes all content of website $name: add --yes");
			echo 'Deleted ', $migration->reset($website), " pages (with everything under them)\n";
			break;
		case 'status':
			echo json_encode($migration->status($website), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), "\n";
			break;
		default:
			fwrite(STDERR, $usage);
			exit(1);
	}
} catch(\Throwable $e) {
	fwrite(STDERR, 'Error: ' . $e->getMessage() . "\n");
	exit(1);
}
