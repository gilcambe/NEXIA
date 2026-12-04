const crypto = require('crypto');

/**
 * KERNEX AI Auditor: Identificação de prompts repetidos e excesso de contexto.
 */
/**
 * Analisa arquivos em busca de prompts (literais de string com contexto).
 * @param {Array<{caminho: string, texto: string}>} arquivos 
 * @param {Object} opcoes 
 * @returns {Object} { prompts, repetidos, parecidos, grandes }
 * 
 * NOTA: `tokensEstimados` é uma aproximação: Math.ceil(tamanho / 4).
 */
function acharPrompts(arquivos, opcoes = {}) {
  if (!Array.isArray(arquivos)) throw new Error('Entrada "arquivos" inválida.');
  
  const minChars = opcoes.minChars || 200;
  const limiteTokens = opcoes.limiteTokens || 3000;

  const todosPrompts = [];

  for (const { caminho, texto } of arquivos) {
    if (typeof texto !== 'string') continue;
    
    const linhas = texto.split('\n');
    const contexto = /\b(system|prompt|instructions|role:|content:)/i;
    // Literais de texto: aspas simples, duplas ou crase (crase pode ter várias linhas).
    const literalRegex = /(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g;
    let match;

    while ((match = literalRegex.exec(texto)) !== null) {
      const conteudo = match[2];
      if (conteudo.length < minChars) continue;

      // A linha do literal e as 3 linhas anteriores precisam de uma palavra de contexto.
      const inicioLiteral = match.index + match[0].indexOf(conteudo);
      const linhaLiteral = texto.substring(0, inicioLiteral).split('\n').length;
      let temContexto = false;
      for (let l = Math.max(1, linhaLiteral - 3); l <= linhaLiteral; l++) {
        if (contexto.test(linhas[l - 1] || '')) { temContexto = true; break; }
      }
      if (!temContexto) continue;

      const hash = gerarHash(conteudo);
      todosPrompts.push({
        arquivo: caminho,
        linha: linhaLiteral,
        tamanho: conteudo.length,
        tokensEstimados: Math.ceil(conteudo.length / 4),
        hash,
        _conteudo: conteudo // Interno, não exposto
      });
    }
  }

  return {
    prompts: todosPrompts.map(({ _conteudo, ...p }) => p),
    repetidos: agruparRepetidos(todosPrompts),
    parecidos: calcularParecidos(todosPrompts),
    grandes: todosPrompts
      .filter(p => p.tokensEstimados > limiteTokens)
      .map(({ _conteudo, ...p }) => p)
  };
}

function gerarHash(texto) {
  // Normalização: minúsculas, remove placeholders ${...}, espaços repetidos
  const normalizado = texto
    .toLowerCase()
    .replace(/\$\{.*?\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return crypto.createHash('sha1').update(normalizado).digest('hex');
}

function agruparRepetidos(prompts) {
  const map = {};
  prompts.forEach(p => {
    if (!map[p.hash]) map[p.hash] = { hash: p.hash, ocorrencias: [], tokensEstimados: p.tokensEstimados };
    map[p.hash].ocorrencias.push({ arquivo: p.arquivo, linha: p.linha });
  });
  return Object.values(map).filter(g => g.ocorrencias.length > 1);
}

function calcularParecidos(prompts) {
  const shingles = prompts.map(p => {
    const tokens = p._conteudo.toLowerCase().split(/\s+/);
    const set = new Set();
    for (let i = 0; i < tokens.length - 4; i++) {
      set.add(tokens.slice(i, i + 5).join(' '));
    }
    return { hash: p.hash, set };
  });

  const parecidos = [];
  for (let i = 0; i < shingles.length; i++) {
    for (let j = i + 1; j < shingles.length; j++) {
      if (shingles[i].hash === shingles[j].hash) continue;
      
      const a = shingles[i].set;
      const b = shingles[j].set;
      const intersection = new Set([...a].filter(x => b.has(x)));
      const union = new Set([...a, ...b]);
      const jaccard = intersection.size / (union.size || 1);

      if (jaccard >= 0.8) {
        parecidos.push({ a: shingles[i].hash, b: shingles[j].hash, similaridade: jaccard });
      }
    }
  }
  // No máximo os 50 pares mais parecidos (maior similaridade primeiro).
  parecidos.sort((x, y) => y.similaridade - x.similaridade);
  return parecidos.slice(0, 50);
}

module.exports = { acharPrompts };
