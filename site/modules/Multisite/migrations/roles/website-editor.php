<?php

namespace ProcessWire;

/**
 * Role: website-editor
 *
 * Works in the CMS app on the websites in the user's websites field (see site/AGENTS.md).
 * Which pages are editable is decided by hooks (site/hooks/), not template access.
 */
return ['page-view', 'page-edit', 'page-delete', 'page-move', 'page-sort', 'page-rename'];
