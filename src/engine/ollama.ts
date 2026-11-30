import { Ollama } from 'ollama';
import { config as cfg } from '../config';
import { chatWithWebLLM, isShortQuestion } from '../ui/webllm';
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
    // Perguntas curtas: tenta o WebLLM antes do Ollama, respeitando a flag de fallback.
    if (cfg.webllmFallbackEnabled && cfg.useWebLLM && cfg.webllmEnabled && cfg.webllmShortQuestions && isShortQuestion(prompt)) {
      try {
        const r = await chatWithWebLLM(prompt);
        return { response: r.response, engine: r.engine };
      } catch (error) {
        console.error('WebLLM falhou; caindo para o Ollama local:', error);
      }
    }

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
