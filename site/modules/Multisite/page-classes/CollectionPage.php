<?php namespace ProcessWire;

/**
 * Page class of the `collection` template: a list of items with the same fields
 *
 * Its json_schema holds the items' fields in the block schema's format (BlockSchema), and what
 * an item and its title are called:
 *
 * ~~~~~
 * { "itemLabel": "Team member", "titleLabel": "Name", "fields": [ { "name": "role", "kind": "text" } ] }
 * ~~~~~
 *
 * Its items (`collection_item` pages) hold their values in json_data, as a global does.
 *
 * @property string $title
 * @property string $columns Item fields shown as table columns in the CMS, space separated
 * @property string $json_schema
 *
 */
class CollectionPage extends Page {

	/** Keys of the schema besides `fields`: what one item is called, the label of its title */
	const schemaLabels = ['itemLabel', 'titleLabel'];

	/** Names the items' fields can't have: every item has these, and they can be table columns */
	const reservedFields = ['title', 'created', 'modified'];

	/**
	 * Parse, check and normalize a collection's json_schema
	 *
	 * @param string $json
	 * @return array { itemLabel?, titleLabel?, fields: field definitions (BlockSchema) }
	 * @throws WebsiteRuleException With errors keyed by path ("fields.2.kind")
	 *
	 */
	public static function parseSchema(string $json): array {
		$schema = BlockSchema::parseSchema($json);
		$errors = [];
		foreach($schema['fields'] as $i => $def) {
			if(in_array($def['name'], self::reservedFields, true)) $errors["fields.$i.name"] = "Every item has \"$def[name]\": choose another name";
		}
		if(count($errors)) throw new WebsiteRuleException('Check the fields', $errors);
		$data = json_decode($json, true);
		$labels = [];
		foreach(self::schemaLabels as $key) {
			$label = is_string($data[$key] ?? null) ? trim(wire()->sanitizer->text($data[$key])) : '';
			if($label !== '') $labels[$key] = $label;
		}
		return $labels + $schema;
	}

	/**
	 * The schema: the items' fields and labels; no fields when it is empty or invalid
	 *
	 * @return array { itemLabel?, titleLabel?, fields }
	 *
	 */
	public function schema(): array {
		try {
			return self::parseSchema((string) $this->getUnformatted('json_schema'));
		} catch(WebsiteRuleException) {
			return ['fields' => []];
		}
	}

	/**
	 * The fields shown as table columns in the CMS, in order
	 *
	 * @return string[]
	 *
	 */
	public function columnNames(): array {
		return Websites::splitNames((string) $this->getUnformatted('columns'));
	}
}
