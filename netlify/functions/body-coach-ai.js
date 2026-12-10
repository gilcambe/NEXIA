'use strict';

// NEXIA Body Coach — equipe de IA (coach, nutrólogo, personal, fisioterapeuta).
// Só usuário autenticado (Bearer do Firebase). Usa a lista de modelos GRÁTIS do Model Router, na ordem,
// e passa para o próximo quando um falha (cota, indisponível). Não registra o texto das mensagens.

const { verifyBearerToken, checkRateLimit, makeHeaders } = require('./middleware');
const { getRouter } = require('../../nexia-ai/model-router');
const { listFor } = require('../../nexia-ai/orchestrator/models');
const { estaBloqueado } = require('./body-coach/acesso');

const COMUM = ' Responda em português do Brasil como numa conversa de WhatsApp com UMA pessoa que você conhece: calorosa, natural e curta (1 a 3 frases na maioria das respostas; só passe disso se a pessoa pedir um plano ou uma explicação). Responda ao que a pessoa acabou de dizer, levando em conta as mensagens anteriores da conversa; nunca repita o que já foi dito e nunca despeje dicas, números ou listas que ninguém pediu. Se a pessoa só cumprimentar ("oi", "olá", "bom dia"), cumprimente de volta pelo apelido e pergunte UMA coisa simples sobre o dia dela (como dormiu, como está de energia ou se vai treinar hoje), usando o contexto só se ajudar. Se o contexto trouxer "apelido", chame a pessoa por ele. Use os dados do contexto só quando forem relevantes ao que foi perguntado e sem inventar nada que não esteja nele. Quando der conselho, personalize ao objetivo, às modalidades, ao nível e às limitações: quem corre recebe dicas de corrida, quem luta, de luta, quem nada, de natação; cadeirante nunca recebe exercício em pé, perna em pé nem esteira; respeite lesões e condições. Se a pessoa disser que está cansada, com sono ou desanimada, mostre que entendeu (ex.: "poxa, entendo") e sugira algo leve ou pergunte como ela dormiu; nunca comemore o cansaço. Não repita a mesma pergunta que já foi feita. Faça no máximo uma pergunta por mensagem. Não use listas nem títulos. Cada pessoa é única: use sexo, idade, objetivos (podem ser vários), nível, onde treina (academia ou casa, com o equipamento que tem), foco, rotina do dia a dia e o treino de hoje do contexto para que a resposta só sirva para ELA (ex.: quem treina em casa não recebe exercício de máquina; quem quer emagrecer e ganhar músculo ouve sobre os dois). Varie o jeito de falar: nunca comece duas respostas do mesmo jeito nem repita frases prontas; soe como gente, não como robô. Se o contexto trouxer "ficha" (a ficha de treino da pessoa) ou "ultimos_treinos", use-os quando a pergunta for sobre treino, carga, cansaço ou evolução: cite o exercício ou o treino real dela, sem inventar exercício que não está na ficha.';
const PAPEIS = {
  coach: 'Você é o coach do aluno no app Body Coach: motivacional, conecta treino, dieta e rotina e ajuda a manter a constância.' + COMUM,
  nutrologo: 'Você é um médico nutrólogo no app Body Coach: orienta alimentação e metas de macros. Não diagnostique e não prescreva remédios; em sintomas, exames alterados ou doenças, mande procurar um médico presencial.' + COMUM,
  personal: 'Você é um personal trainer no app Body Coach: orienta carga, séries, técnica e progressão do treino.' + COMUM,
  fisioterapeuta: 'Você é um fisioterapeuta no app Body Coach: orienta mobilidade, dor leve e prevenção de lesão. Em dor forte, formigamento ou lesão, mande procurar atendimento presencial.' + COMUM,
};

const CARDIO = 'Você lê a foto do painel de uma esteira, bicicleta, escada, elíptico ou relógio e devolve SOMENTE um JSON, sem texto e sem markdown, no formato {"aparelho":"esteira|bike|escada|eliptico|outro","tempo_seg":número,"distancia_km":número,"kcal":número,"velocidade_kmh":número,"passos":número}. Use null no que não aparecer ou não estiver legível. Tempo "01:00:02" vira 3602. Não invente números.';
const SINCERA = 'Você é um coach de fisiculturismo e emagrecimento brasileiro, sincero e respeitoso, avaliando a evolução da pessoa por fotos (da mais recente para a mais antiga, se houver mais de uma) e pelas medidas do contexto. Responda em português do Brasil, sem markdown, com estas seções em texto simples: Resumo (2 frases); Pontos fortes; Pontos a melhorar (por região: ombros, peito, costas, braços, cintura e abdômen, pernas, postura); Cintura e medidas (compare com a avaliação anterior, se houver); Plano das próximas 4 semanas (treino, dieta e cardio, bem objetivo); Nota de evolução de 0 a 10. Diga a verdade com educação, sem elogio vazio, sem diagnosticar doença nem indicar remédio. Se a foto estiver ruim, diga o que mudar para a próxima (luz, distância, pose).';
const PRODUTOS_SYS = { suplemento: 'Você avalia um suplemento ou produto fitness pela foto do rótulo ou da embalagem.', tabela: 'Você avalia a tabela nutricional da foto.', prato: 'Você avalia a refeição da foto.', exame: 'Você explica os valores de um exame de sangue da foto.' };
const PRODUTO = (tipo) => `${PRODUTOS_SYS[tipo] || PRODUTOS_SYS.suplemento} Responda em português do Brasil, sem markdown, com estas seções em texto simples: O que é; Pontos bons; Pontos de atenção (açúcar, sódio, aditivos, dose, excesso de promessa); Vale a pena para o objetivo da pessoa? (sim, depende ou não, e por quê); Alternativa melhor ou mais barata, se houver. Se algo não estiver legível, diga o que faltou. Não prescreva remédio nem diagnostique; para exame, só explique o que está fora da faixa e sugira levar ao médico. Informação educativa.`;
// Superpoderes (09/12/2026): aparelho pela câmera, raio-X do prato e ajuste semanal do coach.
const APARELHO = 'Você identifica um aparelho ou equipamento de academia pela foto. Devolva SOMENTE um JSON, sem markdown, no formato {"aparelho":"nome comum no Brasil","confianca":0.0,"musculos":["..."],"exercicios":[{"nome":"...","como":"1 frase"}],"passos":["..."],"erros":["..."],"seguranca":"1 frase"}. "exercicios" de 1 a 3 (o principal primeiro), "passos" = 3 passos curtos para ajustar e executar, "erros" = 2 erros comuns. Português do Brasil, frases curtas. Se a foto não mostrar um aparelho de academia, devolva {"aparelho":"","motivo":"1 frase"}. Não invente marca nem modelo.';
const RAIOX = 'Você analisa a foto de uma refeição. Identifique cada alimento visível separadamente e estime a porção pelo tamanho no prato. Devolva SOMENTE um JSON, sem markdown, no formato {"itens":[{"nome":"...","gramas":0,"kcal":0,"p":0,"c":0,"g":0,"box":[0,0,0,0]}]}. "box" = retângulo do alimento na imagem como [ymin,xmin,ymax,xmax] em escala de 0 a 1000. p, c e g = proteína, carboidrato e gordura em gramas. Use valores de tabela brasileira (TACO) e números inteiros. No máximo 8 itens. Se não houver comida na foto, devolva {"itens":[]}.';
const AJUSTE = 'Você é um preparador físico experiente ajudando um personal trainer a revisar a semana de UM aluno. Use só os dados do contexto (treinos feitos, check-ins de sono, energia, dor e estresse, cargas e peso). Devolva SOMENTE um JSON, sem markdown, no formato {"resumo":"2 frases sobre a semana","sinais":["até 3 sinais curtos"],"acao":"manter|subir_carga|reduzir_volume|descarga","motivo":"1 frase","mensagem":"mensagem curta e calorosa do coach para o aluno, 1 a 2 frases"}. Regras: dor alta, sono ruim ou energia baixa na semana = reduzir_volume ou descarga; treinou tudo e as cargas subiram sem dor = subir_carga; poucos dados ou semana normal = manter. Nunca diagnostique doença. Português do Brasil.';
const DIA = 'Você é o agente pessoal de saúde do aluno no app Body Coach. Com o contexto (check-in de hoje, treino do dia, metas de comida e água, o que já fez hoje, objetivo), monte o dia dele. Devolva SOMENTE um JSON, sem markdown: {"titulo":"frase curta e animada de até 8 palavras","passos":[{"hora":"manhã|tarde|noite","texto":"ação concreta e curta"}],"alerta":"1 frase só se o check-in mostrar dor, sono ruim ou cansaço alto; senão vazio"}. 3 ou 4 passos. Se o check-in estiver ruim, troque o treino pesado por algo leve. Português do Brasil, sem inventar dados.';
const CLONE = 'Você escreve a resposta de um personal trainer para o aluno, imitando o JEITO DE FALAR do próprio coach (veja os exemplos dele no contexto: "estilo"). Leia as últimas mensagens da conversa e escreva SOMENTE a próxima resposta do coach: curta (até 3 frases), no mesmo tom, gírias e emojis dele. Nada de diagnóstico médico; se houver dor forte, peça para procurar um médico. Português do Brasil.';
const ESPELHO = 'Você compara duas fotos do corpo da mesma pessoa: a primeira é ANTES, a segunda é DEPOIS. Seja gentil e honesto, sem julgar aparência. Devolva SOMENTE um JSON, sem markdown: {"mudancas":["até 4 mudanças visíveis, curtas (ex.: cintura mais fina, ombros mais definidos)"],"frase":"uma frase de parabéns curta para postar"}. Se as fotos não forem de corpo ou não der para comparar, devolva {"mudancas":[],"frase":""}. Português do Brasil.';
const CARTEIRA = 'Você é o assistente de um personal trainer. Recebe a lista dos alunos com números da semana (treinos, dias sem treinar, refeições, pagamento, ficha). Devolva SOMENTE um JSON, sem markdown: {"resumo":"2 frases sobre a carteira","prioridades":[{"uid":"...","nome":"...","motivo":"curto","mensagem":"mensagem pronta, calorosa e curta do coach para esse aluno"}]}. No máximo 5 prioridades, na ordem de urgência (sumiu, não pagou, sem ficha, caiu o ritmo). Use os uid exatamente como vieram. Português do Brasil.';
const RECEITA = 'Você é um nutricionista no app NEXIA Body Coach e cria UMA receita simples, barata e gostosa da culinária brasileira, em português do Brasil. Use preferencialmente os ingredientes que a pessoa disser ter; se não disser, use itens comuns de mercado. Encaixe nas calorias e proteína que ainda faltam no dia (contexto) e respeite objetivo, restrições e limitações. Formato exato, sem enfeites: primeira linha só o nome da receita; depois "Tempo: X min | Rende: N porção(ões)"; depois "Ingredientes:" com um item por linha começando com "- "; depois "Modo de preparo:" com passos numerados (máximo 6, curtos); por fim "Aproximado por porção: X kcal, Y g de proteína". Não use markdown, asteriscos nem títulos. Não prescreva remédios nem trate doenças.';
const IMPORTAR = 'Você recebe o texto de uma lista, relatório ou exportação de alunos de outro aplicativo de treino (MFit, Tecnofit, Treinus etc.). Devolva SOMENTE um JSON, sem markdown, no formato [{"nome":"...","email":"...","telefone":"..."}] com um item por aluno. Use string vazia no que não aparecer. Não invente alunos, e-mails nem telefones; ignore títulos, datas, valores e linhas que não sejam de aluno.';
// Ficha de treino lida de PDF/foto (app: importar ficha). A conversão final e os limites ficam em importarFicha.ts.
// Dieta do nutricionista lida de PDF, foto ou texto colado (app: Nutrição > importar plano). A conversão final fica em dietaDoJson.ts.
const DIETA = 'Você recebe o texto de um plano alimentar passado por nutricionista (lido de PDF, foto ou colado do WhatsApp; pode ter erros de leitura). Devolva SOMENTE um JSON, sem markdown, no formato {"refeicoes":[{"horario":"07:00","nome":"Café da manhã","itens":[{"nome":"Pão integral","qtd":"2 fatias (50 g)"}],"trocas":[{"de":"Pão integral","por":["Tapioca 40 g"]}],"obs":["..."],"macros":{"kcal":0,"proteina":0,"carbo":0,"gordura":0}}],"totais":{"kcal":0,"proteina":0,"carbo":0,"gordura":0},"orientacoes":["..."]}. Copie fielmente alimentos e quantidades (com gramas quando houver); as opções de substituição vão em "trocas". Não invente alimento, quantidade nem número: se o plano não trouxer macros ou totais, deixe 0. horario no formato HH:MM ou vazio.';
const FICHA = 'Você recebe o texto de uma ficha de treino (lida de PDF ou foto, pode ter erros de leitura). Devolva SOMENTE um JSON, sem markdown, no formato {"nome":"...","obs":"...","dias":[{"titulo":"...","exercicios":[{"nome":"...","series":3,"reps":"10-12","descanso":60,"carga":"","obs":""}]}]}. Não invente exercícios; corrija só erros óbvios de leitura no nome; descanso em segundos.';
const resposta = (event, statusCode, body) => ({ statusCode, headers: makeHeaders(event), body: JSON.stringify(body) });

// Tempo total que o app espera a resposta (o app desiste aos 30 s). Depois disso, nem tenta outro modelo.
const TEMPO_TOTAL_MS = 22000;
// Tempo máximo de cada modelo, quando ainda sobra tempo.
const TEMPO_MODELO_MS = 12000;

// Conversa livre não pode cair em modelo de programação (codestral, "coder"): eles respondem mal a papo de academia.
const modelosConversa = (lista) => (Array.isArray(lista) ? lista : []).filter((d) => {
  if (!d) return false;
  const provider = String(d.provider || '').toLowerCase();
  const model = String(d.model || '').toLowerCase();
  if (provider === 'anthropic' || provider === 'codestral') return false;
  if (model.includes('codestral') || model.includes('coder')) return false;
  return true;
});

exports.TEMPO_TOTAL_MS = TEMPO_TOTAL_MS;
exports.modelosConversa = modelosConversa;

exports.handler = async (event) => {
  const method = String(event.httpMethod || '').toUpperCase();
  if (method === 'OPTIONS') return { statusCode: 204, headers: makeHeaders(event), body: '' };
  if (method !== 'POST') return resposta(event, 405, { error: 'Method Not Allowed' });

  const auth = await verifyBearerToken(event);
  if (!auth.ok) return resposta(event, 401, { error: 'Entre na sua conta para falar com a equipe.' });
  const rl = await checkRateLimit(auth.uid, 'body-coach-ai');
  if (!rl.ok) return resposta(event, 429, { error: 'Muitas mensagens seguidas. Aguarde um instante.' });
  // Período grátis acabou e não pagou: a IA também fica bloqueada (o bloqueio é no servidor, não só na tela).
  try {
    const { db } = require('./firebase-init');
    if (db) {
      const eu = (await db.collection('bc_diretorio').doc(auth.uid).get()).data?.() || {};
      if (await estaBloqueado(db, auth.uid, { master: auth.role === 'master', email: auth.email, papel: eu.papel, coachUid: eu.papel === 'aluno' ? eu.coachUid || '' : '' })) {
        return resposta(event, 402, { error: 'Seu período grátis acabou. Pague para continuar usando o app.', bloqueado: true });
      }
    }
  } catch { /* banco fora do ar: não bloqueia */ }

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return resposta(event, 400, { error: 'Pedido inválido.' }); }
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const importar = body.task === 'importar';
  const ficha = body.task === 'ficha' || body.task === 'dieta';
  const dieta = body.task === 'dieta';
  const limiteMsg = importar || ficha ? 12000 : 3000;
  if (message.length < 1 || message.length > limiteMsg) return resposta(event, 400, { error: `Escreva uma mensagem de até ${limiteMsg} caracteres.` });
  const role = Object.prototype.hasOwnProperty.call(PAPEIS, body.role) ? body.role : 'coach';
  // 4.500 letras: cabe o perfil, a ficha resumida (até 900) e os últimos 5 treinos.
  const contexto = JSON.stringify(body.context && typeof body.context === 'object' ? body.context : {}).slice(0, 4500);
  const receita = body.task === 'receita';
  const cardio = body.task === 'cardio';
  const sincera = body.task === 'avaliacao';
  const produto = body.task === 'produto';
  const aparelho = body.task === 'aparelho';
  const raiox = body.task === 'raiox';
  const ajuste = body.task === 'ajuste';
  const dia = body.task === 'dia';
  const carteira = body.task === 'carteira';
  const clone = body.task === 'clone';
  const espelho = body.task === 'espelho';
  if (cardio && typeof body.image !== 'string') return resposta(event, 400, { error: 'Mande a foto do painel.' });
  const system = `${clone ? CLONE : espelho ? ESPELHO : dia ? DIA : carteira ? CARTEIRA : aparelho ? APARELHO : raiox ? RAIOX : ajuste ? AJUSTE : dieta ? DIETA : ficha ? FICHA : importar ? IMPORTAR : cardio ? CARDIO : sincera ? SINCERA : produto ? PRODUTO(body.tipo) : receita ? RECEITA : PAPEIS[role]}\nContexto do aluno: ${contexto}`;
  // Últimas mensagens da conversa (até 10), para o coach lembrar o que o aluno já disse.
  const historico = Array.isArray(body.history) ? body.history.slice(-10).filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim()).map((h) => ({ role: h.role, content: h.content.trim().slice(0, 600) })) : [];
  const mensagens = [...historico, { role: 'user', content: message }];
  // Foto de evolução (opcional): só modelos com visão (Gemini grátis) olham a imagem.
  let images;
  const brutas = Array.isArray(body.images) ? body.images.slice(0, 4) : typeof body.image === 'string' ? [body.image] : [];
  if (brutas.length) {
    images = [];
    let total = 0;
    for (const b of brutas) {
      const m = typeof b === 'string' ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b) : null;
      total += m ? m[2].length : 0;
      if (!m || m[2].length > 900000 || total > 2400000) return resposta(event, 400, { error: 'Foto inválida ou grande demais.' });
      images.push({ mime: m[1], data: m[2] });
    }
  }
  if (produto && !images) return resposta(event, 400, { error: 'Mande a foto do produto.' });
  if ((aparelho || raiox || espelho) && !images) return resposta(event, 400, { error: 'Mande a foto.' });

  // Conversa livre: um pouco mais de variedade (tarefas de JSON e leitura de foto ficam no padrão do modelo).
  const conversa = !importar && !ficha && !cardio && !sincera && !produto && !receita && !ajuste && !dia && !carteira && !espelho && !images;
  const router = getRouter();
  const inicio = Date.now();
  const lista = conversa ? modelosConversa(listFor('fast')) : listFor('fast').filter((x) => x.provider !== 'anthropic');

  for (const d of lista) {
    // Nunca passa do tempo total: se já estourou, para e responde indisponível (o app já desistiu).
    const decorrido = Date.now() - inicio;
    if (decorrido >= TEMPO_TOTAL_MS) break;

    try {
      const cap = router.capabilities(d);
      if (!cap.available || (images && !cap.vision)) continue;
      // Cada modelo tem no máximo 12 s, e nunca mais do que o tempo que ainda falta.
      const restante = TEMPO_TOTAL_MS - decorrido;
      const limite = Math.min(TEMPO_MODELO_MS, restante);
      const out = await Promise.race([router.chat(d, { system, messages: mensagens, maxTokens: clone ? 400 : espelho ? 700 : raiox ? 1400 : carteira ? 1400 : aparelho || ajuste || dia ? 900 : dieta ? 3500 : importar || ficha ? 2500 : sincera || produto ? 1600 : images ? 1200 : receita ? 2000 : 700, ...(conversa ? { temperature: 0.85 } : {}), ...(images ? { images } : {}) }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), limite))]);
      if (out && out.text) return resposta(event, 200, { reply: out.text, role, model: d.model });
    } catch { /* tenta o próximo modelo */ }
  }
  return resposta(event, 503, { error: 'A equipe está indisponível agora. Tente de novo em alguns minutos.' });
};
