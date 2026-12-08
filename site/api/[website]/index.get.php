<?php namespace ProcessWire;

/**
 * Website
 *
 * Name, title, front-end URL, languages (default first) and settings (fields added to the
 * website template in the admin). `?lang` must be one of the website's languages; without
 * it, the website's default language.
 */
return WebsiteApi::forRequest($params['website'])->info();
