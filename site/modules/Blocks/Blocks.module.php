<?php namespace ProcessWire;

/**
 * Blocks
 *
 * What the CMS app needs to edit the blocks on pages, for every website user: adding a block
 * to a page (an empty item of its `blocks` repeater, so files can be uploaded to it at once)
 * and the field groups block forms render. Block types themselves are built by developers
 * (BlocksBuilder module); their schema format and checks are site/classes/BlockSchema.php.
 *
 *   Blocks.module.php   add(), groups()
 *   api/                /api/blocks/… (logged-in users; access per page)
 *
 * Installed on every environment by site/RockMigrations/afterData.php: the CMS can't add
 * blocks without it.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class Blocks extends WireData implements Module {

	public static function getModuleInfo(): array {
		return [
			'title' => 'Blocks',
			'version' => 100,
			'summary' => 'Add blocks to pages and read field groups, for the CMS app',
			'author' => 'Ivan Milincic',
			'icon' => 'cubes',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'JsonApi', 'Validation'],
		];
	}

	/**
	 * Add an empty block of a type to the end of a page's blocks
	 *
	 * The block is saved at once, so files can be uploaded to it. An empty block is a
	 * placeholder: the public API leaves it out. Saving the page without it deletes it.
	 *
	 * @param Page $page A page with the `blocks` field that the current user may edit
	 * @param Page $type A block type of the page's website
	 * @return RepeaterPage The new block (item of the `blocks` repeater)
	 * @throws WirePermissionException When the user can't edit the page's blocks
	 * @throws WebsiteRuleException When the type isn't a block type of the page's website
	 *
	 */
	public function add(Page $page, Page $type): RepeaterPage {
		if(!$page->id || !$page->template->hasField('blocks') || !$page->editable('blocks')) {
			throw new WirePermissionException('Not allowed to add blocks to this page');
		}
		$websites = Websites::instance();
		if(!$type->id || $type->template->name !== 'block' || $type->isTrash() || !Websites::same($websites->websiteOf($type), $websites->websiteOf($page))) {
			throw new WebsiteRuleException('Not a block type of this website', ['block' => 'Not a block type of this website']);
		}
		$page->of(false);
		$item = $page->getUnformatted('blocks')->getNewItem();
		$item->of(false);
		$item->block = $type;
		$item->json_data = '';
		$item->save();
		$page->save('blocks');
		return $item;
	}

	/**
	 * Every field group (FieldsetPage field) with its fields as block field definitions
	 *
	 * @return array[] [ { name, label, description, fields } ] (BlockSchema::groupDef)
	 *
	 */
	public function groups(): array {
		return BlockSchema::groups();
	}
}
