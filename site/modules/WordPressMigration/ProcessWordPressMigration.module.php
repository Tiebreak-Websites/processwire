<?php namespace ProcessWire;

require_once __DIR__ . '/WordPressClient.php';
require_once __DIR__ . '/WordPressScan.php';
require_once __DIR__ . '/WordPressPlan.php';
require_once __DIR__ . '/WordPressMigrator.php';

/**
 * ProcessWordPressMigration
 *
 * Setup → WordPress migration: migrates one headless WordPress site (ACF, WPML, the tiebreak
 * plugin's migration endpoints) into an empty website of the CMS, one site at a time:
 *
 *   scan     fetch everything from the WordPress REST API     → scan.json
 *   plan     rules + the decisions file → the structure       → plan.json, report.md
 *   migrate  create the structure and copy the content        → result.json
 *   reset    empty the website again (keeps the website page)
 *
 * The same steps from the command line: cli.php (see API.md). Work files are in
 * site/assets/WordPressMigration/{website}/; decisions files in this module's decisions/
 * folder (committed, so the next site can start from them).
 *
 * WordPress credentials (a user and an Application Password, administrator of the site) are
 * the module's settings. Superusers only.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 * @property string $wpUser
 * @property string $wpPassword
 *
 */
class ProcessWordPressMigration extends Process implements ConfigurableModule {

	public static function getModuleInfo(): array {
		return [
			'title' => 'WordPress migration',
			'version' => 100,
			'summary' => 'Migrate a headless WordPress site (ACF, WPML) into a website of the CMS',
			'author' => 'Ivan Milincic',
			'icon' => 'wordpress',
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'CollectionBuilder', 'JsonApi'],
			'page' => [
				'name' => 'wordpress-migration',
				'parent' => 'setup',
				'title' => 'WordPress migration',
			],
		];
	}

	public function __construct() {
		parent::__construct();
		$this->set('wpUser', '');
		$this->set('wpPassword', '');
	}

	public function init() {
		if(!$this->wire()->user->isSuperuser()) throw new WirePermissionException('Superuser is required');
		parent::init();
	}

	/* ---------------------------------------------------------------------------------- */
	/* API                                                                                */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * A website by name
	 *
	 * @throws WireException
	 */
	public function website(string $name): WebsitePage {
		$website = $this->wire()->pages->get('parent=1, template=website, include=all, name=' . $this->wire()->sanitizer->pageName($name));
		if(!$website instanceof WebsitePage || !$website->id) throw new WireException("No website \"$name\"");
		return $website;
	}

	/** The website's work folder: site/assets/WordPressMigration/{website}/ */
	public function workDir(WebsitePage $website): string {
		$dir = $this->wire()->config->paths->assets . "WordPressMigration/$website->name/";
		if(!is_dir($dir)) $this->wire()->files->mkdir($dir, true);
		return $dir;
	}

	/** The website's decisions file: decisions/{website}.json in this module's folder */
	public function decisionsPath(WebsitePage $website): string {
		return __DIR__ . "/decisions/$website->name.json";
	}

	public function client(string $url): WordPressClient {
		if($this->wpUser === '' || $this->wpPassword === '') throw new WireException('Set the WordPress user and Application Password in the module settings first');
		return $this->wire(new WordPressClient($url, $this->wpUser, $this->wpPassword));
	}

	/**
	 * Fetch the WordPress site
	 *
	 * @param WebsitePage $website
	 * @param string $url The site's REST API root (…/wp-json/)
	 * @param callable|null $log fn(string $message)
	 * @return array The scan
	 */
	public function scan(WebsitePage $website, string $url, ?callable $log = null): array {
		$url = trim($url);
		if(!preg_match('#^https?://#i', $url)) throw new WireException('The WordPress REST API address (https://…/wp-json/)');
		if(!str_contains($url, '/wp-json')) $url = rtrim($url, '/') . '/wp-json/';
		$scan = $this->wire(new WordPressScan($this->client($url), $log))->run();
		$this->write($website, 'scan.json', $scan);
		return $scan;
	}

	/**
	 * Build the plan from the scan and the decisions file
	 *
	 * @param WebsitePage $website
	 * @param string|null $decisionsPath Another decisions file (e.g. a previous site's); default: the website's
	 * @return array The plan
	 */
	public function plan(WebsitePage $website, ?string $decisionsPath = null): array {
		$scan = $this->read($website, 'scan.json');
		if($scan === null) throw new WireException('Scan the WordPress site first');
		$decisions = $this->decisions($website, $decisionsPath);
		$plan = $this->wire(new WordPressPlan($scan, $decisions, $website))->build();
		$plan['decisions'] = $decisionsPath ?? (is_file($this->decisionsPath($website)) ? $this->decisionsPath($website) : null);
		$this->write($website, 'plan.json', $plan);
		file_put_contents($this->workDir($website) . 'report.md', WordPressPlan::report($plan));
		return $plan;
	}

	/**
	 * Migrate the planned structure and the scanned content into the (empty) website
	 *
	 * @param WebsitePage $website
	 * @param callable|null $log
	 * @return array The result: { website, started, finished, counts, warnings, errors }
	 */
	public function migrate(WebsitePage $website, ?callable $log = null): array {
		$scan = $this->read($website, 'scan.json');
		$plan = $this->read($website, 'plan.json');
		if($scan === null || $plan === null) throw new WireException('Scan and plan first');
		if(($plan['scanned'] ?? null) !== ($scan['fetched'] ?? null)) throw new WireException('The plan is older than the scan: plan again');
		set_time_limit(0);
		$client = $this->client((string) $scan['url']);
		$migrator = $this->wire(new WordPressMigrator($plan, $scan, $website, $client, $this->workDir($website) . 'files/', $log));
		$result = $migrator->run();
		$this->write($website, 'result.json', $result);
		return $result;
	}

	/**
	 * Delete the website's content (WordPressMigrator::reset())
	 *
	 * @return int Pages deleted
	 */
	public function reset(WebsitePage $website): int {
		set_time_limit(0);
		return WordPressMigrator::reset($website);
	}

	/**
	 * The decisions file of the website (or another one), decoded
	 *
	 * @throws WireException When it isn't valid JSON
	 */
	public function decisions(WebsitePage $website, ?string $path = null): array {
		$path ??= $this->decisionsPath($website);
		if(!is_file($path)) return [];
		$data = json_decode((string) file_get_contents($path), true);
		if(!is_array($data)) throw new WireException("$path isn't a JSON object: " . json_last_error_msg());
		return $data;
	}

	/** Where the website is: { url, scanned, planned, planErrors, migrated, empty } */
	public function status(WebsitePage $website): array {
		$scan = $this->read($website, 'scan.json');
		$plan = $this->read($website, 'plan.json');
		$result = $this->read($website, 'result.json');
		return [
			'url' => $scan['url'] ?? null,
			'scanned' => $scan['fetched'] ?? null,
			'planned' => $plan ? ($plan['scanned'] ?? null) : null,
			'planErrors' => $plan ? count($plan['errors'] ?? []) : null,
			'migrated' => $result['finished'] ?? null,
			'empty' => WordPressMigrator::isEmpty($website),
		];
	}

	public function read(WebsitePage $website, string $file): ?array {
		$path = $this->workDir($website) . $file;
		if(!is_file($path)) return null;
		$data = json_decode((string) file_get_contents($path), true);
		return is_array($data) ? $data : null;
	}

	protected function write(WebsitePage $website, string $file, array $data): void {
		file_put_contents($this->workDir($website) . $file, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	}

	/* ---------------------------------------------------------------------------------- */
	/* Admin                                                                              */
	/* ---------------------------------------------------------------------------------- */

	/**
	 * The websites, or one website's migration (?website=name)
	 */
	public function ___execute(): string {
		$input = $this->wire()->input;
		$name = (string) $input->get->pageName('website');
		if($name !== '') return $this->renderWebsite($this->website($name));

		$out = '';
		if($this->wpUser === '' || $this->wpPassword === '') {
			$url = $this->wire()->config->urls->admin . 'module/edit?name=' . $this->className();
			$out .= "<p class='uk-alert uk-alert-warning'>" . sprintf($this->_('Set the WordPress user and Application Password in the %s first.'), "<a href='$url'>" . $this->_('module settings') . '</a>') . '</p>';
		}
		$out .= '<p>' . $this->_('Migrates one headless WordPress site into an empty website of the CMS. Create the website first (only the website page), then choose it here.') . '</p>';
		$table = $this->table([$this->_('Website'), $this->_('Name'), $this->_('WordPress'), $this->_('Scanned'), $this->_('Migrated'), $this->_('Content')]);
		foreach($this->wire()->pages->find('parent=1, template=website, include=all, sort=sort') as $website) {
			if(!$website instanceof WebsitePage || $website->isTrash()) continue;
			$status = $this->status($website);
			$title = $this->wire()->sanitizer->entities((string) $website->getUnformatted('title'));
			$table->row([
				"<a href='./?website=$website->name'>$title</a>",
				$website->name,
				$status['url'] ? $this->wire()->sanitizer->entities($status['url']) : '–',
				$status['scanned'] ? wireRelativeTimeStr(strtotime($status['scanned'])) : '–',
				$status['migrated'] ? wireRelativeTimeStr(strtotime($status['migrated'])) : '–',
				$status['empty'] ? $this->_('empty') : $this->_('has content'),
			]);
		}
		return $out . $table->render();
	}

	protected function renderWebsite(WebsitePage $website): string {
		$input = $this->wire()->input;
		$sanitizer = $this->wire()->sanitizer;
		$this->headline(sprintf($this->_('WordPress migration: %s'), (string) $website->getUnformatted('title')));
		$this->breadcrumb('./', $this->_('WordPress migration'));
		$out = '';

		if($input->requestMethod('POST')) {
			$this->wire()->session->CSRF()->validate();
			$action = (string) $input->post->name('action');
			try {
				$out .= match($action) {
					'scan' => $this->doScan($website, (string) $input->post->text('url', ['maxLength' => 2048])),
					'plan' => $this->doPlan($website, (string) $input->post->textarea('decisions', ['maxLength' => 1048576, 'stripTags' => false])),
					'migrate' => $this->doMigrate($website),
					'reset' => $input->post('confirm') ? $this->doReset($website) : $this->alert($this->_('Check "Delete all content of this website" to reset it.'), 'warning'),
					default => '',
				};
			} catch(\Throwable $e) {
				$out .= $this->alert($sanitizer->entities($e->getMessage()), 'danger');
			}
		}

		$status = $this->status($website);
		$plan = $this->read($website, 'plan.json');

		// 1. Scan
		$form = $this->form('scan');
		$field = $this->wire()->modules->get('InputfieldURL');
		$field->attr('name', 'url');
		$field->label = $this->_('1. WordPress REST API');
		$field->description = $this->_('The site\'s REST API address, e.g. https://wordpress.example.com/site/wp-json/. Scanning reads everything (pages, posts, options, menus in every language); it changes nothing here.');
		$field->attr('value', $status['url'] ?? '');
		$field->required = true;
		if($status['scanned']) $field->notes = sprintf($this->_('Scanned %s.'), wireRelativeTimeStr(strtotime($status['scanned'])));
		$form->add($field);
		$form->add($this->submit($this->_('Scan'), 'search'));
		$out .= $form->render();

		if(!$status['scanned']) return $out;

		// 2. Decisions and plan
		$form = $this->form('plan');
		$field = $this->wire()->modules->get('InputfieldTextarea');
		$field->attr('name', 'decisions');
		$field->label = $this->_('2. Decisions');
		$field->description = $this->_('Optional: a JSON object that changes the rules (names of collections and block types, documents, what to skip; see the module\'s API.md). Empty: the rules as they are. Saved in the module\'s decisions folder.');
		$path = $this->decisionsPath($website);
		$field->attr('value', is_file($path) ? (string) file_get_contents($path) : '');
		$field->attr('rows', 12);
		$field->attr('style', 'font-family: monospace');
		$form->add($field);
		$form->add($this->submit($this->_('Plan'), 'list'));
		$out .= $form->render();

		if($plan) {
			$report = WordPressPlan::report($plan);
			$out .= '<h2>' . $this->_('Plan') . '</h2>';
			$out .= "<pre style='white-space: pre-wrap; max-height: 60vh; overflow: auto'>" . $sanitizer->entities($report) . '</pre>';
		}

		// 3. Migrate, reset
		if($plan && !count($plan['errors'] ?? []) && ($plan['scanned'] ?? null) === $status['scanned']) {
			$form = $this->form('migrate');
			$markup = $this->wire()->modules->get('InputfieldMarkup');
			$markup->label = $this->_('3. Migrate');
			$markup->value = '<p>' . ($status['empty']
				? $this->_('Creates the block types, pages, documents, collections, globals and menus of the plan and copies the content, downloading the WordPress site\'s files. Take a website snapshot first if you want to undo it in one step; or reset the website.')
				: $this->_('The website has content: reset it first.')) . '</p>';
			$form->add($markup);
			if($status['empty']) $form->add($this->submit($this->_('Migrate'), 'play'));
			$out .= $form->render();
		}
		if(!$status['empty']) {
			$form = $this->form('reset');
			$check = $this->wire()->modules->get('InputfieldCheckbox');
			$check->attr('name', 'confirm');
			$check->label = $this->_('Reset');
			$check->label2 = $this->_('Delete all content of this website');
			$check->description = $this->_('Deletes its pages, documents, menus, data tables, collections (and items), globals and block types. The website page and its settings stay, and so do templates and fields.');
			$form->add($check);
			$form->add($this->submit($this->_('Reset website'), 'trash'));
			$out .= $form->render();
		}

		$result = $this->read($website, 'result.json');
		if($result) $out .= '<h2>' . $this->_('Last migration') . '</h2>' . $this->renderResult($result);
		return $out;
	}

	protected function doScan(WebsitePage $website, string $url): string {
		set_time_limit(0);
		$scan = $this->scan($website, $url);
		$this->plan($website);
		$pages = count($scan['pages'][$scan['defaultLanguage']] ?? []);
		return $this->alert(sprintf($this->_('Scanned: %d languages, %d pages in the default language. Planned with the rules and the decisions file.'), count($scan['languages']), $pages), 'success');
	}

	protected function doPlan(WebsitePage $website, string $decisions): string {
		$path = $this->decisionsPath($website);
		$decisions = trim($decisions);
		if($decisions === '') {
			if(is_file($path)) unlink($path);
		} else {
			$data = json_decode($decisions, true);
			if(!is_array($data)) throw new WireException($this->_('The decisions aren\'t a JSON object: ') . json_last_error_msg());
			$this->wire()->files->mkdir(dirname($path), true);
			file_put_contents($path, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
		}
		$plan = $this->plan($website);
		return count($plan['errors'])
			? $this->alert($this->_('Planned, with errors: see the plan.'), 'danger')
			: $this->alert($this->_('Planned.'), 'success');
	}

	protected function doMigrate(WebsitePage $website): string {
		$result = $this->migrate($website);
		$errors = (array) $result['errors'];
		return count($errors)
			? $this->alert($this->_('The migration stopped with errors (see below). Reset the website, fix the cause and migrate again.'), 'danger')
			: $this->alert($this->_('Migrated.'), 'success');
	}

	protected function doReset(WebsitePage $website): string {
		$deleted = $this->reset($website);
		return $this->alert(sprintf($this->_('Reset: %d pages deleted (with everything under them).'), $deleted), 'success');
	}

	protected function renderResult(array $result): string {
		$sanitizer = $this->wire()->sanitizer;
		$out = '<p>' . sprintf($this->_('Started %1$s, finished %2$s.'), $result['started'], $result['finished']) . '</p>';
		$table = $this->table([$this->_('Created'), $this->_('Count')]);
		foreach((array) $result['counts'] as $what => $count) $table->row([$sanitizer->entities($what), (int) $count]);
		$out .= $table->render();
		foreach(['errors' => $this->_('Errors'), 'warnings' => $this->_('Warnings')] as $key => $label) {
			$list = (array) ($result[$key] ?? []);
			if(!count($list)) continue;
			$out .= "<h3>$label</h3><ul>";
			foreach($list as $where => $message) $out .= '<li>' . (is_string($where) ? '<strong>' . $sanitizer->entities($where) . '</strong>: ' : '') . $sanitizer->entities((string) $message) . '</li>';
			$out .= '</ul>';
		}
		return $out;
	}

	protected function alert(string $html, string $type): string {
		return "<p class='uk-alert uk-alert-$type'>$html</p>";
	}

	protected function form(string $action): InputfieldForm {
		/** @var InputfieldForm $form */
		$form = $this->wire()->modules->get('InputfieldForm');
		$form->attr('method', 'post');
		$form->attr('action', './?website=' . $this->wire()->input->get->pageName('website'));
		$hidden = $this->wire()->modules->get('InputfieldHidden');
		$hidden->attr('name', 'action');
		$hidden->attr('value', $action);
		$form->add($hidden);
		return $form;
	}

	protected function submit(string $label, string $icon): InputfieldSubmit {
		/** @var InputfieldSubmit $submit */
		$submit = $this->wire()->modules->get('InputfieldSubmit');
		$submit->attr('name', 'submit_' . strtolower(preg_replace('/\W+/', '_', $label)));
		$submit->attr('value', $label);
		$submit->icon = $icon;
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

	/* ---------------------------------------------------------------------------------- */
	/* Settings                                                                           */
	/* ---------------------------------------------------------------------------------- */

	public function getModuleConfigInputfields(InputfieldWrapper $inputfields): void {
		$modules = $this->wire()->modules;
		$field = $modules->get('InputfieldText');
		$field->attr('name', 'wpUser');
		$field->label = $this->_('WordPress user');
		$field->description = $this->_('A user who is an administrator of the WordPress site being migrated (not only a network user).');
		$field->attr('value', $this->wpUser);
		$field->columnWidth = 50;
		$inputfields->add($field);

		$field = $modules->get('InputfieldText');
		$field->attr('name', 'wpPassword');
		$field->attr('type', 'password');
		$field->label = $this->_('Application Password');
		$field->description = $this->_('Users → Profile → Application Passwords in WordPress. Stored in the database: revoke it when the migrations are done.');
		$field->attr('value', $this->wpPassword);
		$field->columnWidth = 50;
		$inputfields->add($field);
	}
}
