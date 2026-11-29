import { WebLLM } from 'webllm';
import { config } from '../config';
import { ollamaEngine } from '../engine/ollama';

class WebLLMChat {
  private model: WebLLM;

  constructor() {
    this.model = new WebLLM({
      model: 'gemma-2b-it',
      threads: 4,
      useSIMD: true,
    });
  }

  async init() {
    if (!this.model.initialized) {
      await this.model.init();
    }
  }

  async chat(prompt: string): Promise<string> {
    return await this.model.chat(prompt);
  }
}

export const webLLMChat = new WebLLMChat();

export async function chatWithWebLLM(prompt: string): Promise<{ response: string; engine: string }> {
  await webLLMChat.init();
  const response = await webLLMChat.chat(prompt);
  return { response, engine: 'WebLLM' };
}

export async function chatWithFallback(prompt: string): Promise<{ response: string; engine: string }> {
  if (config.useWebLLM && config.enableWebLLMFallback) {
    try {
      await webLLMChat.init();
      const response = await webLLMChat.chat(prompt);
      return { response, engine: 'WebLLM' };
    } catch (error) {
      console.error('WebLLM failed, falling back to Ollama:', error);
    }
  }
  
  if (config.fallbackToOllama) {
    return await ollamaEngine.chat(prompt);
  }
  
  throw new Error('WebLLM failed and fallback is disabled');
}
