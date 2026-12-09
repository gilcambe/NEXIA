// Dias em que a pessoa treinou, guardados no aparelho (faixa da semana na Hoje, redesign 2).
// Não lê o banco (poupa a cota grátis): cada treino salvo marca o dia aqui.
const chave = (uid: string) => `bc_dias_treino_${uid}`;
export const diaLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function diasTreinados(uid: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(chave(uid)) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch { return []; }
}

export function marcarDiaTreino(uid: string, d = new Date()) {
  const dia = diaLocal(d);
  const lista = diasTreinados(uid).filter((x) => x !== dia);
  try { localStorage.setItem(chave(uid), JSON.stringify([dia, ...lista].slice(0, 60))); } catch { /* sem espaço: segue */ }
}

// Os 7 dias da semana atual (segunda a domingo), com "feito" e "hoje".
export function semanaAtual(uid: string, hoje = new Date()) {
  const feitos = new Set(diasTreinados(uid));
  const seg = new Date(hoje);
  seg.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(seg);
    d.setDate(seg.getDate() + i);
    const iso = diaLocal(d);
    return { letra: 'STQQSSD'[i], num: d.getDate(), feito: feitos.has(iso), hoje: iso === diaLocal(hoje), futuro: d > hoje && iso !== diaLocal(hoje) };
  });
}
