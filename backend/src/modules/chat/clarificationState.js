/**
 * Clarification State Manager
 * Preserves unresolved entity context and original user intent across multi-turn clarification conversations.
 */

class ClarificationStateManager {
  /**
   * Evaluates recent message history to detect if the conversation is in an active pending clarification state.
   *
   * @param {Array} historyRows Recent chat_messages rows for the conversation
   * @param {Object} securityContext Caller's immutable security context
   * @returns {Object|null} Pending clarification state or null
   */
  detectPendingClarification(historyRows, securityContext) {
    if (!historyRows || historyRows.length === 0) return null;

    // Check the last model message for clarification metadata
    const lastModelMsg = [...historyRows].reverse().find(r => r.role === 'model');
    if (!lastModelMsg || !lastModelMsg.tools_executed) return null;

    try {
      const toolsMetadata = typeof lastModelMsg.tools_executed === 'string'
        ? JSON.parse(lastModelMsg.tools_executed)
        : lastModelMsg.tools_executed;

      if (Array.isArray(toolsMetadata)) {
        const stateObj = toolsMetadata.find(item => item && item.clarificationState);
        if (stateObj && stateObj.clarificationState) {
          const state = stateObj.clarificationState;
          // Verify user isolation: state.userId must match current securityContext.userId
          if (state.userId && securityContext?.userId && state.userId !== securityContext.userId) {
            return null; // Cross-user state access blocked
          }
          return state;
        }
      }
    } catch (e) {
      // Ignore JSON parse errors
    }

    return null;
  }

  /**
   * Resolves a user selection (e.g. "1", "2", "EMP_A005") against stored candidates
   *
   * @param {string} inputMessage Raw user response
   * @param {Array} candidates Array of candidate objects
   * @returns {Object|null} Selected candidate or null
   */
  resolveCandidateChoice(inputMessage, candidates) {
    if (!inputMessage || !Array.isArray(candidates) || candidates.length === 0) return null;
    const text = String(inputMessage).trim().toLowerCase();

    // Direct index / number match: "1", "2", "3", "option 1", "candidate 1", "#1", "1st", "2nd", "3rd"
    const numMatch = text.match(/^(?:option|candidate|choice|number|#)?\s*([1-9]\d*)\s*(?:st|nd|rd|th)?$/i);
    if (numMatch) {
      const idx = parseInt(numMatch[1], 10) - 1;
      if (idx >= 0 && idx < candidates.length) {
        return candidates[idx];
      }
    }

    // Match candidate code or full name directly
    for (const c of candidates) {
      const code = (c.employeeCode || c.employee_code || '').toLowerCase();
      if (code && text.includes(code)) {
        return c;
      }
      const fullName = (c.name || `${c.first_name || ''} ${c.last_name || ''}`).trim().toLowerCase();
      if (fullName && (text === fullName || text.includes(fullName))) {
        return c;
      }
    }

    return null;
  }

  /**
   * Reconstructs the original prompt with the resolved entity choice
   *
   * @param {Object} pendingState The pending clarification state
   * @param {Object} resolvedEmployee The resolved employee entity
   * @returns {string} Restored original intent prompt
   */
  restoreOriginalPrompt(pendingState, resolvedEmployee) {
    const originalQuery = pendingState.originalQuery || '';
    const targetName = pendingState.targetName || '';
    const empCode = resolvedEmployee.employeeCode || resolvedEmployee.employee_code || resolvedEmployee.code;
    const empName = resolvedEmployee.name || `${resolvedEmployee.first_name || ''} ${resolvedEmployee.last_name || ''}`.trim();
    const deptName = resolvedEmployee.department || resolvedEmployee.department_name || 'N/A';
    const empLabel = `${empName} (Code: ${empCode}, Dept: ${deptName})`;

    if (originalQuery && targetName) {
      const restored = originalQuery.replace(new RegExp(targetName, 'gi'), empLabel);
      return `${restored} [Resolved Entity: code=${empCode}]`;
    }

    return `Execute ${pendingState.originalIntent || 'original request'} for ${empLabel}`;
  }
}

module.exports = new ClarificationStateManager();
