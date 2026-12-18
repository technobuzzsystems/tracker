const employeeTools = require('./tools/employeeTools');
const adminTools = require('./tools/adminTools');
const departmentTools = require('./tools/departmentTools');
const userTools = require('./tools/userTools');
const leaveTools = require('./tools/leaveTools');
const payrollTools = require('./tools/payrollTools');
const attendanceTools = require('./tools/attendanceTools');
const loanTools = require('./tools/loanTools');
const expenseTools = require('./tools/expenseTools');
const performanceTools = require('./tools/performanceTools');
const orgTools = require('./tools/orgTools');
const documentTools = require('./tools/documentTools');
const schemaTools = require('./tools/schemaTools');

/**
 * MCP Tool Registry & Security Enforcement Pipeline
 *
 * Rules:
 * 1. Parameters matching DISALLOWED_LLM_PARAMS supplied by LLM/User are rejected immediately.
 * 2. RBAC check: securityContext.role must be present in tool.allowedRoles.
 * 3. Self-service check: tool.isSelfService === true requires securityContext.employeeId.
 * 4. Audit Metadata: Every execution returns structured timing and status metadata.
 */

const DISALLOWED_LLM_PARAMS = [
  'companyId', 'company_id',
  'branchId', 'branch_id',
  'employeeId', 'employee_id',
  'userId', 'user_id',
  'role', 'permissions'
];

// Combine all tool modules into a single registry map
const ALL_TOOLS = [
  ...employeeTools,
  ...adminTools,
  ...departmentTools,
  ...userTools,
  ...leaveTools,
  ...payrollTools,
  ...attendanceTools,
  ...loanTools,
  ...expenseTools,
  ...performanceTools,
  ...orgTools,
  ...documentTools,
  ...schemaTools
];

const MCP_TOOL_REGISTRY = {};

for (const tool of ALL_TOOLS) {
  MCP_TOOL_REGISTRY[tool.name] = tool;
}

/**
 * Validates raw parameters against tool input schema and rejects forbidden authorization fields.
 */
function validateToolInput(tool, rawParams) {
  if (!rawParams || typeof rawParams !== 'object') {
    return { valid: true, cleanParams: {} };
  }

  const cleanParams = {};
  for (const [key, val] of Object.entries(rawParams)) {
    // 1. Reject forbidden security/tenant parameters
    if (DISALLOWED_LLM_PARAMS.includes(key)) {
      return { valid: false, error: `Disallowed security parameter supplied: ${key}` };
    }

    // 2. Validate parameter against schema properties
    const schemaProps = tool.inputSchema?.properties || {};
    if (!schemaProps[key]) {
      return { valid: false, error: `Unknown parameter for tool ${tool.name}: ${key}` };
    }

    const propSpec = schemaProps[key];
    if (propSpec.type === 'integer') {
      const num = Number(val);
      if (!Number.isInteger(num)) return { valid: false, error: `Parameter ${key} must be an integer` };
      if (propSpec.minimum !== undefined && num < propSpec.minimum) return { valid: false, error: `Parameter ${key} below minimum ${propSpec.minimum}` };
      if (propSpec.maximum !== undefined && num > propSpec.maximum) return { valid: false, error: `Parameter ${key} exceeds maximum ${propSpec.maximum}` };
      cleanParams[key] = num;
    } else if (propSpec.type === 'string') {
      const str = String(val).trim();
      if (propSpec.maxLength !== undefined && str.length > propSpec.maxLength) return { valid: false, error: `Parameter ${key} exceeds maxLength ${propSpec.maxLength}` };
      if (propSpec.pattern) {
        const regex = new RegExp(propSpec.pattern);
        if (!regex.test(str)) return { valid: false, error: `Parameter ${key} does not match required format pattern` };
      }
      if (propSpec.enum && !propSpec.enum.includes(str)) {
        return { valid: false, error: `Parameter ${key} must be one of: ${propSpec.enum.join(', ')}` };
      }
      cleanParams[key] = str;
    } else {
      cleanParams[key] = val;
    }
  }

  return { valid: true, cleanParams };
}

/**
 * Executes a tool through the MCP Registry with complete SecurityContext checks.
 */
async function executeTool(toolName, rawParams, securityContext) {
  const startTime = Date.now();
  const tool = MCP_TOOL_REGISTRY[toolName];

  const buildResult = (ok, data, errorCode, denialReason) => {
    const executionTimeMs = Date.now() - startTime;
    return {
      ok,
      data: data || null,
      error: errorCode || null,
      metadata: {
        toolName,
        executionStatus: ok ? 'SUCCESS' : (errorCode === 'FORBIDDEN' ? 'DENIED' : 'FAILED'),
        denialReason: denialReason || null,
        executionTimeMs
      }
    };
  };

  if (!tool) {
    return buildResult(false, null, 'NOT_FOUND', `Tool ${toolName} does not exist in registry`);
  }

  // 1. Role Authorization Check
  const role = securityContext?.role;
  const isSuperAdmin = role === 'SUPER_ADMIN' || role === 'SUPERADMIN';
  const isAuthorized = isSuperAdmin || tool.allowedRoles.includes(role) || (role === 'ADMIN' && tool.allowedRoles.includes('COMPANY_ADMIN'));
  if (!isAuthorized) {
    return buildResult(false, null, 'FORBIDDEN', `Role ${role} is not authorized to execute tool ${toolName}`);
  }

  // 2. Null Employee Protection Check for Self-Service Tools
  if (tool.isSelfService && !securityContext?.employeeId) {
    return buildResult(false, null, 'EMPLOYEE_CONTEXT_REQUIRED', 'No employee record linked to this authenticated user account');
  }

  // 3. Input Validation Check
  const validation = validateToolInput(tool, rawParams);
  if (!validation.valid) {
    return buildResult(false, null, 'INVALID_INPUT', validation.error);
  }

  // 4. Tool Execution
  try {
    const res = await tool.execute(validation.cleanParams, securityContext);
    if (!res.ok) {
      return buildResult(false, null, res.error || 'FAILED', res.reason || 'Tool execution returned error status');
    }
    return buildResult(true, res.data, null, null);
  } catch (err) {
    return buildResult(false, null, 'FAILED', err.message || 'Unhandled error during tool execution');
  }
}

/**
 * Returns JSON-schema compliant definitions of available tools for a given role.
 */
function getToolSchemas(userRole) {
  const isSuperAdmin = userRole === 'SUPER_ADMIN' || userRole === 'SUPERADMIN';
  const schemas = [];

  for (const tool of Object.values(MCP_TOOL_REGISTRY)) {
    if (isSuperAdmin || !userRole || tool.allowedRoles.includes(userRole)) {
      schemas.push({
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema
      });
    }
  }

  return schemas;
}

module.exports = {
  MCP_TOOL_REGISTRY,
  executeTool,
  getToolSchemas,
  validateToolInput
};
