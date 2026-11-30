export const config = {
  useWebLLM: true,
  webLLMModel: 'gemma-2b-it',
  ollamaModel: 'ollama',
  /** Flag única de fallback: WebLLM -> Ollama (usada em src/engine/ollama.ts e src/ui/webllm.ts). */
  webllmEnabled: true,
  webllmFallbackEnabled: true,
  /** Se true, o WebLLM responde perguntas curtas; se false, a mesma pergunta vai direto para o Ollama local. */
  webllmShortQuestions: true,
};
