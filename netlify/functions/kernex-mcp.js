'use strict';

// Conector MCP da KERNEX: porta única para assistentes de IA (Meta Muse, Claude, ChatGPT)
// usarem os apps da KERNEX em nome do usuário.
// Suporta Streamable HTTP (JSON-RPC 2.0) e OAuth 2.1 com PKCE e registro dinâmico de clientes.

const crypto = require('crypto');
const { makeHeaders, verifyBearerToken } = require('./middleware');
const prumo = require('./prumo');
const bodyCoachChat = require('./body-coach-chat');
const { db: getDb } = require('./firebase-init');

const ISSUER = 'https://cortex.kernex.com.br';
const MCP_PATH = '/mcp';

const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const novoToken = () => crypto.randomBytes(32).toString('base64url');
const responder = (event, status, corpo, extraHeaders = {}) => ({
  statusCode: status,
  headers: { ...makeHeaders(event), 'content-type': 'application/json', ...extraHeaders },
  body: JSON.stringify(corpo),
});

const TOOLS = [
  {
    name: 'finance_resumo_mes',
    description: 'Resumo financeiro do mês (gastos totais, parcelas e divisões por categoria).',
    inputSchema: {
      type: 'object',
      properties: {
        mes: { type: 'string', description: 'Mês no formato AAAA-MM (ex: 2026-12). Se omitido, usa o mês atual.' },
      },
    },
  },
  {
    name: 'finance_gastos',
    description: 'Lista os gastos e lançamentos de um mês, opcionalmente filtrados por categoria.',
    inputSchema: {
      type: 'object',
      properties: {
        mes: { type: 'string', description: 'Mês no formato AAAA-MM.' },
        categoria: { type: 'string', description: 'Categoria do gasto (ex: mercado, transporte, casa, etc).' },
      },
    },
  },
  {
    name: 'finance_lancar_gasto',
    description: 'Registra um novo gasto no cartão ou conta com aviso para conferência.',
    inputSchema: {
      type: 'object',
      properties: {
        valor: { type: 'number', description: 'Valor em reais do gasto.' },
        descricao: { type: 'string', description: 'Descrição da compra ou despesa.' },
        categoria: { type: 'string', description: 'Categoria (mercado, casa, transporte, refeicao, outros).' },
        data: { type: 'string', description: 'Data da compra no formato AAAA-MM-DD.' },
        cartao_id: { type: 'string', description: 'ID do cartão (opcional).' },
      },
      required: ['valor', 'descricao'],
    },
  },
  {
    name: 'finance_contas_a_vencer',
    description: 'Lista contas, avisos e lembretes a vencer nos próximos dias.',
    inputSchema: {
      type: 'object',
      properties: {
        dias: { type: 'number', description: 'Número de dias à frente (padrão 7).' },
      },
    },
  },
  {
    name: 'finance_carteira',
    description: 'Lista todos os investimentos e ativos da carteira com saldos atualizados.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'bodycoach_resumo',
    description: 'Resumo semanal de treinos, evolução de peso e prontidão no Body Coach.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'bodycoach_treino_feito',
    description: 'Registra um treino concluído no Body Coach (tempo, gasto calórico e título).',
    inputSchema: {
      type: 'object',
      properties: {
        minutos: { type: 'number', description: 'Duração em minutos do treino.' },
        kcal: { type: 'number', description: 'Calorias gastas estimadas.' },
        titulo: { type: 'string', description: 'Título ou identificação do treino.' },
        feitoEm: { type: 'number', description: 'Timestamp em ms de quando foi realizado.' },
      },
      required: ['minutos'],
    },
  },
  {
    name: 'bodycoach_evolucao',
    description: 'Informações de evolução corporal, metas, avaliação e coach vinculado.',
    inputSchema: { type: 'object', properties: {} },
  },
];

async function obterUsuarioToken(token, db) {
  if (!token || !db) return null;
  const hash = hashToken(token);
  const snap = await db.collection('mcp_tokens').doc(hash).get().catch(() => null);
  const data = snap && snap.data ? snap.data() : null;
  if (!data || data.revogado || Date.now() > Number(data.expira)) return null;
  return data;
}

async function executarFerramenta(nome, args, uid, db) {
  const params = args || {};
  try {
    switch (nome) {
      case 'finance_resumo_mes': {
        const [st, res] = await prumo.agir(uid, { acao: 'gasto_listar', mes: params.mes }, { origem: 'mcp' });
        if (st >= 400) return { erro: res && res.error ? res.error : 'Erro ao obter resumo de gastos.' };
        return { mes: res.mes, total: res.total, por_categoria: res.por_categoria, por_cartao: res.por_cartao };
      }
      case 'finance_gastos': {
        const [st, res] = await prumo.agir(uid, { acao: 'gasto_listar', mes: params.mes }, { origem: 'mcp' });
        if (st >= 400) return { erro: res && res.error ? res.error : 'Erro ao listar gastos.' };
        let gastos = res.gastos || [];
        if (params.categoria) {
          gastos = gastos.filter((g) => String(g.categoria).toLowerCase() === String(params.categoria).toLowerCase());
        }
        return { mes: res.mes, total: res.total, gastos };
      }
      case 'finance_lancar_gasto': {
        let cartaoId = params.cartao_id;
        if (!cartaoId) {
          const [stCartoes, resCartoes] = await prumo.agir(uid, { acao: 'cartao_listar' }, { origem: 'mcp' });
          if (stCartoes === 200 && Array.isArray(resCartoes.cartoes) && resCartoes.cartoes.length > 0) {
            cartaoId = resCartoes.cartoes[0].id;
          } else {
            cartaoId = 'padrao';
          }
        }
        const payload = {
          acao: 'gasto_salvar',
          cartao_id: cartaoId,
          descricao: params.descricao,
          valor: params.valor,
          categoria: params.categoria || 'outros',
          data: params.data || new Date().toISOString().slice(0, 10),
          conferir: true,
        };
        const [st, res] = await prumo.agir(uid, payload, { origem: 'mcp' });
        if (st >= 400) return { erro: res && res.error ? res.error : 'Não foi possível lançar o gasto.' };
        return { ok: true, id: res.id, mensagem: 'Gasto registrado (marcado para conferência).' };
      }
      case 'finance_contas_a_vencer': {
        const [st, res] = await prumo.agir(uid, { acao: 'avisos' }, { origem: 'mcp' });
        if (st >= 400) return { erro: res && res.error ? res.error : 'Erro ao buscar avisos.' };
        return { avisos: res.avisos || [] };
      }
      case 'finance_carteira': {
        const [st, res] = await prumo.agir(uid, { acao: 'carteira_listar' }, { origem: 'mcp' });
        if (st >= 400) return { erro: res && res.error ? res.error : 'Erro ao consultar carteira.' };
        return { itens: res.itens || [] };
      }
      case 'bodycoach_resumo': {
        const [st, res] = await bodyCoachChat.executar({ acao: 'resumo', com: uid }, uid, db, { origem: 'mcp' });
        if (st === 402 || (res && res.bloqueado)) {
          return { mensagem: 'O período do Body Coach está expirado ou bloqueado para este usuário.' };
        }
        if (st >= 400) return { erro: res && res.error ? res.error : 'Não foi possível carregar o resumo.' };
        return res;
      }
      case 'bodycoach_treino_feito': {
        const payload = {
          acao: 'treino_feito',
          minutos: params.minutos,
          kcal: params.kcal || 0,
          titulo: params.titulo || 'Treino via MCP',
          feitoEm: params.feitoEm || Date.now(),
        };
        const [st, res] = await bodyCoachChat.executar(payload, uid, db, { origem: 'mcp' });
        if (st === 402 || (res && res.bloqueado)) {
          return { mensagem: 'Período grátis do Body Coach encerrado.' };
        }
        if (st >= 400) return { erro: res && res.error ? res.error : 'Erro ao registrar treino.' };
        return { ok: true, semana: res.semana };
      }
      case 'bodycoach_evolucao': {
        const [st, res] = await bodyCoachChat.executar({ acao: 'evolucao_info' }, uid, db, { origem: 'mcp' });
        if (st === 402 || (res && res.bloqueado)) {
          return { mensagem: 'Acesso ao Body Coach bloqueado por falta de assinatura.' };
        }
        if (st >= 400) return { erro: res && res.error ? res.error : 'Erro ao consultar evolução.' };
        return res;
      }
      default:
        return { erro: `Ferramenta desconhecida: ${nome}` };
    }
  } catch (e) {
    return { erro: String((e && e.message) || e).slice(0, 100) };
  }
}

async function processarRpc(req, uid, db) {
  const { id, method, params } = req || {};
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'kernex-mcp', version: '1.0.0' },
      },
    };
  }
  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  }
  if (method === 'tools/call') {
    const nome = params && params.name;
    const args = (params && params.arguments) || {};
    const resultado = await executarFerramenta(nome, args, uid, db);
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text: typeof resultado === 'string' ? resultado : JSON.stringify(resultado) }],
      },
    };
  }
  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }
  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Método não suportado: ${method}` },
  };
}

exports.handler = async (event) => {
  const method = String(event.httpMethod || '').toUpperCase();
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: makeHeaders(event), body: '' };
  }

  const path = String(event.path || '').toLowerCase();
  const db = getDb ? getDb() : null;

  // 1. Descoberta OAuth 2.1
  if (path.endsWith('/.well-known/oauth-authorization-server')) {
    return responder(event, 200, {
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/mcp/authorize`,
      token_endpoint: `${ISSUER}/mcp/token`,
      registration_endpoint: `${ISSUER}/mcp/register`,
      revocation_endpoint: `${ISSUER}/mcp/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256', 'plain'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
      scopes_supported: ['finance', 'bodycoach'],
    });
  }

  if (path.endsWith('/.well-known/oauth-protected-resource')) {
    return responder(event, 200, {
      resource: `${ISSUER}${MCP_PATH}`,
      authorization_servers: [ISSUER],
      scopes_supported: ['finance', 'bodycoach'],
    });
  }

  // 2. Registro dinâmico de cliente (RFC 7591)
  if (path.endsWith('/mcp/register') && method === 'POST') {
    let body = {};
    try { body = JSON.parse(event.body || '{}'); } catch { /* ignore */ }
    const clientId = 'kx_' + crypto.randomBytes(12).toString('hex');
    const clientSecret = crypto.randomBytes(24).toString('base64url');
    const clientData = {
      client_id: clientId,
      client_secret_hash: hashToken(clientSecret),
      client_name: String(body.client_name || 'IA Assistant').slice(0, 100),
      redirect_uris: Array.isArray(body.redirect_uris) ? body.redirect_uris : [],
      criado_em: Date.now(),
    };
    if (db) await db.collection('mcp_clients').doc(clientId).set(clientData);
    return responder(event, 201, {
      client_id: clientId,
      client_secret: clientSecret,
      client_name: clientData.client_name,
      redirect_uris: clientData.redirect_uris,
    });
  }

  // 3. Autorização (/mcp/authorize)
  if (path.endsWith('/mcp/authorize')) {
    const qs = event.queryStringParameters || {};
    const clientId = qs.client_id;
    const redirectUri = qs.redirect_uri;
    const state = qs.state || '';
    const codeChallenge = qs.code_challenge || '';
    const codeChallengeMethod = qs.code_challenge_method || 'S256';

    const auth = await verifyBearerToken(event);
    if (!auth || !auth.ok) {
      if (method === 'GET') {
        const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Autorização KERNEX</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:sans-serif;padding:24px;text-align:center;"><h2>Entrar na KERNEX</h2><p>Faça login com a sua conta KERNEX para autorizar este aplicativo.</p></body></html>`;
        return { statusCode: 200, headers: { ...makeHeaders(event), 'content-type': 'text/html; charset=utf-8' }, body: html };
      }
      return responder(event, 401, { error: 'Faça login com sua conta KERNEX.' });
    }

    if (!redirectUri) return responder(event, 400, { error: 'redirect_uri é obrigatório.' });

    const code = 'code_' + crypto.randomBytes(24).toString('base64url');
    if (db) {
      await db.collection('mcp_codes').doc(code).set({
        code,
        uid: auth.uid,
        client_id: clientId || '',
        redirect_uri: redirectUri,
        code_challenge: codeChallenge,
        code_challenge_method: codeChallengeMethod,
        expira: Date.now() + 10 * 60 * 1000,
      });
    }

    const sep = redirectUri.includes('?') ? '&' : '?';
    const loc = `${redirectUri}${sep}code=${encodeURIComponent(code)}${state ? `&state=${encodeURIComponent(state)}` : ''}`;
    return { statusCode: 302, headers: { ...makeHeaders(event), Location: loc }, body: '' };
  }

  // 4. Token (/mcp/token)
  if (path.endsWith('/mcp/token') && method === 'POST') {
    let body = {};
    try { body = typeof event.body === 'string' && event.body.startsWith('{') ? JSON.parse(event.body) : Object.fromEntries(new URLSearchParams(event.body)); } catch { /* ignore */ }

    const grantType = body.grant_type;
    if (grantType === 'authorization_code') {
      const code = String(body.code || '');
      const verifier = String(body.code_verifier || '');
      if (!code || !db) return responder(event, 400, { error: 'Código inválido.' });

      const snap = await db.collection('mcp_codes').doc(code).get().catch(() => null);
      const codeData = snap && snap.data ? snap.data() : null;
      if (!codeData || Date.now() > Number(codeData.expira)) {
        return responder(event, 400, { error: 'Código expirado ou inválido.' });
      }

      if (codeData.code_challenge) {
        let calculado = verifier;
        if (codeData.code_challenge_method === 'S256') {
          calculado = crypto.createHash('sha256').update(verifier).digest('base64url');
        }
        if (calculado !== codeData.code_challenge) {
          return responder(event, 400, { error: 'PKCE verification failed.' });
        }
      }

      await db.collection('mcp_codes').doc(code).delete().catch(() => {});

      const accessToken = novoToken();
      const refreshToken = novoToken();
      const agora = Date.now();
      const tokenDoc = {
        uid: codeData.uid,
        client_id: codeData.client_id,
        expira: agora + 3600 * 1000,
        criado_em: agora,
      };
      const refreshDoc = {
        uid: codeData.uid,
        client_id: codeData.client_id,
        expira: agora + 30 * 86400 * 1000,
        criado_em: agora,
      };

      await db.collection('mcp_tokens').doc(hashToken(accessToken)).set(tokenDoc);
      await db.collection('mcp_tokens').doc(hashToken(refreshToken)).set(refreshDoc);

      return responder(event, 200, {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: refreshToken,
        scope: 'finance bodycoach',
      });
    }

    if (grantType === 'refresh_token') {
      const rt = String(body.refresh_token || '');
      if (!rt || !db) return responder(event, 400, { error: 'Refresh token obrigatório.' });
      const snap = await db.collection('mcp_tokens').doc(hashToken(rt)).get().catch(() => null);
      const data = snap && snap.data ? snap.data() : null;
      if (!data || data.revogado || Date.now() > Number(data.expira)) {
        return responder(event, 400, { error: 'Refresh token inválido ou expirado.' });
      }

      const newAccess = novoToken();
      const agora = Date.now();
      await db.collection('mcp_tokens').doc(hashToken(newAccess)).set({
        uid: data.uid,
        client_id: data.client_id,
        expira: agora + 3600 * 1000,
        criado_em: agora,
      });

      return responder(event, 200, {
        access_token: newAccess,
        token_type: 'Bearer',
        expires_in: 3600,
      });
    }

    return responder(event, 400, { error: 'grant_type não suportado.' });
  }

  // 5. Revogação de token (/mcp/revoke)
  if (path.endsWith('/mcp/revoke') && method === 'POST') {
    let body = {};
    try { body = typeof event.body === 'string' && event.body.startsWith('{') ? JSON.parse(event.body) : Object.fromEntries(new URLSearchParams(event.body)); } catch { /* ignore */ }
    const token = String(body.token || '');
    if (token && db) {
      await db.collection('mcp_tokens').doc(hashToken(token)).set({ revogado: true }, { merge: true }).catch(() => {});
    }
    return responder(event, 200, { ok: true });
  }

  // 6. Transporte Streamable HTTP MCP (POST /mcp)
  if (method === 'POST') {
    const authHeader = event.headers && (event.headers.authorization || event.headers.Authorization);
    const token = authHeader && /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1];
    let tokenData = null;

    if (token) {
      tokenData = await obterUsuarioToken(token, db);
    }
    // Fallback: se o usuário estiver com token JWT padrão da KERNEX (Firebase Auth)
    if (!tokenData) {
      const auth = await verifyBearerToken(event);
      if (auth && auth.ok) tokenData = { uid: auth.uid };
    }

    if (!tokenData) {
      return responder(
        event,
        401,
        { error: 'Não autorizado.' },
        { 'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${ISSUER}/.well-known/oauth-protected-resource"` }
      );
    }

    let rpcReq;
    try {
      rpcReq = JSON.parse(event.body || '{}');
    } catch {
      return responder(event, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }

    const rpcRes = await processarRpc(rpcReq, tokenData.uid, db);
    return responder(event, 200, rpcRes);
  }

  return responder(event, 404, { error: 'Rota não encontrada no conector MCP.' });
};
