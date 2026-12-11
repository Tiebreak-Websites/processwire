<?php namespace ProcessWire;

/**
 * ProcessWebsiteSnapshots
 *
 * Setup → Website snapshots: the websites, and for each its snapshots: take one, download,
 * restore (after a dry run) and delete. The same actions as the CMS app's Snapshots screen
 * and the WebsiteSnapshots module's API. Superusers only (no permission: ProcessWire lets
 * only superusers in).
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class ProcessWebsiteSnapshots extends Process {

	public static function getModuleInfo(): array {
		return [
			'title' => 'Website snapshots',
			'version' => 100,
			'summary' => 'Take, download, restore and delete snapshots of the CMS websites',
			'author' => 'Ivan Milincic',
			'icon' => 'history',
			'requires' => ['WebsiteSnapshots'],
			'page' => [
				'name' => 'website-snapshots',
				'parent' => 'setup',
				'title' => 'Website snapshots',
			],
		];
	}

	protected ?WebsiteSnapshots $snapshots = null;

	public function init() {
		if(!$this->wire()->user->isSuperuser()) throw new WirePermissionException('Superuser is required');
		$this->snapshots = $this->wire()->modules->get('WebsiteSnapshots');
		parent::init();
	}

	/**
	 * The websites, or the snapshots of one (?website=name)
	 */
	public function ___execute(): string {
		$name = (string) $this->wire()->input->get->pageName('website');
		if($name !== '') return $this->renderWebsite($this->website($name));
		$table = $this->table([$this->_('Website'), $this->_('Name'), $this->_('Snapshots'), $this->_('Latest')]);
		$websites = $this->wire()->pages->find('parent=1, template=website, include=all, sort=sort');
		foreach($websites as $website) {
			/** @var WebsitePage $website */
			if(!$website instanceof WebsitePage || $website->isTrash()) continue;
			$all = $this->snapshots->all($website);
			$title = $this->wire()->sanitizer->entities((string) $website->getUnformatted('title'));
			$table->row([
				"<a href='./?website=$website->name'>$title</a>",
				$website->name,
				count($all),
				count($all) ? wireRelativeTimeStr(strtotime($all[0]['created'])) : '–',
			]);
		}
		$out = '<p class="description">' . $this->_('A snapshot holds one website\'s pages (any status), blocks and files. Restoring it brings the website back to that moment without changing the other websites. Snapshots are taken and restored only here, in the CMS app or through the website-snapshots abilities.') . '</p>';
		return $out . $table->render();
	}

	/**
	 * Restore a snapshot (?website=name&id=…): the dry-run report, then restore on confirm
	 */
	public function ___executeRestore(): string {
		[$website, $id] = $this->target();
		$this->headline(sprintf($this->_('Restore %s'), $id));
		$this->breadcrumb('../', $this->_('Website snapshots'));
		$this->breadcrumb('../?website=' . $website->name, (string) $website->getUnformatted('title'));
		$snapshot = $this->snapshots->snapshot($website, $id);

		$form = $this->form();
		$confirm = $form->InputfieldCheckbox;
		$confirm->attr('name', 'confirm');
		$confirm->label = $this->_('Restore the website to this snapshot');
		$confirm->required = true;
		$form->add($confirm);
		$form->add($this->submit($this->_('Restore'), 'icon-history'));

		if($this->wire()->input->requestMethod('POST')) {
			$form->processInput($this->wire()->input->post);
			if(!count($form->getErrors()) && $confirm->checked()) {
				$report = $this->snapshots->restore($website, $id, false);
				if(count($report['errors'])) {
					foreach($report['errors'] as $error) $this->error($error);
				} else {
					foreach($report['warnings'] as $warning) $this->warning($warning);
					$this->message(sprintf($this->_('Restored %1$s to %2$s. The website as it was is snapshot %3$s: restore it to undo.'), $website->name, $id, $report['before']));
					$this->wire()->session->location('../?website=' . $website->name);
				}
			}
		}

		$report = $this->snapshots->restore($website, $id, true);
		$out = '<p>' . sprintf(
			$this->_('Snapshot of %1$s taken %2$s by %3$s.'),
			'<strong>' . $this->wire()->sanitizer->entities($website->getUnformatted('title')) . '</strong>',
			date('Y-m-d H:i', strtotime($snapshot['created'])),
			$this->wire()->sanitizer->entities($snapshot['createdBy'])
		) . ($snapshot['note'] !== '' ? ' <em>' . $this->wire()->sanitizer->entities($snapshot['note']) . '</em>' : '') . '</p>';
		$out .= $this->renderReport($report);
		if(count($report['errors'])) return $out;
		$out .= '<p class="description">' . $this->_('A snapshot of the website as it is now is taken first, so the restore can be undone.') . '</p>';
		return $out . $form->render();
	}

	/**
	 * Delete a snapshot (?website=name&id=…) on confirm
	 */
	public function ___executeDelete(): string {
		[$website, $id] = $this->target();
		$this->headline(sprintf($this->_('Delete %s'), $id));
		$this->breadcrumb('../', $this->_('Website snapshots'));
		$this->breadcrumb('../?website=' . $website->name, (string) $website->getUnformatted('title'));
		$this->snapshots->snapshot($website, $id);
		$form = $this->form();
		$form->add($this->submit($this->_('Delete snapshot'), 'icon-trash'));
		if($this->wire()->input->requestMethod('POST')) {
			$form->processInput($this->wire()->input->post);
			if(!count($form->getErrors())) {
				$this->snapshots->delete($website, $id);
				$this->message(sprintf($this->_('Deleted snapshot %s'), $id));
				$this->wire()->session->location('../?website=' . $website->name);
			}
		}
		return '<p>' . $this->_('The snapshot is deleted. The website isn\'t changed.') . '</p>' . $form->render();
	}

	/**
	 * Download a snapshot's ZIP (?website=name&id=…)
	 */
	public function ___executeDownload(): string {
		[$website, $id] = $this->target();
		$file = $this->snapshots->file($website, $id);
		$this->wire()->files->send($file, ['forceDownload' => true, 'downloadFilename' => "$website->name-$id.zip"]);
		return '';
	}

	/* ---------------------------------------------------------------------------------- */

	/**
	 * The snapshots of a website, and the form to take one
	 */
	protected function renderWebsite(WebsitePage $website): string {
		$sanitizer = $this->wire()->sanitizer;
		$title = (string) $website->getUnformatted('title');
		$this->headline(sprintf($this->_('Snapshots: %s'), $title));
		$this->breadcrumb('./', $this->_('Website snapshots'));

		$form = $this->form();
		$note = $form->InputfieldText;
		$note->attr('name', 'note');
		$note->attr('maxlength', 255);
		$note->label = $this->_('Note');
		$note->description = $this->_('What the snapshot is for, shown in the list.');
		$form->add($note);
		$form->add($this->submit($this->_('Take snapshot'), 'icon-camera'));
		if($this->wire()->input->requestMethod('POST')) {
			$form->processInput($this->wire()->input->post);
			if(!count($form->getErrors())) {
				$snapshot = $this->snapshots->create($website, trim((string) $note->val()));
				$this->message(sprintf($this->_('Took snapshot %s'), $snapshot['id']));
				$this->wire()->session->location('./?website=' . $website->name);
			}
		}

		$table = $this->table([$this->_('Taken'), $this->_('Note'), $this->_('By'), $this->_('Pages'), $this->_('Files'), $this->_('Size'), '']);
		$all = $this->snapshots->all($website);
		foreach($all as $s) {
			$query = '?website=' . $website->name . '&id=' . $s['id'];
			$table->row([
				date('Y-m-d H:i', strtotime($s['created'])) . '<br><small class="detail">' . wireRelativeTimeStr(strtotime($s['created'])) . '</small>',
				$sanitizer->entities($s['note']),
				$sanitizer->entities($s['createdBy']),
				$s['pages'],
				$s['files'],
				wireBytesStr($s['size']),
				"<a href='./download/$query'>" . $this->_('Download') . '</a> · ' .
				"<a href='./restore/$query'>" . $this->_('Restore') . '</a> · ' .
				"<a href='./delete/$query'>" . $this->_('Delete') . '</a>',
			]);
		}
		$out = count($all) ? $table->render() : '<p>' . $this->_('No snapshots of this website yet.') . '</p>';
		return $out . $form->render();
	}

	/**
	 * A restore report as a list
	 */
	protected function renderReport(array $report): string {
		$sanitizer = $this->wire()->sanitizer;
		$out = '';
		foreach($report['errors'] as $error) $out .= '<p class="ui-state-error-text"><strong>' . $sanitizer->entities($error) . '</strong></p>';
		if(count($report['errors'])) return $out;
		$out .= '<ul>' .
			'<li>' . sprintf($this->_('%d pages (with their blocks) as in the snapshot'), $report['restored']) . '</li>' .
			'<li>' . sprintf($this->_('%d pages made since the snapshot are removed'), $report['removed']) . '</li>' .
			'<li>' . sprintf($this->_('%d pages deleted since come back'), $report['recreated']) . '</li>' .
			'<li>' . sprintf($this->_('%d files'), $report['files']) . '</li>' .
			'</ul>';
		foreach($report['warnings'] as $warning) $out .= '<p class="detail">' . $sanitizer->entities($warning) . '</p>';
		return $out;
	}

	/**
	 * The website and snapshot ID of the request (?website=name&id=…)
	 *
	 * @return array{0: WebsitePage, 1: string}
	 */
	protected function target(): array {
		$input = $this->wire()->input;
		$website = $this->website((string) $input->get->pageName('website'));
		$id = (string) $input->get->text('id');
		$this->snapshots->file($website, $id); // 404 for an unknown snapshot
		return [$website, $id];
	}

	protected function website(string $name): WebsitePage {
		return $this->snapshots->website($name);
	}

	protected function form(): InputfieldForm {
		/** @var InputfieldForm $form */
		$form = $this->wire()->modules->get('InputfieldForm');
		$form->attr('method', 'post');
		$form->attr('action', './?' . $this->wire()->input->queryString()); // this URL
		return $form;
	}

	protected function submit(string $label, string $icon): InputfieldSubmit {
		/** @var InputfieldSubmit $submit */
		$submit = $this->wire()->modules->get('InputfieldSubmit');
		$submit->attr('name', 'submit_snapshot');
		$submit->val($label);
		$submit->icon = str_replace('icon-', '', $icon);
		return $submit;
	}

	protected function table(array $header): MarkupAdminDataTable {
		/** @var MarkupAdminDataTable $table */
		$table = $this->wire()->modules->get('MarkupAdminDataTable');
		$table->setEncodeEntities(false);
		$table->setSortable(false);
		$table->headerRow($header);
		return $table;
	}
}
