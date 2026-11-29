export const config = {
  useWebLLM: true,
  webLLMModel: 'gemma-2b-it',
  ollamaModel: 'ollama',
  enableWebLLMFallback: true,
  fallbackEngine: 'ollama' as 'ollama' | 'webllm',
  webllmEnabled: true,
  webllmFallbackEnabled: true,
};
