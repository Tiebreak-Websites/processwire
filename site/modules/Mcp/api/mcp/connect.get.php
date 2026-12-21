<?php

namespace ProcessWire;

/**
 * How I connect an AI app
 *
 * The MCP server's address and title, whether OAuth is on (sign-in window) or an API key is
 * needed, whether this account may connect (role ai-agent), whether it has an API key, and the
 * websites it reaches. For the CMS app's Account →
 * AI apps tab; the user editor's "AI & MCP" tab shows the same.
 */
$apiRouter->requireLogin();
/** @var Mcp $apiModule */
return $apiModule->connectInfo($user);
