<?php namespace ProcessWire;

if(!defined("PROCESSWIRE")) die();

/** @var ProcessWire $wire */

/**
 * ProcessWire Bootstrap API Ready
 * ===============================
 * This ready.php file is called during ProcessWire bootstrap initialization process.
 * This occurs after the current page has been determined and the API is fully ready
 * to use, but before the current page has started rendering. This file receives a
 * copy of all ProcessWire API variables.
 *
 */

// The brand: the home page's title (the network settings), else VITE_CMS_NAME (site/config.php).
// Login emails, passkeys and the MCP server show it; emails are sent in its name unless the
// email settings give a sender name.
$config->cmsName = Websites::instance()->brandName() ?: $config->cmsName;
if($config->cmsName !== '' && empty($config->wireMail['fromName'])) {
	$config->wireMail = array_merge(is_array($config->wireMail) ? $config->wireMail : [], ['fromName' => $config->cmsName]);
}
