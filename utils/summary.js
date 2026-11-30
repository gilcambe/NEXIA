const { encode } = require('gpt-3-encoder');
const { Configuration, OpenAIApi } = require('openai');

class Summary {
  static async summarize(text) {
    const valor = String(text == null ? '' : text);
    if (!valor.trim()) return '';

    // Configuração do cliente OpenAI
    const configuration = new Configuration({
      apiKey: process.env.OPENAI_API_KEY,
    });
    const openai = new OpenAIApi(configuration);

    // Chamada ao modelo para gerar um resumo
    try {
      const response = await openai.createChatCompletion({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'Você é um assistente especializado em resumo de textos. Resuma de forma concisa mantendo os pontos críticos.' },
          { role: 'user', content: `Resuma o seguinte texto mantendo os pontos principais:\n\n${valor}` }
        ],
        max_tokens: 500,
        temperature: 0.3,
      });

      return response.data.choices[0].message.content.trim();
    } catch (error) {
      console.error('[Summary] Erro ao resumir:', error);
      return valor.substring(0, Math.floor(valor.length * 0.7)); // Fallback simples
    }
  }
}

module.exports = Summary;
