<?php namespace ProcessWire;

/**
 * Seed: the Example website, for development and testing
 *
 * Creates (or completes; idempotent) the "example" website with pages built from blocks,
 * block types, menus, an FAQ collection, the faq_item template it uses (a template as made
 * in the admin), and two users: example-admin (website-admin) and example-editor
 * (website-editor), both with access to the Example website only. Also creates an empty
 * "other" website, to test that users can't reach websites that aren't theirs.
 *
 * Development only (APP_ENV=development). Run:
 *   ddev exec php site/seeds/example.php
 *
 * Users' password: env EXAMPLE_PASSWORD, default "example-password-1".
 *
 * Block types and the pages' blocks are reset to the definitions here on every run.
 *
 */

if(PHP_SAPI !== 'cli') exit(1);
include(dirname(__DIR__, 2) . '/index.php');

/** @var ProcessWire $wire */
$config = $wire->config;
$pages = $wire->pages;
$templates = $wire->templates;
$fields = $wire->fields;
$users = $wire->users;

if($config->get('env') !== 'development') {
	echo "The example seed only runs with APP_ENV=development\n";
	exit(1);
}

$users->setCurrentUser($users->get($config->superUserPageID));

/**
 * Get a child page by name, or create it; then set values that are missing (or always, with $force)
 */
$page = function(Page $parent, string $template, string $name, array $values = [], bool $force = false) use ($pages): Page {
	$p = $parent->child("name=$name, include=all");
	$new = !$p->id;
	if($new) $p = $pages->new(['template' => $template, 'parent' => $parent, 'name' => $name]);
	$p->of(false);
	foreach($values as $key => $value) {
		$current = $p->getUnformatted($key);
		$empty = $current === null || $current === "" || $current === 0 || ($current instanceof WireArray && !$current->count()) || ($current instanceof Page && !$current->id);
		if($new || $force || $empty) $p->set($key, $value);
	}
	$p->save();
	echo ($new ? "created " : "ok      ") . $p->path . "\n";
	return $p;
};

/** JSON helper */
$json = fn(array $data): string => json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

// --- An item template, as it would be made in the admin -------------------------------

if(!$templates->get('faq_item')) {
	$fieldgroup = new Fieldgroup();
	$fieldgroup->name = 'faq_item';
	$fieldgroup->add($fields->get('title'));
	$fieldgroup->add($fields->get('body'));
	$fieldgroup->save();
	$template = new Template();
	$template->name = 'faq_item';
	$template->label = 'FAQ item';
	$template->fieldgroup = $fieldgroup;
	$template->noChildren = 1;
	$template->tags = Websites::itemTemplateTag; // an item template of collections
	$template->save();
	foreach(['title' => 'Question', 'body' => 'Answer'] as $fieldName => $label) {
		$field = $template->fieldgroup->getFieldContext($fieldName);
		$field->label = $label;
		$fields->saveFieldgroupContext($field, $template->fieldgroup);
	}
	echo "created template faq_item\n";
}

// --- The website and its block types ---------------------------------------------------

$home = $pages->get(1);
$website = $page($home, 'website', 'example', [
	'title' => 'Example',
	'link_url' => 'https://example.com',
	'templates' => 'blocks-page basic-page custom-page',
]);
if(!$website->languages->count()) {
	$website->languages->add($wire->languages->getDefault());
	$website->save('languages');
}
/** @var WebsitePage $website */
// Page templates: all three, also when the website exists from an earlier run
$names = Websites::splitNames((string) $website->getUnformatted('templates'));
if(array_diff(['blocks-page', 'basic-page', 'custom-page'], $names)) {
	$website->of(false);
	$website->templates = implode(' ', array_unique(array_merge($names, ['blocks-page', 'basic-page', 'custom-page'])));
	$website->save('templates');
}
$website->ensureContainers();

$blocks = $website->container('blocks');
// Block types: their schemas are always reset to these (BlockSchema format, see site/modules/Multisite/classes/BlockSchema.php)
$blockType = function(string $name, string $title, array $fields) use ($page, $blocks, $json): Page {
	return $page($blocks, 'block', $name, ['title' => $title, 'json_schema' => $json(['fields' => $fields])], true);
};
$hero = $blockType('hero', 'Hero', [
	['name' => 'headline', 'kind' => 'text', 'label' => 'Headline', 'required' => true],
	['name' => 'text', 'kind' => 'textarea', 'label' => 'Text'],
	['name' => 'tab_media', 'kind' => 'tab', 'label' => 'Media'], // layout only: a tab in the form
	['name' => 'image', 'kind' => 'image', 'label' => 'Image', 'maxFiles' => 1],
	['name' => 'button', 'kind' => 'group', 'field' => 'button', 'label' => 'Button'],
]);
$text = $blockType('text', 'Text', [
	['name' => 'body', 'kind' => 'richtext', 'label' => 'Text', 'required' => true],
]);
$faqBlock = $blockType('faq', 'FAQ', [
	['name' => 'heading', 'kind' => 'text', 'label' => 'Heading'],
	['name' => 'collection', 'kind' => 'page', 'label' => 'Questions from', 'templates' => ['collection'], 'required' => true],
]);
$cards = $blockType('cards', 'Cards', [
	['name' => 'heading', 'kind' => 'text', 'label' => 'Heading'],
	['name' => 'layout', 'kind' => 'options', 'label' => 'Layout', 'options' => [
		['value' => 'grid', 'title' => 'Grid'],
		['value' => 'list', 'title' => 'List'],
	]],
	['name' => 'cards', 'kind' => 'repeater', 'label' => 'Cards', 'maxItems' => 12, 'fields' => [
		['name' => 'title', 'kind' => 'text', 'label' => 'Title', 'required' => true],
		['name' => 'text', 'kind' => 'textarea', 'label' => 'Text'],
		['name' => 'link', 'kind' => 'page', 'label' => 'Link'],
	]],
]);

// --- Collections -----------------------------------------------------------------------

$faq = $page($website->container('collections'), 'collection', 'faq', [
	'title' => 'FAQ',
	'templates' => 'faq_item',
	'columns' => 'title modified',
]);
$questions = [
	'what-is-example' => ['What is Example?', '<p>A website to develop and test the CMS with.</p>'],
	'who-can-edit' => ['Who can edit it?', '<p>example-admin and example-editor, and superusers.</p>'],
	'how-are-pages-built' => ['How are pages built?', '<p>From blocks: each block type is defined per website.</p>'],
];
foreach($questions as $name => [$question, $answer]) {
	$page($faq, 'faq_item', $name, ['title' => $question, 'body' => $answer]);
}

// --- Pages -----------------------------------------------------------------------------

/**
 * Give a page these blocks (replacing its blocks): [ [block type, values, image file or null], … ]
 * Its blocks are its json_data (PageBlocks); a block keeps its id while its place and type stay.
 */
$setBlocks = function(Page $p, array $items) use ($pages) {
	$p->of(false);
	$old = PageBlocks::of($p);
	$blocks = [];
	foreach(array_values($items) as $i => $entry) {
		[$block, $values] = $entry;
		$image = $entry[2] ?? null;
		if($image) { // files of the page; the values name them
			$file = $p->images->get(basename($image));
			if(!$file) {
				$p->images->add($image);
				$p->save('images');
				$file = $p->images->last();
			}
			$values['image'] = $file->basename;
		}
		$id = ($old[$i]['type'] ?? null) === $block->name ? (int) $old[$i]['id'] : 0;
		$blocks[] = ['id' => $id, 'type' => $block->name, 'published' => true, 'languages' => [], 'data' => $values];
	}
	$p->set('json_data', PageBlocks::encode($blocks));
	$p->save('json_data');
};

/**
 * A generated placeholder image (PNG) with a color and a label
 */
$placeholder = function(string $name, array $rgb, string $label): string {
	$file = sys_get_temp_dir() . "/$name.png";
	$img = imagecreatetruecolor(1200, 600);
	imagefill($img, 0, 0, imagecolorallocate($img, ...$rgb));
	imagestring($img, 5, 40, 40, $label, imagecolorallocate($img, 255, 255, 255));
	imagepng($img, $file);
	imagedestroy($img);
	return $file;
};

$pagesRoot = $website->container('pages');
$homePage = $page($pagesRoot, 'blocks-page', 'home', ['title' => 'Home']);
$about = $page($pagesRoot, 'blocks-page', 'about', ['title' => 'About']);
// SEO (the seo field group): description of the pages that have one
foreach([[$homePage, 'The Example website of the CMS.'], [$about, 'About the Example website.']] as [$p, $description]) {
	$p->of(false);
	if((string) $p->seo->getUnformatted('summary') === '') {
		$p->seo->of(false);
		$p->seo->summary = $description;
		$p->save('seo');
	}
}
$team = $page($about, 'blocks-page', 'team', ['title' => 'Team']);
$contact = $page($pagesRoot, 'blocks-page', 'contact', ['title' => 'Contact']);
// A basic page: title and rich text (in the main menu, as the template's showcase)
$basicPage = $page($pagesRoot, 'basic-page', 'basic-page', [
	'title' => 'Basic page',
	'body' => '<p>This page shows the basic page template: a title and rich text. For terms, privacy policies and other documents with a PDF version, see the documents.</p>',
]);
// A custom page: fields of its own (json_schema, built by developers) and their values (json_data)
$pricing = $page($pagesRoot, Websites::customPageTemplate, 'pricing', ['title' => 'Pricing']);
$pricing->of(false);
$pricing->json_schema = $json(['fields' => [
	['name' => 'intro', 'kind' => 'textarea', 'label' => 'Intro'],
	['name' => 'plans', 'kind' => 'repeater', 'label' => 'Plans', 'fields' => [
		['name' => 'name', 'kind' => 'text', 'label' => 'Name', 'required' => true],
		['name' => 'price', 'kind' => 'text', 'label' => 'Price'],
		['name' => 'features', 'kind' => 'textarea', 'label' => 'Features'],
	]],
	['name' => 'contact', 'kind' => 'page', 'label' => 'Contact page'],
]]);
$pricing->json_data = $json([
	'intro' => ['default' => 'This page shows the custom page template: fields of its own, without block types.'],
	'plans' => [
		['name' => ['default' => 'Starter'], 'price' => ['default' => '€9 / month'], 'features' => ['default' => "1 website\nEmail support"]],
		['name' => ['default' => 'Pro'], 'price' => ['default' => '€29 / month'], 'features' => ['default' => "5 websites\nPriority support"]],
	],
	'contact' => $contact->id,
]);
$pricing->save();

$setBlocks($homePage, [
	[$hero, [
		'headline' => ['default' => 'Welcome to Example'],
		'text' => ['default' => 'A website built from blocks.'],
		'button' => ['title' => ['default' => 'About us'], 'link_page' => $about->id],
	], $placeholder('example-hero', [40, 90, 160], 'Example hero')],
	[$cards, [
		'heading' => ['default' => 'What we do'],
		'layout' => 'grid',
		'cards' => [
			['title' => ['default' => 'Pages'], 'text' => ['default' => 'Built from blocks.'], 'link' => $about->id],
			['title' => ['default' => 'Collections'], 'text' => ['default' => 'Lists of items, like this FAQ.']],
			['title' => ['default' => 'Menus'], 'text' => ['default' => 'Links to pages and other addresses.']],
		],
	]],
	[$faqBlock, ['heading' => ['default' => 'Questions'], 'collection' => $faq->id]],
]);
$setBlocks($about, [
	[$text, ['body' => ['default' => '<p>Example is the test website of the CMS.</p>']]],
]);
$setBlocks($team, [
	[$text, ['body' => ['default' => '<p>The people behind Example.</p>']]],
]);
$setBlocks($contact, [
	[$hero, ['headline' => ['default' => 'Contact us']]],
]);

// --- Menus -----------------------------------------------------------------------------

$menus = $website->container('menus');
$main = $page($menus, 'menu', 'main', ['title' => 'Main menu']);
$page($main, 'menu_item', 'home', ['title' => 'Home', 'link_page' => $homePage]);
$aboutItem = $page($main, 'menu_item', 'about', ['title' => 'About', 'link_page' => $about]);
$page($aboutItem, 'menu_item', 'team', ['title' => 'Team', 'link_page' => $team]);
$page($main, 'menu_item', 'contact', ['title' => 'Contact', 'link_page' => $contact]);
$page($main, 'menu_item', 'basic-page', ['title' => 'Basic page', 'link_page' => $basicPage]);
$page($main, 'menu_item', 'pricing', ['title' => 'Pricing', 'link_page' => $pricing]);
$footer = $page($menus, 'menu', 'footer', ['title' => 'Footer menu']);
$page($footer, 'menu_item', 'processwire', ['title' => 'Built with ProcessWire', 'link_url' => 'https://processwire.com', 'new_tab' => 1]);
// Documents have no page to link to: a custom link to the front end's documents section
$page($footer, 'menu_item', 'documents', ['title' => 'Documents', 'link_url' => '/documents/']);

// --- Another website (empty), to test access between websites ---------------------------

$other = $page($home, 'website', 'other', ['title' => 'Other website', 'link_url' => 'https://other.example']);
if(!$other->languages->count()) {
	$other->languages->add($wire->languages->getDefault());
	$other->save('languages');
}

// --- Users -----------------------------------------------------------------------------

$password = (string) (getenv('EXAMPLE_PASSWORD') ?: 'example-password-1');
foreach(['example-admin' => Websites::roleAdmin, 'example-editor' => Websites::roleEditor] as $name => $role) {
	$u = $users->get("name=$name");
	$new = !$u->id;
	if($new) $u = $users->new(['name' => $name]);
	$u->of(false);
	$u->email = "$name@example.com";
	$u->pass = $password;
	$u->addRole($role);
	$u->websites->removeAll();
	$u->websites->add($website);
	$u->save();
	echo ($new ? "created " : "ok      ") . "user $name ($role) on " . $website->name . "\n";
}

echo "\nDone. Users example-admin and example-editor, password: $password\n";
