let GoogleGenAI;
try {
  GoogleGenAI = require('@google/genai').GoogleGenAI;
} catch (e) {
  GoogleGenAI = null;
}

const LLMProvider = require('./llmProvider.interface');

/**
 * Concrete Gemini implementation of LLMProvider using official @google/genai SDK.
 */
class GeminiLLMProvider extends LLMProvider {
  constructor(options = {}) {
    super();
    this.apiKey = options.apiKey || process.env.GEMINI_API_KEY || null;
    this.modelName = options.model || process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

    // Check if key is placeholder or missing
    this.isPlaceholderKey = !this.apiKey || this.apiKey === 'your_gemini_api_key_here';

    if (!this.isPlaceholderKey && GoogleGenAI) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    } else {
      this.client = null;
    }
  }

  /**
   * Helper to format generic messages into Gemini-compatible contents array
   */
  _formatContents(messages) {
    if (!Array.isArray(messages)) return [];
    return messages.map(msg => {
      if (msg.rawContent) {
        return msg.rawContent;
      }
      let role = msg.role;
      if (role === 'user') role = 'user';
      else if (role === 'model' || role === 'assistant') role = 'model';
      else role = 'user';

      if (msg.functionCall) {
        return {
          role: 'model',
          parts: [{ functionCall: msg.functionCall }]
        };
      }

      if (msg.functionResponse) {
        return {
          role: 'user',
          parts: [{ functionResponse: msg.functionResponse }]
        };
      }

      return {
        role: role,
        parts: [{ text: String(msg.content || '') }]
      };
    });
  }

  /**
   * Generates response using @google/genai SDK
   */
  async generateResponse({ systemInstruction, messages, tools, options = {} }) {
    if (this.isPlaceholderKey || !this.client) {
      const err = new Error('Gemini API key is not configured or is a placeholder.');
      err.isConfigError = true;
      throw err;
    }

    const contents = this._formatContents(messages);

    const config = {};
    if (systemInstruction) {
      config.systemInstruction = systemInstruction;
    }
    if (options.temperature !== undefined) {
      config.temperature = options.temperature;
    }
    if (options.maxOutputTokens !== undefined) {
      config.maxOutputTokens = options.maxOutputTokens;
    }
    if (tools && Array.isArray(tools) && tools.length > 0) {
      if (tools[0] && tools[0].name && !tools[0].functionDeclarations) {
        config.tools = [{ functionDeclarations: tools }];
      } else {
        config.tools = tools;
      }
    }

    const modelsToTry = [this.modelName, 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.5-flash-lite'].filter((m, i, self) => self.indexOf(m) === i);
    let lastError = null;

    for (const currentModel of modelsToTry) {
      let attempts = 0;
      const maxAttempts = 2;

      while (attempts < maxAttempts) {
        attempts++;
        try {
          const response = await this.client.models.generateContent({
            model: currentModel,
            contents: contents,
            config: config
          });

          const text = response.text || '';
          const functionCalls = response.functionCalls || [];

          return {
            content: text,
            toolCalls: functionCalls,
            candidateContent: response.candidates && response.candidates[0] ? response.candidates[0].content : null,
            rawResponse: response
          };
        } catch (error) {
          lastError = error;
          const statusCode = error.status || error.statusCode || null;
          const isTransient = statusCode === 429 || statusCode === 503 || statusCode === 500;
          if (isTransient && attempts < maxAttempts) {
            let delayMs = attempts * 1000;
            if (error.message && error.message.includes('Please retry in ')) {
              const match = error.message.match(/Please retry in ([\d.]+)s/);
              if (match && match[1]) {
                delayMs = Math.ceil(parseFloat(match[1]) * 1000) + 500;
              }
            }
            delayMs = Math.min(delayMs, 2000);
            await new Promise(resolve => setTimeout(resolve, delayMs));
            continue;
          }
          break;
        }
      }
    }

    const message = lastError?.message || 'Gemini API call failed';
    const statusCode = lastError?.status || lastError?.statusCode || null;

    const isAuthError = statusCode === 401 || statusCode === 403 || message.includes('API_KEY_INVALID') || message.includes('API key');
    const isRateLimitOrServerError = statusCode === 429 || statusCode === 503 || statusCode === 500;

    const sanitizedError = new Error(`Gemini Provider Error: ${isAuthError ? 'Authentication/Authorization Failed' : message}`);
    sanitizedError.statusCode = statusCode;
    sanitizedError.isAuthError = isAuthError;
    sanitizedError.isRetryable = isRateLimitOrServerError;

    throw sanitizedError;
  }
}

module.exports = GeminiLLMProvider;
