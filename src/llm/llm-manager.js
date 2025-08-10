import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 環境変数からLLM設定を取得
function getLLMConfigFromEnv() {
  const provider = process.env.LLM_PROVIDER || 'ollama';
  const model = process.env.LLM_MODEL || 'llama2:7b';
  
  console.log(`LLM Provider: ${provider}, Model: ${model}`);
  
  return { provider, model };
}

// LLM設定の読み込み
function loadLLMConfig() {
  try {
    const configPath = path.join(__dirname, '../../config/llm-config.json');
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    
    // 環境変数から設定を上書き
    const envConfig = getLLMConfigFromEnv();
    config.defaultProvider = envConfig.provider;
    
    // 指定されたプロバイダーのモデルを環境変数で上書き
    if (config.providers[envConfig.provider]) {
      config.providers[envConfig.provider].config.model = envConfig.model;
    }
    
    return config;
  } catch (error) {
    console.error('LLM設定ファイルの読み込みに失敗:', error.message);
    return null;
  }
}

// LLMプロバイダーの基底クラス
class LLMProvider {
  constructor(config) {
    this.config = config;
    this.name = config.name;
    this.type = config.type;
  }

  async generateResponse(prompt, options = {}) {
    throw new Error('generateResponse method must be implemented');
  }

  async isAvailable() {
    throw new Error('isAvailable method must be implemented');
  }
}

// Ollama LLMプロバイダー
class OllamaProvider extends LLMProvider {
  async generateResponse(prompt, options = {}) {
    try {
      const { system, user, response } = prompt;
      const fullPrompt = `${system}\n\n${user}\n\n${response}`;
      
      const response = await fetch(`${this.config.baseUrl}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.config.model,
          prompt: fullPrompt,
          stream: false,
          options: {
            temperature: options.temperature || this.config.temperature,
            num_predict: options.maxTokens || this.config.maxTokens,
          }
        }),
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status}`);
      }

      const data = await response.json();
      return data.response;
    } catch (error) {
      console.error('Ollama LLM error:', error.message);
      throw error;
    }
  }

  async isAvailable() {
    try {
      const response = await fetch(`${this.config.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000)
      });
      return response.ok;
    } catch (error) {
      return false;
    }
  }
}

// OpenAI GPTプロバイダー
class OpenAIProvider extends LLMProvider {
  async generateResponse(prompt, options = {}) {
    try {
      const { system, user } = prompt;
      
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user }
          ],
          max_tokens: options.maxTokens || this.config.maxTokens,
          temperature: options.temperature || this.config.temperature,
        }),
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status}`);
      }

      const data = await response.json();
      return data.choices[0].message.content;
    } catch (error) {
      console.error('OpenAI LLM error:', error.message);
      throw error;
    }
  }

  async isAvailable() {
    return !!this.config.apiKey;
  }
}

// Anthropic Claudeプロバイダー
class AnthropicProvider extends LLMProvider {
  async generateResponse(prompt, options = {}) {
    try {
      const { system, user } = prompt;
      
      const response = await fetch(`${this.config.baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.config.model,
          max_tokens: options.maxTokens || this.config.maxTokens,
          temperature: options.temperature || this.config.temperature,
          messages: [
            { role: 'user', content: `${system}\n\n${user}` }
          ]
        }),
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`Anthropic API error: ${response.status}`);
      }

      const data = await response.json();
      return data.content[0].text;
    } catch (error) {
      console.error('Anthropic LLM error:', error.message);
      throw error;
    }
  }

  async isAvailable() {
    return !!this.config.apiKey;
  }
}

// Google Geminiプロバイダー
class GoogleProvider extends LLMProvider {
  async generateResponse(prompt, options = {}) {
    try {
      const { system, user } = prompt;
      
      const response = await fetch(`${this.config.baseUrl}/v1beta/models/${this.config.model}:generateContent?key=${this.config.apiKey}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `${system}\n\n${user}`
            }]
          }],
          generationConfig: {
            maxOutputTokens: options.maxTokens || this.config.maxTokens,
            temperature: options.temperature || this.config.temperature,
          }
        }),
        signal: AbortSignal.timeout(this.config.timeout)
      });

      if (!response.ok) {
        throw new Error(`Google Gemini API error: ${response.status}`);
      }

      const data = await response.json();
      return data.candidates[0].content.parts[0].text;
    } catch (error) {
      console.error('Google Gemini LLM error:', error.message);
      throw error;
    }
  }

  async isAvailable() {
    return !!this.config.apiKey;
  }
}

// LLMマネージャークラス
export class LLMManager {
  constructor() {
    this.config = loadLLMConfig();
    this.providers = new Map();
    this.currentProvider = null;
    this.initializeProviders();
  }

  initializeProviders() {
    if (!this.config) return;

    // 各プロバイダーを初期化
    Object.entries(this.config.providers).forEach(([key, providerConfig]) => {
      if (!providerConfig.enabled) return;

      let provider;
      switch (providerConfig.type) {
        case 'ollama':
          provider = new OllamaProvider(providerConfig);
          break;
        case 'openai':
          provider = new OpenAIProvider(providerConfig);
          break;
        case 'anthropic':
          provider = new AnthropicProvider(providerConfig);
          break;
        case 'google':
          provider = new GoogleProvider(providerConfig);
          break;
        default:
          console.warn(`Unknown provider type: ${providerConfig.type}`);
          return;
      }

      this.providers.set(key, provider);
    });

    // 環境変数で指定されたプロバイダーを設定
    this.setCurrentProvider(this.config.defaultProvider);
  }

  setCurrentProvider(providerKey) {
    if (this.providers.has(providerKey)) {
      this.currentProvider = this.providers.get(providerKey);
      console.log(`LLM provider set to: ${this.currentProvider.name} (${this.currentProvider.config.model})`);
      return true;
    } else {
      console.error(`LLM provider not found: ${providerKey}`);
      // 利用可能なプロバイダーから最初のものを使用
      const availableProviders = Array.from(this.providers.keys());
      if (availableProviders.length > 0) {
        this.currentProvider = this.providers.get(availableProviders[0]);
        console.log(`Fallback to: ${this.currentProvider.name} (${this.currentProvider.config.model})`);
        return true;
      }
      return false;
    }
  }

  getCurrentProvider() {
    return this.currentProvider;
  }

  getAvailableProviders() {
    return Array.from(this.providers.keys());
  }

  // 動的なプロバイダー切り替えは削除（環境変数でのみ設定）

  async generateResponse(promptType, language, text, options = {}) {
    if (!this.currentProvider) {
      throw new Error('No LLM provider available');
    }

    // プロンプトテンプレートを取得
    const promptTemplate = this.config.prompts[promptType]?.[language];
    if (!promptTemplate) {
      throw new Error(`Prompt template not found for type: ${promptType}, language: ${language}`);
    }

    // プロンプトを構築
    const prompt = {
      system: promptTemplate.system,
      user: promptTemplate.user.replace('{text}', text),
      response: promptTemplate.response
    };

    try {
      const response = await this.currentProvider.generateResponse(prompt, options);
      return response;
    } catch (error) {
      console.error('LLM response generation failed:', error.message);
      throw error;
    }
  }

  async checkProviderHealth(providerKey) {
    const provider = this.providers.get(providerKey);
    if (!provider) return false;

    try {
      return await provider.isAvailable();
    } catch (error) {
      return false;
    }
  }

  async getProviderStatus() {
    const status = {};
    
    for (const [key, provider] of this.providers) {
      status[key] = {
        name: provider.name,
        type: provider.type,
        available: await provider.isAvailable(),
        isCurrent: provider === this.currentProvider
      };
    }

    return status;
  }
}

// シングルトンインスタンス
export const llmManager = new LLMManager();
