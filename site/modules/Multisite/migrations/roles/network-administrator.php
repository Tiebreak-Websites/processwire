<?php

namespace ProcessWire;

/**
 * Role: network-administrator
 *
 * Manages the whole network in the CMS app: a superuser's rights (UserPage::isSuperuser()),
 * without the ProcessWire admin. It needs no other role and no websites in the user's websites
 * field. The rights come from the page class, not from permissions listed here.
 */
return ['page-view'];
