/**
 * Acesso compacto à API da Central.
 * getUsage (parte 2): consulta /api/usage e devolve o uso e o limite grátis
 * de cada provedor de IA (dados da matriz).
 */
const BASE = import.meta.env.VITE_API_URL || '/api';

async function getUsage() {
  try {
    const resp = await fetch(`${BASE}/usage`);
    if (!resp.ok) {
      return { error: `HTTP ${resp.status}`, data: null };
    }
    const data = await resp.json();
    return { error: null, data };
  } catch (e) {
    return { error: e.message || 'erro', data: null };
  }
}

export { getUsage };
