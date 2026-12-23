<?php

namespace ProcessWire;

/**
 * Migration hook (MigrationHelper): runs after the settings of every module's migrations/
 * items. Runs on every migration and before the module is installed, so it is idempotent.
 *
 * A document's PDF is per language: `pdf` gets its language alternate fields (pdf_es…, Multisite's
 * LanguageAlternates). A language added later gets its own on the next migration.
 */

$template = wire()->templates->get('document');
$field = wire()->fields->get('pdf');
$alternates = wire(new LanguageAlternates());
if ($template && $field && $alternates->languages()) $alternates->add($template, $field);
