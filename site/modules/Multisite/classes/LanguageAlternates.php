<?php namespace ProcessWire;

/**
 * Language alternate fields of file and image fields (LanguageSupportFields)
 *
 * Files have no values per language of their own. ProcessWire's way to have them per language is
 * a field per non-default language named `{field}_{language}` (`pdf_de`, `pdf_es`) next to
 * `{field}` in the same template: in that language ProcessWire uses the alternate when it holds
 * a file, else `{field}` (the default language's).
 *
 * Builders treat a field and its alternates as one field that is "per language": turning it on
 * for a template adds every alternate (created when missing, with the field's settings), after
 * the field, in the languages' order; turning it off removes them. A language added later gets
 * its alternates on the next migration (Multisite's migrations/afterData.php). Read by WebsiteApi,
 * shown by the CMS app as one field following the language switch.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class LanguageAlternates extends Wire {

	/** Tag of alternate fields (Setup → Fields groups them by it) */
	const tag = 'language-alternates';

	/**
	 * Fields that can have alternates: files and images
	 */
	public function supports(Field $field): bool {
		return $field->type instanceof FieldtypeFile && $this->languages() !== [];
	}

	/**
	 * Non-default languages, in their order
	 *
	 * @return Language[]
	 *
	 */
	public function languages(): array {
		$languages = $this->wire()->languages;
		if(!$languages || !$this->wire()->modules->isInstalled('LanguageSupportFields')) return [];
		$out = [];
		foreach($languages as $language) {
			/** @var Language $language */
			if(!$language->isDefault()) $out[] = $language;
		}
		return $out;
	}

	/**
	 * Name of a field's alternate in a language: `pdf` in `de-ch` is `pdf_de_ch`
	 */
	public function name(string $fieldName, Language $language): string {
		return $fieldName . '_' . str_replace(['-', '.'], '_', $language->name);
	}

	/**
	 * Names of a field's alternates, by language name
	 *
	 * @return array<string, string>
	 *
	 */
	public function names(string $fieldName): array {
		$out = [];
		foreach($this->languages() as $language) $out[$language->name] = $this->name($fieldName, $language);
		return $out;
	}

	/**
	 * The field an alternate belongs to (by name: `pdf_de` is `pdf`'s when `pdf` exists), or null
	 */
	public function parentOf(string $name): ?Field {
		foreach($this->languages() as $language) {
			$suffix = '_' . str_replace(['-', '.'], '_', $language->name);
			if(!str_ends_with($name, $suffix) || strlen($name) === strlen($suffix)) continue;
			$parent = $this->wire()->fields->get(substr($name, 0, -strlen($suffix)));
			if($parent && $this->supports($parent)) return $parent;
		}
		return null;
	}

	/**
	 * Alternates of a template's fields: { field name: [ alternate names ] }, for fields that
	 * have at least one alternate in the template
	 *
	 * @return array<string, string[]>
	 *
	 */
	public function of(Template $template): array {
		$out = [];
		$fieldgroup = $template->fieldgroup;
		foreach($fieldgroup as $field) {
			if(!$this->supports($field)) continue;
			$names = array_values(array_filter($this->names($field->name), fn($name) => $fieldgroup->hasField($name)));
			if($names) $out[$field->name] = $names;
		}
		return $out;
	}

	/**
	 * Does the field have alternates in the template (is it per language there)?
	 */
	public function has(Template $template, Field $field): bool {
		return isset($this->of($template)[$field->name]);
	}

	/**
	 * Why a field can't get alternates, or null: an alternate's name is taken by another kind
	 * of field
	 */
	public function conflict(string $fieldName, string $fieldtype): ?string {
		foreach($this->names($fieldName) as $name) {
			$existing = $this->wire()->fields->get($name);
			if($existing && $existing->type->className() !== $fieldtype) return "A field named \"$name\" exists: it would be this field's alternate in another language";
		}
		return null;
	}

	/**
	 * A field's alternates, created when missing, their settings the field's own: one per
	 * non-default language, in the languages' order
	 *
	 * @return Field[]
	 *
	 */
	public function fields(Field $field): array {
		$out = [];
		$default = $this->wire()->languages->getDefault();
		foreach($this->languages() as $language) {
			$name = $this->name($field->name, $language);
			$alt = $this->wire()->fields->get($name);
			if($alt && $alt->type->className() !== $field->type->className()) continue; // conflict(): checked before
			if(!$alt) {
				$alt = $this->wire(new Field());
				$alt->type = $field->type;
				$alt->name = $name;
			}
			// Settings of the field (extensions, max files…), not its texts, tags or conditions
			// (an alternate is never required: empty, the default language's is used)
			foreach($field->getArray() as $key => $value) {
				if(preg_match('/^(label|description|notes|tags|required|requiredIf|showIf)\d*$/', $key)) continue;
				$alt->set($key, $value);
			}
			$title = (string) $language->getLanguageValue($default, 'title') ?: $language->name;
			$label = $field->getLabel() ?: $field->name;
			$alt->label = "$label ($title)";
			$alt->description = "The $label in $title. Empty: the default language's is used.";
			$alt->tags = self::tag;
			$alt->save();
			$out[] = $alt;
		}
		return $out;
	}

	/**
	 * Make a field per language in a template: its alternates (fields()) added after it and
	 * labelled in the template like it ("PDF version (Deutsch)")
	 */
	public function add(Template $template, Field $field): void {
		$fieldgroup = $template->fieldgroup;
		if(!$fieldgroup->hasField($field)) return;
		$previous = $fieldgroup->getField($field->name);
		$changed = false;
		foreach($this->fields($field) as $alt) {
			if(!$fieldgroup->hasField($alt)) $fieldgroup->add($alt);
			$fieldgroup->insertAfter($alt, $previous);
			$previous = $alt;
			$changed = true;
		}
		if($changed) $fieldgroup->save();
		$this->label($template, $field);
	}

	/**
	 * Alternates' labels in a template: the field's label there and the language, its width
	 */
	public function label(Template $template, Field $field): void {
		$fieldgroup = $template->fieldgroup;
		$ctx = $fieldgroup->getFieldContext($field) ?: $field;
		$label = $ctx->getLabel() ?: $field->name;
		$default = $this->wire()->languages->getDefault();
		foreach($this->languages() as $language) {
			$alt = $fieldgroup->getFieldContext($this->name($field->name, $language));
			if(!$alt) continue;
			$title = (string) $language->getLanguageValue($default, 'title') ?: $language->name;
			$alt->label = "$label ($title)";
			$alt->description = "Empty: the default language's is used.";
			$alt->columnWidth = (int) $ctx->columnWidth;
			$alt->required = 0;
			$fieldgroup->saveFieldContext($alt);
		}
	}

	/**
	 * Make a field one for all languages in a template: its alternates removed (with their files
	 * on the template's pages). The alternate fields stay, as other fields do.
	 */
	public function remove(Template $template, Field $field): void {
		$fieldgroup = $template->fieldgroup;
		$changed = false;
		foreach($this->names($field->name) as $name) {
			$alt = $fieldgroup->getField($name);
			if(!$alt) continue;
			$fieldgroup->remove($alt);
			$changed = true;
		}
		if($changed) $fieldgroup->save();
	}
}
