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

// Classes only this instance needs: every class in site/classes/ is autoloaded (ProcessWire
// itself only autoloads *Page classes there). The network's classes are in the Multisite module.
$wire->classLoader->addNamespace('ProcessWire', $wire->config->paths->classes);

// One-off (2026-12-21): Multisite loads first and registers the network's classes (Websites,
// WebsitePage…) since it became autoload, which ProcessWire only knows after a Modules →
// Refresh. Until then (the first deploy of that change), load it here, so site/ready.php and
// the migrations find its classes. Remove once every environment has refreshed.
if(!class_exists(__NAMESPACE__ . '\\Multisite', false)) $wire->modules->get('Multisite');
