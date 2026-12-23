#!/usr/bin/env bash
# Round trip of WebsiteSnapshots on a temporary website (zz-snap-test), from the ProcessWire root:
#   .agents/skills/processwire-website-snapshots/scripts/snapshot-roundtrip-test.sh
# Takes a snapshot, changes the website (title, trash, delete, new page, files on a FieldsetPage),
# restores and checks every row and file is as before, undoes the restore with its "before"
# snapshot and checks the changes are back. The website and its snapshots are always deleted.
# Exit code 1 on any failure.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ddev exec -s web php /dev/stdin <<'PHP'
<?php namespace ProcessWire;
chdir('/var/www/html'); include 'index.php';
$users = $wire->users; $pages = $wire->pages; $db = $wire->database;
$users->setCurrentUser($users->get('roles=superuser, sort=id'));
/** @var WebsiteSnapshots $m */
$m = $wire->modules->get('WebsiteSnapshots');
$failed = 0;
$check = function(string $label, bool $ok, string $detail = '') use (&$failed) {
	echo ($ok ? '  ok    ' : '  FAIL  ') . $label . ($ok || $detail === '' ? '' : " ($detail)") . "\n";
	if(!$ok) $failed++;
};
// Every row of the website's pages (derived pages_parents left out, pages_access without its
// timestamp) and every file, with a hash
$fingerprint = function(WebsitePage $w) use ($m, $db, $wire): array {
	$ids = $m->pageIds([$w->id]);
	$in = implode(',', $ids);
	$out = ['ids' => $ids, 'rows' => [], 'files' => []];
	$tables = ['pages' => 'id', 'pages_sortfields' => 'pages_id', 'pages_access' => 'pages_id'];
	foreach($wire->fields as $f) if($db->tableExists($f->getTable())) $tables[$f->getTable()] = 'pages_id';
	foreach($tables as $t => $k) {
		foreach($db->query("SELECT * FROM `$t` WHERE `$k` IN($in)")->fetchAll(\PDO::FETCH_ASSOC) as $row) {
			unset($row['ts']);
			$out['rows'][] = "$t " . json_encode($row);
		}
	}
	sort($out['rows']);
	$root = $wire->config->paths->files;
	foreach($ids as $id) foreach([$root . "$id/", $root . PagefilesManager::_dirExtended($id)] as $dir) {
		if(!is_dir($dir)) continue;
		foreach(new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)) as $f) {
			$out['files'][substr($f->getPathname(), strlen($root))] = md5_file($f->getPathname());
		}
	}
	ksort($out['files']);
	return $out;
};
$diff = fn(array $a, array $b) => count(array_diff($a['rows'], $b['rows'])) + count(array_diff($b['rows'], $a['rows'])) . ' rows, '
	. count(array_diff_assoc($a['files'], $b['files'])) + count(array_diff_assoc($b['files'], $a['files'])) . ' files differ';
$image = $wire->config->paths->root . 'wire/modules/AdminTheme/AdminThemeUikit/uikit-pw/images/ui-icons_888888_256x240.png';
$website = null;
$trashed = [];
try {
	echo "== Set up\n";
	$old = $pages->get('parent=1, template=website, name=zz-snap-test, include=all');
	if($old->id) $pages->delete($old, true);
	$website = $pages->add('website', 1, 'zz-snap-test', ['title' => 'Snapshot test', 'templates' => 'blocks-page basic-page']);
	$website = $pages->get($website->id);
	$container = $website->container('pages');
	$a = $pages->add('basic-page', $container, 'a', ['title' => 'A']);
	$a->of(false); $a->seo->of(false); $a->seo->image->add($image); $a->seo->save(); $a->save();
	$b = $pages->add('basic-page', $container, 'b', ['title' => 'B']);
	$c = $pages->add('basic-page', $b, 'c', ['title' => 'C']);
	$d = $pages->add('basic-page', $container, 'd', ['title' => 'D']);
	$original = $fingerprint($website);
	$check('website with pages, FieldsetPage values and a file', count($original['ids']) > 8 && count($original['files']) > 0, count($original['ids']) . ' pages, ' . count($original['files']) . ' files');

	echo "== Snapshot\n";
	$snapshot = $m->create($website, 'round trip');
	// Module sections that opt out of snapshots (the Inbox) aren't in it
	$out = $wire->pages->findIDs('parent_id=' . $website->id . ', template=' . (implode('|', Websites::instance()->templatesWithoutSnapshots()) ?: 'none') . ', include=all');
	$expected = count($original['ids']) - (count($out) ? count($m->pageIds($out)) : 0);
	$check('snapshot taken', $snapshot['pages'] === $expected, "$snapshot[pages] pages, expected $expected");

	echo "== Change the website\n";
	$a->of(false); $a->title = 'A changed'; $a->seo->of(false); $a->seo->image->removeAll(); $a->seo->save(); $a->save();
	$pages->trash($b); $trashed[] = $b->id;
	$pages->delete($d, true);
	$e = $pages->add('basic-page', $container, 'e', ['title' => 'E']);
	$e->of(false); $e->seo->of(false); $e->seo->image->add($image); $e->seo->save(); $e->save();
	$changed = $fingerprint($pages->get($website->id));
	$check('changed', $changed['rows'] !== $original['rows']);

	echo "== Restore\n";
	$dry = $m->restore($website, $snapshot['id']);
	$check('dry run: nothing changed', $fingerprint($pages->get($website->id))['rows'] === $changed['rows']);
	$check('dry run: removed and recreated counted', $dry['removed'] > 0 && $dry['recreated'] > 0, json_encode($dry));
	$report = $m->restore($website, $snapshot['id'], false);
	$check('restored without errors or warnings', !$report['errors'] && !$report['warnings'] && $report['before'], json_encode($report));
	$restored = $fingerprint($pages->get($website->id));
	$check('rows and files as in the snapshot', $restored === $original, $diff($restored, $original));
	$check('trashed page is back in the website', $pages->get($b->id)->parent_id === $container->id);
	$check('deleted page is back with its ID', $pages->get($d->id)->id === $d->id);
	$check('new page is gone', !$pages->get($e->id)->id);

	echo "== Undo\n";
	$m->restore($website, $report['before'], false);
	$undone = $fingerprint($pages->get($website->id));
	$check('the changes are back', $undone === $changed, $diff($undone, $changed));
	$m->restore($website, $snapshot['id'], false); // everything in the website again, for cleanup
} catch(\Throwable $e) {
	$check('no exception', false, $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
} finally {
	echo "== Clean up\n";
	$pages->uncacheAll();
	foreach($trashed as $id) { $p = $pages->get($id); if($p->id && $p->isTrash()) $pages->delete($p, true); }
	if($website && $website->id) {
		$w = $pages->get($website->id);
		$dir = $m->path($w);
		if($w->id) $pages->delete($w, true);
		$wire->files->rmdir($dir, true);
	}
	echo $failed ? "\n$failed check(s) failed.\n" : "\nAll checks passed.\n";
	exit($failed ? 1 : 0);
}
PHP
