'use strict';
// Dono 03/12: "mandar gastos, compras, recebimentos e lista de compras por voz e ele já organizar tudo nos lugares
// certos, como se tivesse uma Alexa dentro". Só regras (sem IA paga). Nada grava aqui: 'falar_entender' devolve o que
// entendeu e a tela mostra para a pessoa confirmar. 'lista_itens' põe/tira itens de uma lista pelo nome.
const F = require('./frase');

const sem = (s) => F.normalizar(s).replace(/\s+/g, ' ').trim();
const cap = (s) => { const t = String(s || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
const VERBO_POR = '(?:coloca|coloque|colocar|adiciona|adicione|adicionar|bota|bote|botar|poe|ponha|por|inclui|inclua|incluir|anota|anote|anotar|acrescenta|acrescente|acrescentar|mete|bota ai|coloca ai)';
const VERBO_TIRA = '(?:tira|tire|tirar|remove|remova|remover|apaga|apague|apagar|risca|risque|riscar|exclui|exclua|excluir)';
const UNIDADES = { kg: 'kg', quilo: 'kg', quilos: 'kg', kilo: 'kg', kilos: 'kg', g: 'g', gramas: 'g', grama: 'g', l: 'l', litro: 'l', litros: 'l', ml: 'ml', pacote: 'pct', pacotes: 'pct', pct: 'pct', caixa: 'cx', caixas: 'cx', duzia: 'dz', duzias: 'dz', lata: 'lata', latas: 'lata', garrafa: 'garrafa', garrafas: 'garrafa', unidade: 'un', unidades: 'un', fardo: 'fardo', fardos: 'fardo', bandeja: 'bandeja', bandejas: 'bandeja' };
// Começos que querem dizer "põe na lista": verbos, "compra(r)", "preciso (de|comprar)", "me lembra de comprar"...
const PREFIXO_POR = `(?:me\\s+)?(?:lembra|lembre|lembrar)\\s+de\\s+comprar|preciso\\s+comprar|preciso\\s+de|precisamos\\s+de|precisamos\\s+comprar|tenho\\s+que\\s+comprar|temos\\s+que\\s+comprar|vou\\s+comprar|comprar|compra|compre|(?:${VERBO_POR.slice(3, -1)})(?:\\s+a[ií])?(?:\\s+(?:na|a|à|pra|para\\s+a|para|no)\\s+lista(?:\\s+de\\s+compras?)?)?`;
/** Tira "na lista", "à lista de compras", "pra lista do mercado", "lista:" de qualquer lugar da frase. */
function tirarLista(x) {
  return String(x).replace(/\s*(?:(?<![\p{L}])(?:na|nas|a|à|as|às|pra|pras|para\s+a|para|pro|no|da|de|do)\s+)?(?<![\p{L}])listas?(?![\p{L}])(?:\s+de\s+compras?)?(?:\s+(?:do|da|de|dos|das)\s+[\p{L}]+)?\s*[:,-]?\s*/giu, ' ').replace(/\s+/g, ' ').trim();
}
const PERGUNTA = /^(quanto|o que|qual|quais|quando|quantos|quantas|qual|quais|como|onde|quando|posso|consigo|tenho|devo|o que|me (diz|diga|fala|fale|mostra|mostre)|mostra|mostre|meu|minha|meus|minhas|estou|to |tô )/;

/** "arroz, feijão e 2 leites" -> [{nome:'Arroz',qtd:1},{nome:'Feijão',qtd:1},{nome:'Leites',qtd:2}] */
function itensDaFala(trecho) {
  const t = F.extensoParaNumeros(String(trecho || '')).replace(/\b(um|uma|uns|umas)\s+(?=\S)/gi, '1 ');
  return t.split(/\s*(?:,|;|\s+e\s+|\s+mais\s+|\s+tamb[eé]m\s+)\s*/i).map((p) => p.trim()).filter(Boolean).map((p) => {
    let qtd = 1; let unidade = '';
    let resto = p.replace(/^(?:o|a|os|as)\s+/i, '');
    const m = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(resto);
    if (m) { qtd = Number(m[1].replace(',', '.')) || 1; resto = m[2]; }
    const u = /^(\S+)\s+(?:de\s+)?(.+)$/.exec(resto);
    if (u && UNIDADES[sem(u[1])]) { unidade = UNIDADES[sem(u[1])]; resto = u[2]; }
    resto = resto.replace(/^(?:de|do|da)\s+/i, '').replace(/[.!?]+$/, '').trim();
    return resto ? { nome: cap(resto).slice(0, 80), qtd, unidade } : null;
  }).filter(Boolean).slice(0, 30);
}

/** Nome da lista dito na frase ("na lista do mercado" -> "Mercado"); null se não disse. */
function nomeDaLista(t) {
  const m = /\blista\s+(?:de\s+compras\s+)?(?:do|da|de|dos|das)\s+([\p{L}\d ]{2,40}?)\s*(?:[.,!?]|$)/iu.exec(t);
  if (m && !/^compras?$/i.test(m[1].trim())) return cap(m[1].trim());
  return null;
}

function separarOracoes(texto) {
  // Corta só onde começa outro pedido: "gastei 50 no mercado e coloca leite na lista" => 2 pedidos.
  const comeco = `(?=(?:${VERBO_POR}|${VERBO_TIRA}|acabou|acabaram|preciso comprar|tenho que comprar|a conta|conta d[eao]|o boleto|boleto|recebi|ganhei|gastei|paguei|comprei|quanto|qual|quais|o que)\\b)`;
  return String(texto).split(new RegExp(`\\s*(?:[.;!?]\\s+|\\s+e\\s+(?:depois\\s+)?${comeco}|,\\s*${comeco})`, 'i')).map((x) => x.trim()).filter(Boolean);
}

function vencimentoDe(t, hoje) {
  const conv = F.extensoParaNumeros(t);
  const ano = Number(hoje.slice(0, 4)); const mes = Number(hoje.slice(5, 7)); const diaHoje = Number(hoje.slice(8, 10));
  const iso = (y, m, d) => { const dt = new Date(Date.UTC(y, m - 1, d)); return dt.getUTCMonth() + 1 === m ? dt.toISOString().slice(0, 10) : null; };
  let m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(conv);
  if (m) { const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ano; let d = iso(y, Number(m[2]), Number(m[1])); if (d && !m[3] && d < hoje) d = iso(y + 1, Number(m[2]), Number(m[1])); return d; }
  m = /\bdia\s+(\d{1,2})\b/i.exec(conv);
  if (m) { const d = Number(m[1]); if (d < 1 || d > 31) return null; return d >= diaHoje ? iso(ano, mes, d) || iso(ano, mes, 28) : (mes === 12 ? iso(ano + 1, 1, d) : iso(ano, mes + 1, d) || iso(ano, mes + 1, 28)); }
  if (/\bamanha\b/.test(sem(conv))) { const dt = new Date(Date.UTC(ano, mes - 1, diaHoje + 1)); return dt.toISOString().slice(0, 10); }
  if (/\bhoje\b/.test(sem(conv))) return hoje;
  return null;
}

/** Uma oração -> um pedido entendido, ou null. */
function entenderOracao(o, hoje, ultimaLista) {
  o = String(o).replace(/\bp[õo]e\b/gi, 'poe').replace(/\bp[õo]em\b/gi, 'poe');
  const t = sem(o);
  if (!t) return null;
  // ----- LISTA DE COMPRAS (dono 03/12: "arroz à lista de compras" deu "não entendi" — não pode acontecer) -----
  // Aceita do jeito que se fala: com ou sem verbo, com crase, "pra lista", lista no começo ou no fim, "compra arroz".
  // Número de quantidade ("2 leites", "1 kg") não é dinheiro; dinheiro = R$/reais, verbo de gasto/entrada ou número solto.
  const conv = F.extensoParaNumeros(o);
  const temValor = /r\$|\breais?\b|\breal\b|\bcontos?\b/i.test(conv) || /\b(gastei|paguei|comprei|recebi|ganhei|entrou|caiu|vendi|custou|custa)\b/.test(t) || /\d(?![\d.,]*\s*[\p{L}])/u.test(conv);
  const temLista = /\blistas?\b/.test(t);
  const limpar = (x) => tirarLista(String(x)).replace(new RegExp(`^\\s*(?:${PREFIXO_POR})(?![\\p{L}])\\s*`, 'iu'), '').replace(new RegExp(`^\\s*(?:${PREFIXO_POR})(?![\\p{L}])\\s*`, 'iu'), '').replace(/^[\s,.:;-]+|[\s,.:;!?-]+$/g, '');
  // tirar
  if (new RegExp(`^(?:${VERBO_TIRA})\\b`).test(t) || (new RegExp(`\\b${VERBO_TIRA}\\b`).test(t) && temLista)) {
    if (/\b(comprados?|marcados?|riscados?)\b/.test(t) && !/\b(o|a|os|as)\s+(?!comprados?|marcados?|riscados?)\w+/.test(t.replace(/^\S+\s*/, '').replace(/\b(da|na)\s+lista.*$/, ''))) return { tipo: 'lista', acao: 'limpar', lista: nomeDaLista(o) || ultimaLista || 'Mercado', itens: [] };
    const bruto = tirarLista(o.replace(new RegExp(`^.*?\\b${VERBO_TIRA}\\b\\s*`, 'i'), ''));
    const itens = itensDaFala(bruto);
    if (itens.length) return { tipo: 'lista', acao: 'remover', lista: nomeDaLista(o) || ultimaLista || 'Mercado', itens };
  }
  if (/\b(limpa|limpar|limpe)\b.*\b(comprados?|marcados?)\b/.test(t)) return { tipo: 'lista', acao: 'limpar', lista: nomeDaLista(o) || ultimaLista || 'Mercado', itens: [] };
  // ler
  if ((temLista && /\b(o que|que que|quais|qual|mostra|mostre|mostrar|le|leia|ler|ver|veja|abre|abra|abrir|falta na|faltam|tem na|como esta|como ta)\b/.test(t) && !new RegExp(`\\b${VERBO_POR}\\b`).test(t)) || /^(minha|minhas|a|as)?\s*listas?( de compras?)?\s*\??$/.test(t)) {
    return { tipo: 'lista', acao: 'ler', lista: nomeDaLista(o) || ultimaLista || null, itens: [] };
  }
  // pôr
  if (!temValor && !/^(quero|posso|devo|consigo|da pra|dá pra)\b/.test(t)) {
    const porVerbo = new RegExp(`^(?:${PREFIXO_POR})(?![\\p{L}])`, 'iu').test(o.trim()) || new RegExp(`^(?:${PREFIXO_POR})(?![\\p{L}])`, 'iu').test(t);
    const meio = /\b(?:acabou|acabaram|terminou|terminaram|faltando|falta|faltou)\b/.test(t);
    if (temLista || porVerbo || meio) {
      let bruto = o;
      if (meio && !porVerbo) bruto = o.replace(/^.*?\b(?:acabou|acabaram|terminou|terminaram|faltando|falta|faltou)\b\s*(?:(?:o|a|os|as)\s+)?/i, '');
      const itens = itensDaFala(limpar(bruto));
      if (itens.length) return { tipo: 'lista', acao: 'adicionar', lista: nomeDaLista(o) || ultimaLista || 'Mercado', itens };
    }
  }
  // CONTA A PAGAR: "conta de luz de 180 vence dia 10", "boleto da escola 450 para dia 5"
  if (/\b(conta|boleto|fatura|parcela|mensalidade)\b/.test(t) && /\b(vence|vencimento|venc|pagar dia|pra dia|para dia|para o dia|pro dia|dia \d|amanha|\d{1,2}\/\d{1,2})\b/.test(sem(F.extensoParaNumeros(o))) && !/\b(paguei|gastei)\b/.test(t)) {
    const venc = vencimentoDe(o, hoje);
    const semVenc = F.extensoParaNumeros(o).replace(/\b(?:que\s+)?(?:vence|vencimento|venc|pagar|pra|para|pro)\b.*?(?:dia\s+\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|amanh[aã]|hoje)/i, ' ').replace(/\bdia\s+\d{1,2}\b/i, ' ');
    const r = F.interpretarFrase(semVenc, hoje);
    if (r.ok && venc) {
      let d = r.lancamento.descricao.replace(/^(?:tenho|tem|chegou|anota|anote|lembra|lembre|lembrar)\s+(?:de\s+)?(?:a\s+|o\s+|uma\s+|um\s+)?/i, '').replace(/^(?:a|o)\s+/i, '').trim();
      d = /^(conta|boleto|fatura|parcela|mensalidade)/i.test(d) ? cap(d) : `Conta de ${d.toLowerCase() || 'casa'}`;
      return { tipo: 'conta', conta: { descricao: d.slice(0, 80), valor: r.lancamento.valor, vencimento: venc, categoria: r.lancamento.categoria === 'renda' ? 'outros' : r.lancamento.categoria } };
    }
    if (!venc) return { tipo: 'duvida', texto: o, resposta: 'Quando vence essa conta? Fale de novo com o dia, por exemplo: "conta de luz de 180 vence dia 10".' };
  }
  // PERGUNTA ou comando do assistente (limite, posso comprar...)
  if (PERGUNTA.test(t) || /\?\s*$/.test(o) || /\blimite\b/.test(t)) return { tipo: 'pergunta', texto: o.trim() };
  // GASTO / ENTRADA (uma ou várias)
  const r = F.interpretarFrases(o, hoje);
  if (r.ok) return { tipo: 'lancamentos', lancamentos: r.lancamentos };
  // Sem valor e curto ("arroz", "leite e pão"): em vez de "não entendi", oferece pôr na lista (a pessoa escolhe).
  if (!/\d/.test(F.extensoParaNumeros(o)) && t.split(' ').length <= 6) {
    const itens = itensDaFala(limpar(o));
    if (itens.length) return { tipo: 'duvida', texto: o.trim(), resumo_sugestao: true, sugestao: { tipo: 'lista', acao: 'adicionar', lista: ultimaLista || 'Mercado', itens } };
  }
  return { tipo: 'pergunta', texto: o.trim() };
}

/** Frase inteira -> lista de pedidos. */
function entenderFala(texto, hoje, ultimaLista) {
  const base = typeof hoje === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(hoje) ? hoje : F.hojeBrasilia();
  const pedidos = [];
  let lista = ultimaLista || null;
  for (const o of separarOracoes(texto).slice(0, 12)) {
    const p = entenderOracao(o, base, lista);
    if (!p) continue;
    if (p.tipo === 'lista' && p.lista) lista = p.lista;
    const ant = pedidos[pedidos.length - 1];
    if (p.tipo === 'lancamentos' && ant && ant.tipo === 'lancamentos') { ant.lancamentos.push(...p.lancamentos); continue; }
    if (p.tipo === 'lista' && ant && ant.tipo === 'lista' && ant.acao === p.acao && ant.lista === p.lista) { ant.itens.push(...p.itens); continue; }
    pedidos.push(p);
  }
  return pedidos;
}

const fmt = (n) => 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const qtdTxt = (i) => (i.qtd && i.qtd !== 1 ? `${String(i.qtd).replace('.', ',')}${i.unidade ? ' ' + i.unidade : ''} ` : (i.unidade ? `1 ${i.unidade} ` : ''));
/** Frase curta para mostrar e falar ("Vou gravar 2 gastos: ..."). */
function resumir(p) {
  if (p.tipo === 'lancamentos') {
    const g = p.lancamentos.map((l) => `${l.tipo === 'receita' ? 'entrada' : 'gasto'} de ${fmt(l.valor)} (${l.descricao}${l.data ? ', ' + dm(l.data) : ''})`);
    return `Vou gravar ${g.length === 1 ? g[0] : g.length + ' lançamentos: ' + g.join('; ')}.`;
  }
  if (p.tipo === 'lista') {
    const nomes = p.itens.map((i) => qtdTxt(i) + i.nome.toLowerCase()).join(', ');
    if (p.acao === 'adicionar') return `Vou pôr na lista ${p.lista}: ${nomes}.`;
    if (p.acao === 'remover') return `Vou tirar da lista ${p.lista}: ${nomes}.`;
    if (p.acao === 'limpar') return `Vou tirar da lista ${p.lista} o que já foi comprado.`;
    return p.lista ? `Vou ler a lista ${p.lista}.` : 'Vou ler suas listas.';
  }
  if (p.tipo === 'conta') return `Vou anotar a conta a pagar "${p.conta.descricao}" de ${fmt(p.conta.valor)}, vence ${dm(p.conta.vencimento)}.`;
  if (p.tipo === 'duvida') return p.sugestao ? `Você quer pôr na lista ${p.sugestao.lista}: ${p.sugestao.itens.map((i) => i.nome.toLowerCase()).join(', ')}?` : p.resposta;
  return `Pergunta: ${p.texto}`;
}

const chaveItem = (n) => sem(n).replace(/s$/, '');

async function agirFalar(acao, body, c) {
  if (acao === 'falar_entender') {
    const raw = body && typeof body.texto === 'string' ? body.texto : '';
    if (!raw.trim()) return [400, { error: 'Fale ou escreva o que você quer.' }];
    if (raw.length > 600) return [400, { error: 'Fale um pouco menos de cada vez (até 600 letras).' }];
    const t = Date.parse(c && c.agoraIso);
    const hoje = Number.isFinite(t) ? new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10) : F.hojeBrasilia();
    const pedidos = entenderFala(raw.trim(), hoje, typeof body.ultima_lista === 'string' ? body.ultima_lista.slice(0, 80) : null).map((p) => ({ ...p, resumo: resumir(p) }));
    if (!pedidos.length) return [200, { pedidos: [], resposta: 'Não entendi. Tente: "gastei 42 no almoço", "coloca arroz na lista do mercado" ou "quanto gastei este mês?".' }];
    return [200, { pedidos }];
  }
  if (acao === 'lista_itens') {
    const { base, listar, agoraIso } = c;
    const nome = String((body && body.lista) || '').trim().slice(0, 80) || 'Mercado';
    const modo = ['remover', 'limpar'].includes(body.acao_lista) ? body.acao_lista : 'adicionar';
    const novos = (Array.isArray(body.itens) ? body.itens : []).slice(0, 50).map((i) => ({ nome: String((i && i.nome) || '').trim().slice(0, 80), qtd: Number(i && i.qtd) > 0 && Number(i.qtd) < 10000 ? Number(i.qtd) : 1, unidade: String((i && i.unidade) || '').slice(0, 10) })).filter((i) => i.nome);
    if (!novos.length && modo !== 'limpar') return [400, { error: 'Diga quais itens.' }];
    const col = base.collection('listas');
    const listas = await listar(col);
    let l = listas.find((x) => sem(x.nome) === sem(nome)) || listas.find((x) => sem(x.nome).includes(sem(nome)) || sem(nome).includes(sem(x.nome)));
    let id = l && l.id;
    const itens = l && Array.isArray(l.itens) ? l.itens.map((i) => ({ ...i })) : [];
    const feitos = []; const naoAchei = [];
    if (modo === 'adicionar') {
      for (const n of novos) {
        const ja = itens.find((i) => chaveItem(i.nome) === chaveItem(n.nome));
        if (ja) { if (ja.comprado) { ja.comprado = false; ja.qtd = n.qtd; } else if (n.qtd > 1) ja.qtd = n.qtd; if (n.unidade) ja.unidade = n.unidade; } else itens.push({ nome: n.nome, qtd: n.qtd, unidade: n.unidade, preco_estimado: null, comprado: false });
        feitos.push(n.nome);
      }
      if (itens.length > 200) return [400, { error: 'A lista pode ter até 200 itens.' }];
    } else if (modo === 'limpar') {
      if (!l) return [404, { error: `Não achei a lista ${nome}.` }];
      const antes = itens.length; for (let k = itens.length - 1; k >= 0; k--) if (itens[k].comprado) itens.splice(k, 1);
      feitos.push(...Array(antes - itens.length).fill('item'));
    } else {
      if (!l) return [404, { error: `Não achei a lista ${nome}.` }];
      for (const n of novos) {
        const k = itens.findIndex((i) => chaveItem(i.nome) === chaveItem(n.nome) || chaveItem(i.nome).includes(chaveItem(n.nome)));
        if (k >= 0) { feitos.push(itens[k].nome); itens.splice(k, 1); } else naoAchei.push(n.nome);
      }
    }
    if (!id) id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const doc = { nome: l ? l.nome : cap(nome), lembrete: (l && l.lembrete) || null, itens, atualizado_em: agoraIso };
    await col.doc(id).set(doc);
    const faltam = itens.filter((i) => !i.comprado).length;
    const resposta = modo === 'limpar' ? `Tirei ${feitos.length} ${feitos.length === 1 ? 'item comprado' : 'itens comprados'} da lista ${doc.nome}. Faltam ${faltam}.` : modo === 'adicionar' ? `Pronto: ${feitos.length} ${feitos.length === 1 ? 'item' : 'itens'} na lista ${doc.nome}. Faltam ${faltam}.`
      : `${feitos.length ? `Tirei ${feitos.join(', ').toLowerCase()} da lista ${doc.nome}.` : ''}${naoAchei.length ? ` Não achei ${naoAchei.join(', ').toLowerCase()} na lista.` : ''}`.trim();
    return [200, { ok: true, id, criada: !l, lista: { id, ...doc, faltam }, resposta }];
  }
  return null;
}

module.exports = { agirFalar, entenderFala, entenderOracao, itensDaFala, separarOracoes, vencimentoDe, resumir };
