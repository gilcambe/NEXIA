import { Ollama } from 'ollama';
import { config } from '../config';

class OllamaEngine {
  private model: Ollama;

  constructor() {
    this.model = new Ollama({
      model: 'ollama',
      threads: 4,
      useSIMD: true,
    });
  }

  async init() {
    await this.model.init();
  }

  async chat(prompt: string): Promise<{ response: string; engine: string }> {
    try {
      await this.init();
      const response = await this.model.chat(prompt);
      return { response, engine: 'Ollama' };
    } catch (error) {
      console.error('Ollama chat failed:', error);
      return { response: 'Erro ao conectar com o Ollama local.', engine: 'Ollama' };
    }
  }
}

export const ollamaEngine = new OllamaEngine();
