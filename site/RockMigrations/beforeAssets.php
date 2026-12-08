<?php

namespace ProcessWire;

/**
 * Config migration hook: runs before fields and templates are created.
 * Runs on every migration, so it is idempotent.
 */

// One-off (2026-12): template "page" is now "blocks-page" (pages keep their template and
// content). Remove once every environment has run it.
$templates = wire()->templates;
$old = $templates->get('page');
if ($old && !$templates->get('blocks-page')) {
	$old->name = 'blocks-page';
	$old->save();
	$fieldgroup = $old->fieldgroup;
	if ($fieldgroup && $fieldgroup->name === 'page') {
		$fieldgroup->name = 'blocks-page';
		$fieldgroup->save();
	}
}
// Template names stored in websites' and collections' templates fields follow the rename
if ($templates->get('blocks-page') && wire()->fields->get('templates')) {
	foreach (wire()->pages->find("templates%=page, include=all") as $p) {
		$names = Websites::splitNames((string) $p->getUnformatted('templates'));
		if (!in_array('page', $names, true)) continue;
		$p->of(false);
		$p->templates = implode(' ', array_unique(array_map(fn($n) => $n === 'page' ? 'blocks-page' : $n, $names)));
		$p->save('templates', ['quiet' => true]);
	}
}
