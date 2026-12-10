// Idade do corpo: estimativa simples (não é diagnóstico) a partir de gordura, cintura, batimento em repouso,
// sono e treinos por semana. Mostra também quanto cada hábito "rejuvenesce". Puro.
export interface DadosIdade {
  idade: number; sexo: 'M' | 'F';
  gordura?: number | null; // %
  cinturaCm?: number | null; alturaCm?: number | null;
  fcRepouso?: number | null; // bpm
  sonoH?: number | null; // média
  treinosSemana?: number | null;
}
export interface Alavanca { id: string; texto: string; anos: number }
export interface IdadeCorpo { idade: number; diferenca: number; alavancas: Alavanca[]; usados: number }

const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function idadeDoCorpo(d: DadosIdade): IdadeCorpo {
  const partes: { id: string; anos: number; texto: (a: number) => string }[] = [];
  let usados = 0;
  if (d.gordura != null) {
    usados++;
    const ideal = d.sexo === 'F' ? 24 : 16;
    const anos = lim((d.gordura - ideal) * (d.gordura > ideal ? 0.45 : 0.2), -3, 8);
    partes.push({ id: 'gordura', anos, texto: (a) => `Baixar a gordura para ${ideal}% tira ~${a} anos` });
  }
  if (d.cinturaCm && d.alturaCm) {
    usados++;
    const r = d.cinturaCm / d.alturaCm;
    const anos = lim((r - 0.5) * 40, -2, 5);
    partes.push({ id: 'cintura', anos, texto: (a) => `Cintura abaixo de ${Math.round(d.alturaCm! / 2)} cm tira ~${a} anos` });
  }
  if (d.fcRepouso) {
    usados++;
    const anos = lim((d.fcRepouso - 62) * 0.22, -3, 5);
    partes.push({ id: 'fc', anos, texto: (a) => `Mais cardio (batimento em repouso abaixo de 60) tira ~${a} anos` });
  }
  if (d.sonoH) {
    usados++;
    const anos = d.sonoH < 7 ? lim((7 - d.sonoH) * 1.2, 0, 4) : -0.5;
    partes.push({ id: 'sono', anos, texto: (a) => `Dormir 7 h ou mais tira ~${a} anos` });
  }
  if (d.treinosSemana != null) {
    usados++;
    const anos = lim(2 - d.treinosSemana * 1.1, -4, 2);
    partes.push({ id: 'treino', anos, texto: (a) => `Treinar 4 vezes por semana tira ~${a} anos` });
  }
  const soma = lim(partes.reduce((s, p) => s + p.anos, 0), -15, 15);
  const idade = Math.round(lim(d.idade + soma, 16, 100));
  const alavancas = partes
    .map((p) => {
      // Quanto melhora chegando na meta: treino = sair de agora para 4×/semana; o resto = zerar o que está acima do ideal.
      const ganho = Math.round((p.id === 'treino' ? p.anos - lim(2 - 4 * 1.1, -4, 2) : Math.max(0, p.anos)) * 10) / 10;
      return { id: p.id, anos: ganho, texto: p.texto(ganho) };
    })
    .filter((a) => a.anos >= 0.5)
    .sort((a, b) => b.anos - a.anos)
    .slice(0, 3);
  return { idade, diferenca: idade - d.idade, alavancas, usados };
}

// Gordura estimada pelo IMC (Deurenberg) quando não há avaliação.
export const gorduraPeloImc = (kg: number, alturaCm: number, idade: number, sexo: 'M' | 'F') =>
  Math.round((1.2 * (kg / (alturaCm / 100) ** 2) + 0.23 * idade - 10.8 * (sexo === 'M' ? 1 : 0) - 5.4) * 10) / 10;
