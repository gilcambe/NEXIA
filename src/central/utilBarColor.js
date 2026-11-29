/**
 * Determina a cor da barra com base no percentual de uso.
 * Amarelo > 70%, Vermelho > 90%.
 * @param {number} percent - percentual de uso do limite grátis (0 a 100).
 * Limites: amarelo acima de 70%, vermelho acima de 90% (dados da matriz).
 * @returns {string} classe tailwind para cor de fundo
 */
export function utilBarColor(percent) {
  const p = Number(percent) || 0;
  if (p > 90) return 'bg-red-600';
  if (p > 70) return 'bg-amber-500';
  return 'bg-emerald-500';
}
