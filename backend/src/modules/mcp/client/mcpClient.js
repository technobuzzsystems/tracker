const { createMcpServer } = require('../server/mcpServer');
const { getToolSchemas } = require('../registry');

/**
 * In-Process MCP Client Manager
 * Manages connected MCP Client & InMemoryTransport bridge to MCP Server.
 */
class McpClientManager {
  constructor() {
    this.client = null;
    this.server = null;
    this.initialized = false;
    this.initPromise = null;
  }

  /**
   * Initializes MCP Client-Server pair linked via InMemoryTransport
   */
  async initialize() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
      const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');

      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

      this.server = await createMcpServer();
      this.client = new Client(
        { name: 'payroll-mcp-client', version: '1.0.0' },
        { capabilities: {} }
      );

      await this.server.connect(serverTransport);
      await this.client.connect(clientTransport);

      this.initialized = true;
    })();

    return this.initPromise;
  }

  /**
   * Retrieves tools available for the given security context role
   */
  async getAvailableTools(role) {
    await this.initialize();
    const result = await this.client.listTools();
    const roleSchemas = getToolSchemas(role);
    const allowedNames = new Set(roleSchemas.map(s => s.name));

    // Return only tools authorized for the user's role
    return (result.tools || [])
      .filter(t => allowedNames.has(t.name))
      .map(t => ({
        name: t.name,
        description: t.description,
        parameters: t.inputSchema
      }));
  }

  /**
   * Executes a tool via the MCP protocol
   *
   * @param {string} toolName Name of the tool to execute
   * @param {Object} rawParams Parameters supplied by LLM or caller
   * @param {Object} securityContext Immutable backend security context
   * @returns {Promise<Object>} Execution result with ok, data, error, and metadata
   */
  async callTool(toolName, rawParams, securityContext) {
    await this.initialize();

    // Attach securityContext safely in memory before sending via transport
    const argsWithSecurity = {
      ...(rawParams || {}),
      _securityContext: securityContext
    };

    const response = await this.client.callTool({
      name: toolName,
      arguments: argsWithSecurity
    });

    if (!response.content || response.content.length === 0) {
      return {
        ok: false,
        data: null,
        error: 'EMPTY_RESPONSE',
        metadata: {
          toolName,
          executionStatus: 'FAILED',
          denialReason: 'MCP server returned empty content payload',
          executionTimeMs: 0
        }
      };
    }

    try {
      const textContent = response.content[0].text;
      const parsed = JSON.parse(textContent);
      return parsed;
    } catch (err) {
      return {
        ok: false,
        data: null,
        error: 'PARSE_ERROR',
        metadata: {
          toolName,
          executionStatus: 'FAILED',
          denialReason: `Failed to parse MCP response JSON: ${err.message}`,
          executionTimeMs: 0
        }
      };
    }
  }
}

module.exports = new McpClientManager();
