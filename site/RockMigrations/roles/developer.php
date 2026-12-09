<?php

namespace ProcessWire;

/**
 * Role: developer
 *
 * Marks the people who build and maintain the CMS and websites' front ends. Developers also
 * have the superuser role, so their rights are a superuser's; this role only says who is a
 * developer, for developer-only things (API docs, dev tools). It has no permissions of its
 * own: never give it to a user without the superuser role (see site/AGENTS.md).
 */
return ['page-view'];
