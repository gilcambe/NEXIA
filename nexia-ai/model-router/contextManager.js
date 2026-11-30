const tokenCounter = require('../../utils/tokenCounter');
const summary = require('../../utils/summary');

const DEFAULT_MAX_TOKENS = Number(process.env.NEXIA_CONTEXT_MAX_TOKENS) || 6000;

function registrar(corte, resumido, antes, depois) {
  console.log(
    '[contextManager] prompt antes=' + antes + ' tokens, depois=' + depois +
      ' tokens, limite=' + corte.limite + ', resumido=' + resumido
  );
}

class ContextManager {
  constructor(maxTokens) {
    this.maxTokens = Number(maxTokens) > 0 ? Number(maxTokens) : DEFAULT_MAX_TOKENS;
  }

  async manageContext(context) {
    const origem = context;
    let texto = typeof origem === 'string' ? origem : JSON.stringify(origem == null ? '' : origem);
    let atual = await tokenCounter.countTokens(texto);
    const antes = atual;
    let resumido = false;
    let tentativas = 0;

    while (atual > this.maxTokens && tentativas < 5) {
      const resumo = await summary.summarize(texto);
      tentativas += 1;
      if (!resumo) break;
      resumido = true;
      texto = resumo;
      atual = await tokenCounter.countTokens(texto);
    }

    if (atual > this.maxTokens) {
      texto = await this.cortar(texto, this.maxTokens);
      atual = await tokenCounter.countTokens(texto);
    }

    registrar({ limite: this.maxTokens }, resumido, antes, atual);

    if (typeof origem === 'string') return texto;
    return texto;
  }

  async cortar(texto, limite) {
    const { encode, decode } = require('../../utils/tokenCounter');
    const tokens = encode(String(texto == null ? '' : texto));
    if (tokens.length <= limite) return String(texto == null ? '' : texto);
    const inicio = tokens.slice(0, Math.max(1, limite - 1));
    return decode(inicio);
  }
}

module.exports = ContextManager;