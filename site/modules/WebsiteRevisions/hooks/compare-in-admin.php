<?php

namespace ProcessWire;

/**
 * Hook: website-revisions/compare-in-admin
 *
 * The page editor with `?revision_compare={id}` (the Revisions tab's Compare… buttons) shows,
 * instead of the editor, what restoring that revision would change: each field that differs,
 * now and in the revision, blocks as changed / come back / removed, and what can't come back.
 * Its Restore button posts to the editor, where restore-from-admin.php restores. The same
 * comparison as the CMS app's restore dialog (WebsiteRevisions::compare()).
 */

return [
	'hook' => 'ProcessPageEdit::execute',
	'type' => 'before',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$input = $wire->input;
		$revisionId = (int) $input->get('revision_compare');
		if ($revisionId < 1 || $input->requestMethod('POST')) return;

		/** @var ProcessPageEdit $process */
		$process = $event->object;
		/** @var WebsiteRevisions $revisions */
		$revisions = $wire->modules->get('WebsiteRevisions');
		$page = $wire->pages->get('id=' . (int) $input->get('id') . ', include=all');
		if (!$page->id || !$revisions->canEdit($page)) throw new WirePermissionException(__('You may not edit this page'));
		try {
			$compare = $revisions->compare($page, $revisionId);
		} catch (Wire404Exception $e) {
			$wire->session->error(__('Unknown revision'));
			$wire->session->location($page->editUrl());
		}

		$e = fn(?string $s) => $wire->sanitizer->entities((string) $s);
		$cell = fn(?string $text) => $text === null ? '<span class="detail">' . $e(__('Empty')) . '</span>' : nl2br($e($text));
		$rowLabel = fn(array $row) => $e($row['label']) . ($row['language'] ? ' <span class="detail">(' . $e($row['language']) . ')</span>' : '');
		$table = function (array $rows) use ($wire, $cell, $rowLabel) {
			/** @var MarkupAdminDataTable $t */
			$t = $wire->modules->get('MarkupAdminDataTable');
			$t->setEncodeEntities(false);
			$t->setSortable(false);
			$t->headerRow(['', __('Now'), __('This revision')]);
			foreach ($rows as $row) $t->row([$rowLabel($row), $cell($row['now']), $cell($row['revision'])]);
			return $t->render();
		};
		$statuses = [
			'changed' => __('Changed'),
			'back' => __('Deleted since: comes back'),
			'removed' => __('Added since: is removed'),
		];

		/** @var InputfieldForm $form */
		$form = $wire->modules->get('InputfieldForm');
		$form->attr('action', './?id=' . $page->id);
		$form->attr('method', 'post');

		$when = wireDate('j M Y H:i', strtotime($compare['revision']['created']));
		/** @var InputfieldMarkup $intro */
		$intro = $wire->modules->get('InputfieldMarkup');
		$intro->label = __('Restore this revision?');
		$intro->icon = 'history';
		$intro->value = '<p>' . $e(sprintf(__('Saved %1$s by %2$s.'), $when, $compare['revision']['createdBy'] ?: '?')) . ' '
			. $e(__('Restoring makes the content what is in “This revision” below. Files and images stay as they are. The content as it is now stays a revision, so this can be undone.')) . '</p>';
		$form->add($intro);

		if (count($compare['warnings'])) {
			/** @var InputfieldMarkup $f */
			$f = $wire->modules->get('InputfieldMarkup');
			$f->label = __('Not everything comes back');
			$f->icon = 'warning';
			$f->value = '<ul>' . implode('', array_map(fn($w) => '<li>' . $e($w) . '</li>', $compare['warnings'])) . '</ul>';
			$form->add($f);
		}

		foreach ($compare['fields'] as $field) {
			/** @var InputfieldMarkup $f */
			$f = $wire->modules->get('InputfieldMarkup');
			$f->label = $field['label'];
			$html = count($field['rows']) ? $table($field['rows']) : '';
			foreach ((array) $field['items'] as $item) {
				$html .= '<h3 style="margin:1em 0 .5em">' . ($item['position'] ? $item['position'] . '. ' : '') . $e($item['label'])
					. ' <span class="detail">· ' . $e($statuses[$item['status']] ?? $item['status']) . '</span></h3>'
					. (count($item['rows']) ? $table($item['rows']) : '<p class="detail">' . $e(__('No text content')) . '</p>');
			}
			if ($field['reordered']) $html .= '<p class="detail">' . $e(__('The order of the blocks changes too.')) . '</p>';
			$f->value = $html;
			$form->add($f);
		}

		if (!count($compare['fields'])) {
			/** @var InputfieldMarkup $f */
			$f = $wire->modules->get('InputfieldMarkup');
			$f->label = __('No differences');
			$f->value = '<p>' . $e(__('The content is already the same as this revision.')) . '</p>';
			$form->add($f);
		} else {
			/** @var InputfieldHidden $hidden */
			$hidden = $wire->modules->get('InputfieldHidden');
			$hidden->attr('name', '_revision_restore');
			$hidden->attr('value', $revisionId);
			$form->add($hidden);
			/** @var InputfieldSubmit $submit */
			$submit = $wire->modules->get('InputfieldSubmit');
			$submit->attr('name', 'submit_revision_restore');
			$submit->attr('value', __('Restore this revision'));
			$submit->icon = 'undo';
			$form->add($submit);
		}
		/** @var InputfieldButton $cancel */
		$cancel = $wire->modules->get('InputfieldButton');
		$cancel->attr('value', __('Cancel'));
		$cancel->attr('href', $page->editUrl());
		$cancel->setSecondary();
		$form->add($cancel);

		$process->headline(sprintf(__('Compare: %s'), $page->get('title|name')));
		if ($wire->breadcrumbs) $process->breadcrumb($page->editUrl(), (string) $page->get('title|name'));
		$event->replace = true;
		$event->return = $form->render();
	},
];
