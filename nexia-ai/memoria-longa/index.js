function normalizarTexto(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tokensTexto(str) {
  if (!str) return [];
  return normalizarTexto(str)
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function contemDadoSensivel(texto) {
  if (!texto) return false;
  const t = String(texto);
  const tl = normalizarTexto(t);
  const tokens = tokensTexto(t);

  const segredos = ['senha', 'password', 'token', 'secret', 'chave', 'api_key', 'apikey', 'bearer', 'credential'];
  for (const s of segredos) {
    if (tl.includes(s)) return true;
  }

  // CPF: com ou sem separadores (ponto, espaco, hifen), ex.: 123.456.789-09, 123 456 789 09, 123456789-09
  if (/\b\d{3}[\.\s-]?\d{3}[\.\s-]?\d{3}[\s-]?\d{2}\b/.test(t)) return true;
  if (/\b\d{11}\b/.test(t)) return true;

  // Cartao: bloco isolado de 13 a 19 digitos, com espacos ou hifens entre digitos (nao soma digitos do texto inteiro)
  if (/\b(?:\d[ -]*){13,19}\b/.test(t)) return true;

  // Conta bancaria: palavra conta/corrente/poupanca junto com digitos, ou padrao ddigitos-hifen-digito
  const temContaPalavra = tl.includes('conta') || tl.includes('corrente') || tl.includes('poupanca');
  const temDigitosConta = /\d{4,}/.test(t);
  if (temContaPalavra && temDigitosConta) return true;
  if (/\b\d{4,6}-\d\b/.test(t)) return true;

  return false;
}

function criarMemoria({ armazenar }) {
  let contador = 1;
  const pausas = new Set();

  function proximoId() {
    const lista = armazenar.list ? armazenar.list() : [];
    let max = 0;
    for (const item of lista || []) {
      if (item && typeof item.id === 'string' && item.id.startsWith('mem_')) {
        const n = Number(item.id.slice(4));
        if (Number.isInteger(n) && n > max) max = n;
      }
    }
    contador = Math.max(contador, max + 1);
    return `mem_${contador++}`;
  }

  return {
    gravar(entrada) {
      if (!entrada || !entrada.escopo || !entrada.texto) {
        return { ok: false, motivo: 'Entrada inválida' };
      }
      if (pausas.has(entrada.escopo)) {
        return { ok: false, motivo: 'Memória pausada para este escopo' };
      }
      const texto = String(entrada.texto);
      if (texto.length > 500) {
        return { ok: false, motivo: 'Texto excede o limite de 500 caracteres' };
      }
      if (contemDadoSensivel(texto)) {
        return { ok: false, motivo: 'Texto contém dados sensíveis (CPF, cartão, senha/token)' };
      }

      const id = proximoId();
      const registro = {
        id,
        escopo: entrada.escopo,
        categoria: entrada.categoria || 'geral',
        texto,
        origem: entrada.origem || 'sistema',
        criado_em: entrada.criado_em || new Date().toISOString(),
        sensivel: Boolean(entrada.sensivel)
      };
      armazenar.set(id, registro);
      return { ok: true, id };
    },

    listar(escopo) {
      const todos = armazenar.list ? armazenar.list() : [];
      const lista = Array.isArray(todos) ? todos : Object.values(todos || {});
      return (lista || []).filter(item => item && item.escopo === escopo);
    },

    editar(id, novoTexto) {
      if (!novoTexto) {
        return { ok: false, motivo: 'Texto inválido' };
      }
      const texto = String(novoTexto);
      if (texto.length > 500) {
        return { ok: false, motivo: 'Texto excede o limite de 500 caracteres' };
      }
      if (contemDadoSensivel(texto)) {
        return { ok: false, motivo: 'Texto contém dados sensíveis' };
      }

      const item = armazenar.get ? armazenar.get(id) : undefined;
      if (!item) return { ok: false, motivo: 'Item não encontrado' };
      if (pausas.has(item.escopo)) {
        return { ok: false, motivo: 'Memória pausada para este escopo' };
      }

      item.texto = texto;
      armazenar.set(id, item);
      return { ok: true };
    },

    apagar(id) {
      const item = armazenar.get ? armazenar.get(id) : undefined;
      if (!item) return { ok: false, motivo: 'Item não encontrado' };
      armazenar.del(id);
      return { ok: true };
    },

    apagarEscopo(escopo) {
      const todos = armazenar.list ? armazenar.list() : [];
      const lista = Array.isArray(todos) ? todos : Object.values(todos || {});
      let count = 0;
      for (const item of lista || []) {
        if (item && item.escopo === escopo) {
          armazenar.del(item.id);
          count++;
        }
      }
      return { ok: true, apagados: count };
    },

    pausar(escopo) {
      pausas.add(escopo);
    },

    retomar(escopo) {
      pausas.delete(escopo);
    },

    exportar(escopo) {
      return JSON.stringify(this.listar(escopo));
    },

    importar(escopo, jsonString) {
      let itens;
      try {
        itens = JSON.parse(jsonString);
      } catch (e) {
        return { ok: false, motivo: 'JSON inválido' };
      }
      if (!Array.isArray(itens)) {
        return { ok: false, motivo: 'O JSON exportado deve ser um array' };
      }

      let entraram = 0;
      let recusados = 0;
      for (const item of itens) {
        const res = this.gravar({ ...item, escopo });
        if (res.ok) entraram++;
        else recusados++;
      }
      return { ok: true, entraram, recusados, entrados: entraram };
    },

    buscar(escopo, textoBusca, n = 3) {
      if (n <= 0) return [];
      const itens = this.listar(escopo);
      if (!itens.length || !textoBusca) return [];

      const palavrasBusca = tokensTexto(textoBusca);
      if (palavrasBusca.length === 0) return [];

      const pontuados = itens.map(item => {
        const textoTokens = new Set(tokensTexto(item.texto));
        let coincidencias = 0;
        for (const p of palavrasBusca) {
          if (textoTokens.has(p)) coincidencias++;
        }
        return { item, coincidencias };
      });

      pontuados.sort((a, b) => b.coincidencias - a.coincidencias);

      return pontuados
        .filter(p => p.coincidencias > 0)
        .slice(0, n)
        .map(p => p.item);
    }
  };
}

module.exports = { criarMemoria };
