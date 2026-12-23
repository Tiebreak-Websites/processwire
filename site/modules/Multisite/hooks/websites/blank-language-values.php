<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-blank-language-values
 *
 * A new multi-language field (made in the admin, by a builder or a migration) remains blank in
 * a language without a value ("Blank behavior": inherit nothing), unless it is one of
 * Websites::inheritBlankFields (title, link_url…). Change it per field in the admin.
 */
return [
	'hook' => 'Fields::saveReady',
	'handler' => function (HookEvent $event) {
		$field = $event->arguments(0);
		if(!$field instanceof Field || $field->id || !$field->type instanceof FieldtypeLanguageInterface) return;
		if(in_array($field->name, Websites::inheritBlankFields, true)) return;
		$field->set('langBlankInherit', LanguagesPageFieldValue::langBlankInheritNone);
	},
];
