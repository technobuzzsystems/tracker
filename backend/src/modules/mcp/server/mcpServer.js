const { executeTool, getToolSchemas } = require('../registry');

/**
 * Creates and configures the in-process MCP Server instance.
 */
async function createMcpServer() {
  const { Server } = await import('@modelcontextprotocol/sdk/server/index.js');
  const types = await import('@modelcontextprotocol/sdk/types.js');

  const server = new Server(
    { name: 'payroll-mcp-server', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  // 1. List Tools Request Handler
  server.setRequestHandler(types.ListToolsRequestSchema, async (request) => {
    const userRole = request.params?.role || null;
    const schemas = getToolSchemas(userRole);

    return {
      tools: schemas.map(s => ({
        name: s.name,
        description: s.description,
        inputSchema: s.parameters
      }))
    };
  });

  // 2. Call Tool Request Handler
  server.setRequestHandler(types.CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;
    const rawArgs = { ...(request.params.arguments || {}) };

    // Extract securityContext attached by mcpClient (never LLM)
    const securityContext = rawArgs._securityContext || null;
    delete rawArgs._securityContext;

    // Execute tool through SecurityContext & MCP Registry pipeline
    const result = await executeTool(toolName, rawArgs, securityContext);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result)
        }
      ],
      isError: !result.ok
    };
  });

  return server;
}

module.exports = {
  createMcpServer
};
