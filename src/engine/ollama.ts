import { Ollama } from 'ollama';
import { config as cfg } from '../config';
import { chatWithWebLLM } from '../ui/webllm';
import { isShortQuestion } from '../utils/chat';

class OllamaEngine {
  private model: Ollama;

  constructor() {
    this.model = new Ollama();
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
      const reply = await this.model.chat({ model: cfg.ollamaModel, messages: [{ role: 'user', content: prompt }] });
      const response = reply.message?.content ?? '';
      return { response, engine: 'Ollama' };
    } catch (error) {
      console.error('Ollama chat failed:', error);
      return { response: 'Erro ao conectar com o Ollama local.', engine: 'Ollama' };
    }
  }
}

export const ollamaEngine = new OllamaEngine();

/** Motor de reserva: Ollama local, com o motor identificado para a UI. */
export async function chatWithOllama(prompt: string): Promise<{ response: string; engine: string }> {
  return ollamaEngine.chat(prompt);
}
