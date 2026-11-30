import { createMLCEngine, type MLCEngineInterface } from '@mlc-ai/web-llm';
import { config } from '../config';
import { ollamaEngine } from '../engine/ollama';
import { config as cfg } from '../config';

export type Motor = 'WebLLM' | 'Ollama';

/** Pergunta curta: até este limite de caracteres o WebLLM pode responder. */
export const LIMITE_PERGUNTA_CURTA = 280;

/** Diz se a pergunta é curta o bastante para o WebLLM. */
export function isShortQuestion(prompt: string): boolean {
  return prompt.trim().length > 0 && prompt.trim().length <= LIMITE_PERGUNTA_CURTA;
}

class WebLLMChat {
  private model: MLCEngineInterface | null = null;
  private carregando: Promise<MLCEngineInterface> | null = null;

  constructor(private readonly modelId: string = config.webLLMModel) {}

  async init(): Promise<MLCEngineInterface> {
    if (this.model) return this.model;
    if (!this.carregando) {
      this.carregando = createMLCEngine(this.modelId, {
        initProgressCallback: () => {},
      }).then((engine) => {
        this.model = engine;
        return engine;
      });
    }
    return this.carregando;
  }

  async chat(prompt: string): Promise<string> {
    const engine = await this.init();
    const reply = await engine.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
    });
    return reply.choices[0]?.message?.content ?? '';
  }
}

export const webLLMChat = new WebLLMChat();

/** Resposta curta vinda do WebLLM, com o motor identificado. */
export async function chatWithWebLLM(prompt: string): Promise<{ response: string; engine: Motor }> {
  const response = await webLLMChat.chat(prompt);
  return { response, engine: 'WebLLM' };
}

/**
 * Pergunta curta: tenta o WebLLM e, se falhar (ou estiver desligado),
 * cai para o Ollama local, respeitando a flag única config.webllmFallbackEnabled.
 */
export async function chatWithFallback(prompt: string): Promise<{ response: string; engine: Motor }> {

  if (!isShortQuestion(prompt)) {
    if (cfg.webllmFallbackEnabled) {
      const r = await ollamaEngine.chat(prompt);
      return { response: r.response, engine: 'Ollama' };
    }
    throw new Error('Pergunta longa: o WebLLM não responde e o motor de reserva está desligado.');
  }

  const webllmLigado = cfg.useWebLLM && cfg.webllmEnabled && cfg.webllmShortQuestions;

  if (webllmLigado) {
    try {
      return await chatWithWebLLM(prompt);
    } catch (error) {
      console.error('WebLLM falhou; tentando o motor de reserva:', error);
      if (!cfg.webllmFallbackEnabled) {
        throw new Error('WebLLM falhou e o motor de reserva está desligado.');
      }
    }
  }

  if (cfg.webllmFallbackEnabled) {
    const r = await ollamaEngine.chat(prompt);
    return { response: r.response, engine: 'Ollama' };
  }

  throw new Error('Nenhum motor de chat disponível.');
}
