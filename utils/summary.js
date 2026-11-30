const tokenCounter = require('./tokenCounter');
const { callModel } = require('../../nexia-ai/model-router/vagas'); // Exemplo de uso de estrutura interna

class Summary {
  static async summarize(text) {
    const valor = String(text == null ? '' : text);
    if (!valor.trim()) return '';

    try {
      // Uso da estrutura interna da NEXIA para processar IA (evitando dependências externas)
      const prompt = `Resuma o seguinte texto mantendo os pontos principais:\n\n${valor}`;
      const response = await callModel({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'Você é um assistente especializado em resumo de textos. Resuma de forma concisa mantendo os pontos principais.' },
          { role: 'user', content: prompt }
        ],
        max_tokens: 500
      });

      return response.trim();
    } catch (error) {
      console.error('[Summary] Erro ao resumir:', error);
      // Fallback seguro: truncar por tokens usando tokenCounter em vez de substring de string
      const tokens = tokenCounter.encode(valor);
      const truncated = tokens.slice(0, Math.floor(tokens.length * 0.7));
      return tokenCounter.decode(truncated);
    }
  }
}

module.exports = Summary;
