/**
 * Abstract Base Class for LLM Providers.
 * Defines the contract that all concrete AI model providers (Gemini, OpenAI, etc.) must implement.
 */
class LLMProvider {
  /**
   * Generates a response from the LLM provider.
   *
   * @param {Object} params Request parameters
   * @param {string} [params.systemInstruction] System prompt instructions
   * @param {Array<Object>} params.messages Standardized conversation history [{ role: 'user'|'model'|'system'|'tool', content: string }]
   * @param {Array<Object>} [params.tools] Array of tool definitions/schemas available to the model
   * @param {Object} [params.options] Optional parameters (temperature, maxTokens, signal, timeoutMs)
   * @returns {Promise<Object>} Formatted response object containing { content: string, toolCalls: Array, rawResponse: Object }
   */
  async generateResponse({ systemInstruction, messages, tools, options = {} }) {
    throw new Error('generateResponse method must be implemented by concrete subclass of LLMProvider');
  }
}

module.exports = LLMProvider;
