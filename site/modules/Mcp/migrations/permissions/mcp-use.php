<?php

namespace ProcessWire;

/**
 * Permission mcp-use
 *
 * Needed to connect to the MCP server at /api/mcp/ (role ai-agent). Which websites
 * and tools a user then reaches still depends on their Websites field, their website role and
 * each tool's own permission.
 */
return [
	'title' => 'Use the MCP server (/api/mcp/)',
	'renamedFrom' => 'mcp_use',
];
