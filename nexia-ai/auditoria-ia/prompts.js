const crypto = require('crypto');

/**
 * KERNEX AI Auditor: Identificação de prompts repetidos e excesso de contexto.
 */
function acharPrompts(arquivos, opcoes = {}) {
  const minChars = opcoes.minChars || 200;
  const limiteTokens = opcoes.limiteTokens || 3000;

  const todosPrompts = [];

  for (const { caminho, texto } of arquivos) {
    const linhas = texto.split('\n');
    
    // Expressão para identificar o início ou contexto de um prompt
    const promptContextRegex = /(system|prompt|instructions|role:|content:)/i;

    linhas.forEach((linha, i) => {
      // Verifica se a linha atual ou as 3 anteriores contêm palavras-chave de prompt
      let temContexto = false;
      for (let j = Math.max(0, i - 3); j <= i; j++) {
        if (promptContextRegex.test(linhas[j])) {
          temContexto = true;
          break;
        }
      }

      if (temContexto) {
        // Busca literais de string (aspas simples, duplas ou crases)
        const match = linha.match(/(['"`])(.*?)\1/);
        if (match && match[2].length >= minChars) {
          const conteudo = match[2];
          const hash = gerarHash(conteudo);
          const tokensEstimados = Math.ceil(conteudo.length / 4);
          
          todosPrompts.push({
            arquivo: caminho,
            linha: i + 1,
            tamanho: conteudo.length,
            tokensEstimados,
            hash,
            conteudo // Mantido para análise interna
          });
        }
      }
    });
  }

  const repetidos = agruparRepetidos(todosPrompts);
  const parecidos = calcularParecidos(todosPrompts);
  const grandes = todosPrompts.filter(p => p.tokensEstimados > limiteTokens);

  return {
    prompts: todosPrompts.map(({ conteudo, ...p }) => p),
    repetidos,
    parecidos,
    grandes: grandes.map(({ conteudo, ...p }) => p)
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
    const tokens = p.conteudo.toLowerCase().split(/\s+/);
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
  return parecidos.slice(0, 50);
}

module.exports = { acharPrompts };
