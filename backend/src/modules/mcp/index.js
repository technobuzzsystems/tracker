const mcpClient = require('./client/mcpClient');
const { executeTool, getToolSchemas, MCP_TOOL_REGISTRY } = require('./registry');

module.exports = {
  mcpClient,
  executeTool,
  getToolSchemas,
  MCP_TOOL_REGISTRY
};
