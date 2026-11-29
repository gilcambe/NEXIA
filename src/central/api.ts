import { api } from '@/services/api';

/**
 * Consulta o uso das APIs (limites gratuitos).
 * @returns {Promise<{data: any, error?: string}>}
 */
export async function getUsage() {
  try {
    // Reutiliza api.usage() de @/services/api
    const data = await api.usage();
    return { data };
  } catch (err) {
    console.error('Erro ao buscar uso na api.usage():', err);
    return { error: 'Falha ao buscar dados', data: null };
  }
}
