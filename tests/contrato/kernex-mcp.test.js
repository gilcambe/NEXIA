'use strict';
// #4430 (dono 05/12/2026): conector MCP da KERNEX. Testa o login OAuth (registro, PKCE, troca e renovação),
// que cada token só vê os dados do próprio dono, o lançamento pelo Finance com auditoria "mcp" e o Body Coach bloqueado.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mcp = require('../../netlify/functions/kernex-mcp.js');
const prumo = require('../../netlify/functions/prumo.js');

// Banco em memória com o jeito do Firestore (coleções aninhadas, where, orderBy, limit).
function bancoFalso() {
  const docs = new Map();
  const snapDoc = (path) => ({ id: path.split('/').pop(), exists: docs.has(path), data: () => (docs.has(path) ? JSON.parse(JSON.stringify(docs.get(path))) : undefined), ref: refDoc(path) });
  function refDoc(path) {
    return {
      id: path.split('/').pop(), path,
      get: async () => snapDoc(path),
      set: async (v) => { docs.set(path, JSON.parse(JSON.stringify(v))); },
      delete: async () => { docs.delete(path); },
      collection: (n) => refCol(path + '/' + n),
    };
  }
  function refCol(path, filtros = [], ordem = null, lim = 0) {
    const consulta = {
      doc: (id) => refDoc(path + '/' + (id || crypto.randomBytes(6).toString('hex'))),
      where: (c, op, v) => refCol(path, [...filtros, [c, v]], ordem, lim),
      orderBy: (c, dir = 'asc') => refCol(path, filtros, [c, dir], lim),
      limit: (n) => refCol(path, filtros, ordem, n),
      get: async () => {
        let lista = [...docs.keys()].filter((k) => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).map(snapDoc);
        lista = lista.filter((d) => filtros.every(([c, v]) => d.data()[c] === v));
        if (ordem) lista.sort((a, b) => (a.data()[ordem[0]] > b.data()[ordem[0]] ? 1 : -1) * (ordem[1] === 'desc' ? -1 : 1));
        if (lim) lista = lista.slice(0, lim);
        return { docs: lista, empty: !lista.length, size: lista.length };
      },
    };
    return consulta;
  }
  return { collection: (n) => refCol(n), _docs: docs };
}

const db = bancoFalso();
let agora = Date.parse('2026-12-05T15:00:00Z');
mcp.deps.db = () => db;
mcp.deps.agora = () => agora;
mcp.deps.verificar = async (t) => (t === 'firebase-A' ? { ok: true, uid: 'uidA' } : t === 'firebase-B' ? { ok: true, uid: 'uidB' } : { ok: false });
mcp.deps.bcBloqueado = async (_db, uid) => uid === 'uidB';
prumo.deps.db = () => db;
prumo.deps.agora = () => new Date(agora);

const HOST = { host: 'cortex.kernex.com.br' };
const chamar = (httpMethod, path, { body, headers = {}, qs } = {}) => mcp.handler({ httpMethod, path, headers: { ...HOST, ...headers }, queryStringParameters: qs || {}, body: body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body)) });
const b64url = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function conectar(firebaseToken) {
  const reg = await chamar('POST', '/mcp/register', { body: { client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] } });
  assert.equal(reg.statusCode, 201);
  const { client_id } = JSON.parse(reg.body);
  const verifier = b64url(crypto.randomBytes(40));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const redirect_uri = 'https://claude.ai/api/mcp/auth_callback';
  const pag = await chamar('GET', '/mcp/authorize', { qs: { response_type: 'code', client_id, redirect_uri, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz' } });
  assert.equal(pag.statusCode, 200);
  assert.match(pag.body, /Permitir que <b>Claude<\/b>/);
  const aut = await chamar('POST', '/mcp/authorize', { body: { id_token: firebaseToken, permitir: true, client_id, redirect_uri, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz' } });
  assert.equal(aut.statusCode, 200);
  const volta = new URL(JSON.parse(aut.body).redirect);
  assert.equal(volta.searchParams.get('state'), 'xyz');
  const code = volta.searchParams.get('code');
  const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri, client_id, code_verifier: verifier }).toString();
  const tok = await chamar('POST', '/mcp/token', { body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(tok.statusCode, 200, tok.body);
  // o mesmo código não vale duas vezes
  const de_novo = await chamar('POST', '/mcp/token', { body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(JSON.parse(de_novo.body).error, 'invalid_grant');
  return { ...JSON.parse(tok.body), client_id };
}

const rpc = (token, method, params, id = 1) => chamar('POST', '/mcp', { body: { jsonrpc: '2.0', id, method, params }, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' } });
const ferramenta = async (token, name, args = {}) => JSON.parse((await rpc(token, 'tools/call', { name, arguments: args })).body).result;

test('metadados OAuth e 401 com o endereço do login', async () => {
  const m = JSON.parse((await chamar('GET', '/.well-known/oauth-authorization-server')).body);
  assert.equal(m.token_endpoint, 'https://cortex.kernex.com.br/mcp/token');
  assert.deepEqual(m.code_challenge_methods_supported, ['S256']);
  const r = JSON.parse((await chamar('GET', '/.well-known/oauth-protected-resource/mcp')).body);
  assert.equal(r.resource, 'https://cortex.kernex.com.br/mcp');
  const sem = await chamar('POST', '/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
  assert.equal(sem.statusCode, 401);
  assert.match(sem.headers['WWW-Authenticate'], /resource_metadata="https:\/\/cortex\.kernex\.com\.br\/\.well-known\/oauth-protected-resource"/);
});

test('sem login no Firebase não sai código; PKCE errado não vira token; redirect http de fora é recusado', async () => {
  const ruim = await chamar('POST', '/mcp/register', { body: { redirect_uris: ['http://site-mau.com/cb'] } });
  assert.equal(ruim.statusCode, 400);
  const reg = JSON.parse((await chamar('POST', '/mcp/register', { body: { redirect_uris: ['https://chatgpt.com/cb'] } })).body);
  const verifier = b64url(crypto.randomBytes(40));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const base = { client_id: reg.client_id, redirect_uri: 'https://chatgpt.com/cb', code_challenge: challenge, code_challenge_method: 'S256' };
  const semLogin = await chamar('POST', '/mcp/authorize', { body: { ...base, permitir: true, id_token: 'falso' } });
  assert.equal(semLogin.statusCode, 401);
  const negou = JSON.parse((await chamar('POST', '/mcp/authorize', { body: { ...base, permitir: false, state: 's' } })).body);
  assert.equal(new URL(negou.redirect).searchParams.get('error'), 'access_denied');
  const ok = JSON.parse((await chamar('POST', '/mcp/authorize', { body: { ...base, permitir: true, id_token: 'firebase-A' } })).body);
  const code = new URL(ok.redirect).searchParams.get('code');
  const t = await chamar('POST', '/mcp/token', { body: { grant_type: 'authorization_code', code, redirect_uri: base.redirect_uri, client_id: base.client_id, code_verifier: b64url(crypto.randomBytes(40)) } });
  assert.equal(JSON.parse(t.body).error, 'invalid_grant');
});

test('Finance: A lança e vê o resumo; B não vê nada de A; auditoria com origem mcp; renovar troca o token', async () => {
  const A = await conectar('firebase-A');
  const B = await conectar('firebase-B');
  const ini = JSON.parse((await rpc(A.access_token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })).body);
  assert.equal(ini.result.serverInfo.name, 'kernex');
  const lista = JSON.parse((await rpc(A.access_token, 'tools/list')).body).result.tools.map((t) => t.name);
  assert.ok(lista.includes('finance_resumo_mes') && lista.includes('finance_lancar') && lista.includes('bodycoach_semana'));

  const g = await ferramenta(A.access_token, 'finance_lancar', { valor: 50, descricao: 'Farmácia São João', tipo: 'despesa', categoria: 'saude', data: '2026-12-04' });
  assert.equal(g.isError, false, JSON.stringify(g));
  assert.equal(g.structuredContent.gravado, true);
  await ferramenta(A.access_token, 'finance_lancar', { valor: 3000, descricao: 'Salário', tipo: 'receita', data: '2026-12-01' });

  const resA = (await ferramenta(A.access_token, 'finance_resumo_mes', { mes: '2026-12' })).structuredContent;
  assert.equal(resA.despesas, 50);
  assert.equal(resA.receitas, 3000);
  assert.equal(resA.saldo, 2950);
  assert.equal(resA.gastos_por_categoria.saude, 50);
  const lancA = (await ferramenta(A.access_token, 'finance_lancamentos', { mes: '2026-12', tipo: 'despesa' })).structuredContent;
  assert.equal(lancA.lancamentos[0].descricao, 'Farmácia São João');

  const resB = (await ferramenta(B.access_token, 'finance_resumo_mes', { mes: '2026-12' })).structuredContent;
  assert.equal(resB.despesas, 0);
  assert.equal(resB.lancamentos_no_mes, 0);

  const aud = [...db._docs.entries()].filter(([k]) => k.startsWith('prumo_users/uidA/auditoria/')).map(([, v]) => v);
  assert.ok(aud.some((x) => x.acao === 'doc_confirmar' && x.origem === 'mcp'), JSON.stringify(aud));

  const ruim = await ferramenta(A.access_token, 'finance_lancar', { valor: -5, descricao: 'x', tipo: 'despesa' });
  assert.equal(ruim.isError, true);

  // acesso vence em 1 hora; a renovação dá outro, e o token de renovação antigo não vale de novo
  agora += 3601 * 1000;
  assert.equal((await rpc(A.access_token, 'tools/list')).statusCode, 401);
  const r1 = await chamar('POST', '/mcp/token', { body: { grant_type: 'refresh_token', refresh_token: A.refresh_token, client_id: A.client_id } });
  assert.equal(r1.statusCode, 200);
  const r2 = await chamar('POST', '/mcp/token', { body: { grant_type: 'refresh_token', refresh_token: A.refresh_token, client_id: A.client_id } });
  assert.equal(JSON.parse(r2.body).error, 'invalid_grant');
  assert.equal((await rpc(JSON.parse(r1.body).access_token, 'tools/list')).statusCode, 200);
});

test('Body Coach: semana de quem tem acesso; bloqueado recebe aviso claro', async () => {
  await db.collection('bc_diretorio').doc('uidA').set({ papel: 'aluno', semana: { inicio: '2026-11-30', treinos: 3, minutos: 140, kcal: 900 } });
  await db.collection('bodycoach_users').doc('uidA').collection('workouts').doc('w1').set({ done_at: '2026-12-04T10:00:00Z', nome: 'Peito', foto_url: 'https://x/y.jpg' });
  const A = await conectar('firebase-A');
  const s = (await ferramenta(A.access_token, 'bodycoach_semana')).structuredContent;
  assert.equal(s.semana.treinos, 3);
  assert.equal(s.ultimos_treinos[0].nome, 'Peito');
  assert.equal(s.ultimos_treinos[0].foto_url, undefined);
  const B = await conectar('firebase-B');
  const b = await ferramenta(B.access_token, 'bodycoach_semana');
  assert.equal(b.isError, true);
  assert.match(b.content[0].text, /período grátis/);
});

test('Desligar assistentes (Perfil do Finance) apaga os tokens só de quem pediu', async () => {
  const A = await conectar('firebase-A');
  const B = await conectar('firebase-B');
  const [st, r] = await prumo.agir('uidA', { acao: 'mcp_desligar' });
  assert.equal(st, 200);
  assert.ok(r.desligados >= 2);
  assert.equal((await rpc(A.access_token, 'tools/list')).statusCode, 401);
  assert.equal((await rpc(B.access_token, 'tools/list')).statusCode, 200);
});

test('notificação JSON-RPC não tem resposta (202) e ferramenta desconhecida dá erro', async () => {
  const A = await conectar('firebase-A');
  const n = await chamar('POST', '/mcp', { body: { jsonrpc: '2.0', method: 'notifications/initialized' }, headers: { authorization: 'Bearer ' + A.access_token } });
  assert.equal(n.statusCode, 202);
  const d = JSON.parse((await rpc(A.access_token, 'tools/call', { name: 'apagar_tudo', arguments: {} })).body);
  assert.equal(d.error.code, -32602);
});

test('Meta Muse: ID do cliente fixo "kernex-muse" funciona com PKCE e só volta para domínio da Meta', async () => {
  const verifier = b64url(crypto.randomBytes(40));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const redirect_uri = 'https://www.muse.ai/oauth/callback';
  const base = { client_id: 'kernex-muse', redirect_uri, code_challenge: challenge, code_challenge_method: 'S256' };
  const pag = await chamar('GET', '/mcp/authorize', { qs: { ...base, response_type: 'code', state: 'm' } });
  assert.equal(pag.statusCode, 200);
  assert.match(pag.body, /Meta Muse/);
  const fora = await chamar('GET', '/mcp/authorize', { qs: { ...base, redirect_uri: 'https://muse.ai.site-mau.com/cb', response_type: 'code' } });
  assert.equal(fora.statusCode, 400);
  const ok = JSON.parse((await chamar('POST', '/mcp/authorize', { body: { ...base, permitir: true, id_token: 'firebase-A', state: 'm' } })).body);
  const code = new URL(ok.redirect).searchParams.get('code');
  const t = await chamar('POST', '/mcp/token', { body: { grant_type: 'authorization_code', code, redirect_uri, client_id: 'kernex-muse', code_verifier: verifier } });
  assert.equal(t.statusCode, 200, t.body);
  assert.equal((await rpc(JSON.parse(t.body).access_token, 'tools/list')).statusCode, 200);
});

test('token: ID do cliente no cabeçalho Basic (jeito do Muse) também vale', async () => {
  const verifier = b64url(crypto.randomBytes(40));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const redirect_uri = 'https://agent.meta.ai/oauth/callback';
  const ok = JSON.parse((await chamar('POST', '/mcp/authorize', { body: { client_id: 'kernex-muse', redirect_uri, code_challenge: challenge, code_challenge_method: 'S256', permitir: true, id_token: 'firebase-A' } })).body);
  const code = new URL(ok.redirect).searchParams.get('code');
  const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri, code_verifier: verifier }).toString();
  const t = await chamar('POST', '/mcp/token', { body: form, headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from('kernex-muse:').toString('base64') } });
  assert.equal(t.statusCode, 200, t.body);
});
