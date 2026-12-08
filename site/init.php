<?php namespace ProcessWire;

if(!defined("PROCESSWIRE")) die();

/** @var ProcessWire $wire */

/**
 * ProcessWire Bootstrap Initialization
 *
 * Runs after autoload modules are initialized, before the current page is determined.
 * Hooks don't go here: they are files in site/hooks/ (AutoloadHooks).
 *
 */

// Autoload every class in site/classes/ (ProcessWire only autoloads *Page classes there),
// e.g. Websites and WebsiteRuleException
$wire->classLoader->addNamespace('ProcessWire', $wire->config->paths->classes);
