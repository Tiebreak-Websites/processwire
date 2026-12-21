<?php namespace ProcessWire;

/**
 * Blocks
 *
 * What the CMS app needs to edit the blocks on pages, for every website user: the field groups
 * block forms render. A page's blocks are its json_data (site/modules/Multisite/classes/PageBlocks.php), written
 * through JsonApi; block types are built by developers (BlocksBuilder module); their schema
 * format and checks are site/modules/Multisite/classes/BlockSchema.php.
 *
 *   Blocks.module.php   groups()
 *   api/                /api/blocks/… (logged-in users)
 *
 * Installed on every environment by site/RockMigrations/afterData.php: block forms with field
 * groups need it.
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
			'summary' => 'Field groups for the block forms of the CMS app',
			'author' => 'Ivan Milincic',
			'icon' => 'cubes',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'JsonApi', 'Validation'],
		];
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
