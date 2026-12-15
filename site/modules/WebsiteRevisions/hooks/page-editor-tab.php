<?php

namespace ProcessWire;

/**
 * Hook: website-revisions/page-editor-tab
 *
 * A "Revisions" tab in the page editor of pages with revisions, after the template's tabs
 * (Content, SEO): the page's revisions, newest first, with when, who and what changed. The
 * same list as the CMS app's Revisions tab. "Compare and restore…" opens the comparison
 * (compare-in-admin.php), which restores. Superusers also get Delete (delete-from-admin.php).
 */

return [
	'hook' => 'ProcessPageEdit::buildForm',
	'handler' => function (HookEvent $event) {
		/** @var ProcessPageEdit $process */
		$process = $event->object;
		$page = $process->getPage();
		$wire = $event->wire();
		/** @var WebsiteRevisions $revisions */
		$revisions = $wire->modules->get('WebsiteRevisions');
		if (!$page || !$revisions->canEdit($page) || $page->isTrash() || $wire->input->requestMethod('POST')) return;

		$e = fn(string $s) => $wire->sanitizer->entities($s);
		$label = function (string $name) use ($page, $wire): string {
			$field = $page->template->fieldgroup->getFieldContext($name) ?: $wire->fields->get($name);
			return $field ? (string) ($field->getLabel() ?: $name) : $name;
		};

		$items = $revisions->all($page);
		if (count($items)) {
			/** @var MarkupAdminDataTable $table */
			$table = $wire->modules->get('MarkupAdminDataTable');
			$table->setEncodeEntities(false);
			$table->setSortable(false);
			$table->headerRow([__('Saved'), __('By'), __('Changes'), '']);
			$compareUrl = $page->editUrl() . '&revision_compare=';
			$canDelete = $revisions->canDelete($page);
			$confirm = $e(json_encode(__('Delete this revision? This cannot be undone. Unsaved changes in the editor are lost.')));
			foreach ($items as $item) {
				$when = $e(wireDate('j M Y H:i', strtotime($item['created']))) . ' <span class="detail">' . $e(wireRelativeTimeStr($item['created'])) . '</span>';
				$changes = $item['changes'] === null
					? '<span class="detail">' . $e(__('Oldest revision')) . '</span>'
					: $e(implode(', ', array_map($label, $item['changes'])) ?: '–');
				if ($item['note'] !== '') $changes .= '<br><span class="detail">' . $e($item['note']) . '</span>';
				$action = $item['current']
					? '<span class="detail">' . $e(__('Current')) . '</span>'
					: '<a class="ui-button ui-state-default ui-priority-secondary" href="' . $e($compareUrl . $item['id']) . '">'
						. '<span class="ui-button-text"><i class="fa fa-columns"></i> ' . $e(__('Compare and restore…')) . '</span></a>';
				// Posts the editor's form (with its CSRF token): delete-from-admin.php handles it before a save
				if ($canDelete) {
					$action .= ' <button type="submit" name="_revision_delete" value="' . $item['id'] . '" formnovalidate'
						. ' class="ui-button ui-state-default ui-priority-secondary" onclick="return confirm(' . $confirm . ')">'
						. '<span class="ui-button-text"><i class="fa fa-trash"></i> ' . $e(__('Delete')) . '</span></button>';
				}
				$table->row([$when, $e((string) $item['createdBy']), $changes, $action]);
			}
			$html = $table->render();
		} else {
			$html = '<p>' . $e(__('No revisions yet: one is taken each time the page is saved.')) . '</p>';
		}

		/** @var InputfieldWrapper $tab */
		$tab = $wire->wire(new InputfieldWrapper());
		$tab->attr('id', 'ProcessPageEditRevisions');
		$tab->attr('title', __('Revisions'));
		$tab->addClass('WireTab');
		/** @var InputfieldMarkup $f */
		$f = $wire->modules->get('InputfieldMarkup');
		$f->label = __('Revisions');
		$f->icon = 'history';
		$f->value = $html;
		$f->notes = sprintf(__('The newest %d revisions of the content are kept, one per save. Files and images are not part of revisions: restoring leaves them as they are.'), max(1, (int) $revisions->keep));
		$tab->add($f);

		/** @var InputfieldForm $form */
		$form = $event->return;
		// After the template's tabs (Content, SEO): before Children, Settings, Delete
		$before = null;
		foreach ($form->children() as $child) {
			if (in_array($child->attr('id'), ['ProcessPageEditChildren', 'ProcessPageEditSettings', 'ProcessPageEditDelete', 'ProcessPageEditRestore'], true)) {
				$before = $child;
				break;
			}
		}
		if ($before) $form->insertBefore($tab, $before);
		else $form->add($tab);
	},
];
