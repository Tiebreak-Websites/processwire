<?php

namespace ProcessWire;

/**
 * Role: developer
 *
 * Marks the people who build and maintain the CMS and websites' front ends. Developers also
 * have the superuser role. Only they build block types, globals, collections and custom pages
 * (Websites::isDeveloper()) and see dev tools (API docs, UI kit). It has no permissions of its
 * own: never give it to a user without the superuser role (see site/AGENTS.md).
 */
return ['page-view'];
