<?php namespace ProcessWire;

/**
 * ProcessWire Configuration File
 *
 * All environment-specific values (database, salts, hosts, debug) come from the .env file in
 * the project root or from real environment variables (which win), see site/env.php and
 * .env.example. This file holds no secrets and is safe to commit.
 *
 * See /wire/config.php for all available options.
 *
 * ProcessWire 3.x, Copyright 2026 by Ryan Cramer
 * https://processwire.com
 *
 */

if(!defined("PROCESSWIRE")) die();

/** @var Config $config */

require_once(__DIR__ . '/env.php');
loadEnvFile(dirname(__DIR__) . '/.env');

/**
 * Get a required environment variable, or stop with a clear error
 *
 * @param string $name
 * @return string
 *
 */
$requireEnv = function($name) {
	$value = env($name);
	if($value === null) {
		header('HTTP/1.1 500 Internal Server Error');
		die("Missing required environment variable $name (see .env.example)");
	}
	return (string) $value;
};

/*** ENVIRONMENT *************************************************************************/

// development, staging or production
$config->env = env('APP_ENV', 'production');

// Show errors to everyone? Keep false in production (errors still go to superusers and logs)
$config->debug = (bool) env('DEBUG', false);

// Hostnames this install answers to (comma separated)
$config->httpHosts = array_values(array_filter(array_map('trim', explode(',', (string) env('HTTP_HOSTS', '')))));

// Origin of the CMS app (cms/), for modules that need it (CORS, links in emails)
$config->cmsUrl = rtrim((string) env('CMS_URL', ''), '/');

// Name of the CMS app, the brand: the home page's title replaces it in site/ready.php (the
// network settings); VITE_CMS_NAME is the fallback. AI apps show it for the MCP server, passkey
// providers next to the account, login emails in their subject and sender
$config->cmsName = trim((string) env('VITE_CMS_NAME', ''));

// Origin of the documentation site (docs/), linked from the admin's and the CMS app's user menus
$config->docsUrl = rtrim((string) env('DOCS_URL', ''), '/');

// Where the Astro starter (astro/) runs, linked from the CMS app's user menu for developers
$config->astroUrl = rtrim((string) env('ASTRO_URL', ''), '/');

$config->timezone = env('TIMEZONE', 'UTC');

// The database session in PHP's timezone, so NOW() and timestamps match PHP's time. As an
// offset for this moment (DST included): MySQL's named zones need its time zone tables, which
// containers often don't have.
$config->dbInitCommand = "SET NAMES '{charset}', time_zone = '"
	. (new \DateTime('now', new \DateTimeZone($config->timezone)))->format('P') . "'";

/*** DATABASE ****************************************************************************/

$config->dbHost = env('DB_HOST', 'localhost');
$config->dbName = $requireEnv('DB_NAME');
$config->dbUser = $requireEnv('DB_USER');
$config->dbPass = (string) env('DB_PASS', '');
$config->dbPort = env('DB_PORT', '3306');
$config->dbCharset = 'utf8mb4';
$config->dbEngine = 'InnoDB';

/*** SECURITY ****************************************************************************/

// Never change these once set: user passwords and internal hashes depend on them.
// Must be the same in every environment that shares the database.
$config->userAuthSalt = $requireEnv('USER_AUTH_SALT');
$config->tableSalt = $requireEnv('TABLE_SALT');

// Session cookie name; changing it logs everyone out
$config->sessionName = env('SESSION_NAME', 'pw');

$config->chmodDir = '0755';
$config->chmodFile = '0644';

/*** SITE ********************************************************************************/

// Headless: no front-end template files. Content is served by the APIs under /api/.
$config->useFunctionsAPI = true;
$config->usePageClasses = true;
$config->templateCompile = false;

// Page files in nested folders (site/assets/files/0/01/23/456/ for page 123456), not one
// folder per page in site/assets/files/: many websites make hundreds of thousands of pages.
// Existing site/assets/files/{id}/ folders keep working; new pages get nested folders.
$config->pagefileExtendedPaths = true;

$config->defaultAdminTheme = 'AdminThemeUikit';
$config->AdminThemeUikit('themeName', 'default');

// Install date, used for backwards-compatible behaviors. Leave as-is.
$config->installed = 1796729471;
