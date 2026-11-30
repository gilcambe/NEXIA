/** Pergunta curta: até este limite de caracteres o WebLLM pode responder. */
export const LIMITE_PERGUNTA_CURTA = 280;

/** Diz se a pergunta é curta o bastante para o WebLLM. */
export function isShortQuestion(prompt: string): boolean {
  return prompt.trim().length > 0 && prompt.trim().length <= LIMITE_PERGUNTA_CURTA;
}
