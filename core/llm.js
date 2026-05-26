/**
 * CodeWhale Desktop — LLM API 集成层
 * 支持 DeepSeek、ZHIPU 等 OpenAI 兼容 API
 * 运行在主进程（Node.js）中
 */

const OpenAI = require('openai');

class LLMService {
  constructor(config) {
    this.config = config || {};
    this.client = null;
    if (this.config.apiKey) {
      this.initClient();
    }
  }

  initClient() {
    this.client = new OpenAI({
      apiKey: this.config.apiKey,
      baseURL: this.config.baseUrl || 'https://api.deepseek.com',
      maxRetries: 2,
    });
  }

  updateConfig(config) {
    this.config = { ...this.config, ...config };
    if (this.config.apiKey) {
      this.initClient();
    }
  }

  isReady() {
    return !!this.client && !!this.config.apiKey;
  }

  /**
   * 非流式对话
   */
  async sendMessage(messages, options = {}) {
    if (!this.isReady()) {
      throw new Error('LLM 未配置 — 请在「设置」中填写 API Key 和模型信息');
    }

    const model = options.model || this.config.model || 'deepseek-chat';
    const maxTokens = options.maxTokens || this.config.maxTokens || 4096;
    const temperature = options.temperature ?? this.config.temperature ?? 0.7;

    const response = await this.client.chat.completions.create({
      model,
      messages,
      max_tokens: maxTokens,
      temperature,
      stream: false,
    });

    return {
      content: response.choices[0]?.message?.content || '',
      usage: response.usage
        ? {
            promptTokens: response.usage.prompt_tokens,
            completionTokens: response.usage.completion_tokens,
            totalTokens: response.usage.total_tokens,
          }
        : null,
      model: response.model || model,
    };
  }

  /**
   * 流式对话 — 通过 onChunk 回调返回增量内容
   */
  async sendMessageStream(messages, options = {}) {
    if (!this.isReady()) {
      throw new Error('LLM 未配置 — 请在「设置」中填写 API Key 和模型信息');
    }

    const model = options.model || this.config.model || 'deepseek-chat';
    const maxTokens = options.maxTokens || this.config.maxTokens || 4096;
    const temperature = options.temperature ?? this.config.temperature ?? 0.7;
    const onChunk = options.onChunk || (() => {});

    const stream = await this.client.chat.completions.create({
      model,
      messages,
      max_tokens: maxTokens,
      temperature,
      stream: true,
    });

    let fullContent = '';
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content || '';
      if (delta) {
        fullContent += delta;
        onChunk(delta, fullContent);
      }
    }

    return {
      content: fullContent,
      model,
    };
  }
}

module.exports = { LLMService };
