<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-sanitize-svg
 *
 * New SVG files are made safe (SvgSanitizer) before the page is saved, whoever adds them: the CMS
 * app, AI apps, an import or the admin. On save, not on Pagefile::install, which uploads
 * through JsonApi and the admin don't use. Files the field has already are left alone.
 */

return [
	'hook' => ['Pages::saveReady', 'Pages::saveFieldReady'],
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		// A page without an id can't have files yet (asking for them throws)
		if(!$page instanceof Page || !$page->id || !$page->template) return;
		$only = $event->method === 'saveFieldReady' ? $event->arguments(1) : null;
		foreach($only instanceof Field ? [$only] : $page->template->fieldgroup as $field) {
			if(!$field->type instanceof FieldtypeFile) continue;
			if(!$only && !$page->isChanged($field->name)) continue;
			$files = $page->getUnformatted($field->name);
			if(!$files instanceof Pagefiles) continue;
			$svgs = array_filter($files->getArray(), fn(Pagefile $file) => strtolower($file->ext()) === 'svg');
			if(!count($svgs)) continue;

			$query = $event->wire()->database->prepare("SELECT data FROM `{$field->getTable()}` WHERE pages_id=:id");
			$query->execute([':id' => $page->id]);
			$stored = $query->fetchAll(\PDO::FETCH_COLUMN);
			foreach($svgs as $file) {
				if(in_array($file->basename, $stored, true) || !is_file($file->filename)) continue;
				$svg = SvgSanitizer::sanitize((string) file_get_contents($file->filename));
				if($svg !== null && file_put_contents($file->filename, $svg) !== false) continue;
				$event->wire()->files->unlink($file->filename);
				throw new WebsiteRuleException("\"$file->basename\" is not a valid SVG file", [$field->name => 'Not a valid SVG file']);
			}
		}
	},
];
