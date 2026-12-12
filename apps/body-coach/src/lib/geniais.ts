// "Ideias geniais" (10/12/2026): previsão de desistência, chamada do coach, gêmeo digital, fantasma da corrida,
// coach no fone e desafio da cidade. Tudo puro (sem tela, sem rede) para dar para testar.
import type { LinhaAluno } from './coach/alunos';

// ---------- 10. Previsão de desistência (coach) ----------
export interface Risco { nivel: 'alto' | 'medio' | 'baixo'; pontos: number; motivos: string[] }
// Sinais do check-in e dos hábitos (12/12/2026, vêm de coach_hoje): avisam antes de o aluno parar de treinar.
export function riscoDesistir(a: LinhaAluno, cobra = true, s?: { notasBaixas?: string[]; dor?: boolean; habitos7?: number }): Risco {
  let pontos = 0;
  const motivos: string[] = [];
  const d = a.diasSemTreinar;
  if (d == null) { pontos += 35; motivos.push('nunca treinou pelo app'); }
  else if (d >= 7) { pontos += 45; motivos.push(`${d} dias sem treinar`); }
  else if (d >= 3) { pontos += 25; motivos.push(`${d} dias sem treinar`); }
  if (a.treinosSemana === 0) { pontos += 15; motivos.push('nenhum treino na semana'); }
  else if (a.treinosSemana === 1) pontos += 8;
  if (a.refeicoesHoje === 0) pontos += 7;
  if (!a.temFicha) { pontos += 10; motivos.push('sem ficha'); }
  if (cobra && a.vinculo !== 'parceiro' && !a.pago && !a.avisou) { pontos += 15; motivos.push('mensalidade em aberto'); }
  if (s?.notasBaixas?.length) { pontos += s.notasBaixas.length >= 2 ? 20 : 12; motivos.push('check-in com notas baixas'); }
  if (s?.dor) { pontos += 8; motivos.push('relatou dor no check-in'); }
  if (typeof s?.habitos7 === 'number' && s.habitos7 < 30) { pontos += 12; motivos.push(`hábitos em ${s.habitos7}% na semana`); }
  if (a.treinouHoje) pontos = Math.max(0, pontos - 30);
  pontos = Math.min(100, pontos);
  return { nivel: pontos >= 55 ? 'alto' : pontos >= 30 ? 'medio' : 'baixo', pontos, motivos };
}

// ---------- 2. Chamada do coach (recado de voz quando o aluno some) ----------
export function deveLigar(dias: number | null, jaLigouHoje: boolean): boolean {
  return !jaLigouHoje && dias != null && dias >= 3;
}
export function fraseChamada(nome: string, dias: number, coach?: string): string {
  const primeiro = (nome || '').trim().split(/\s+/)[0] || 'campeão';
  const quem = coach ? `Aqui é o recado de ${coach.split(/\s+/)[0]}` : 'Aqui é o Body Coach';
  const meio = dias >= 7
    ? `Faz ${dias} dias que você não treina. Sem culpa: recomeçar é o treino mais importante.`
    : `Faz ${dias} ${dias === 1 ? 'dia' : 'dias'} sem treino. Seu corpo já está sentindo falta.`;
  return `Oi, ${primeiro}! ${quem}. ${meio} Bora fazer só 20 minutos hoje? Já deixei um treino rápido pronto pra você.`;
}

// ---------- 1. Gêmeo digital: "e se eu...?" ----------
export interface Habitos { sonoH: number; treinosSemana: number; deficitKcal: number; semAcucar: boolean; passos: number }
export interface BaseGemeo { kg: number; gordura: number | null; sexo: 'M' | 'F' }
export interface Simulacao { kg: number; gordura: number | null; massaMagraKg: number; energia: 'baixa' | 'ok' | 'alta'; textos: string[] }
const r1 = (n: number) => Math.round(n * 10) / 10;
export function simularGemeo(b: BaseGemeo, h: Habitos, semanas: number): Simulacao {
  // Calorias: déficit escolhido + açúcar cortado (~150 kcal) + passos acima de 5 mil (~0,04 kcal/passo) + treinos (~250 kcal cada).
  const kcalDia = h.deficitKcal + (h.semAcucar ? 150 : 0) + Math.max(0, h.passos - 5000) * 0.04 + (h.treinosSemana * 250) / 7;
  // Sono curto: o corpo perde mais músculo e menos gordura (estudos mostram ~20-50% a mais de perda de massa magra).
  const sonoRuim = h.sonoH < 7;
  const fracGordura = Math.min(0.95, (h.treinosSemana >= 3 ? 0.85 : h.treinosSemana >= 1 ? 0.75 : 0.65) - (sonoRuim ? 0.2 : 0));
  const kgPerdidos = (kcalDia * 7 * semanas) / 7700;
  const ganhoMusculo = h.treinosSemana >= 3 && !sonoRuim ? 0.08 * semanas * (h.deficitKcal > 500 ? 0.5 : 1) : 0;
  const perdaGordura = kgPerdidos * fracGordura;
  const perdaMagra = kgPerdidos * (1 - fracGordura) - ganhoMusculo;
  const kg = r1(b.kg - kgPerdidos + ganhoMusculo);
  const gordKg0 = b.gordura != null ? (b.kg * b.gordura) / 100 : null;
  const gordura = gordKg0 != null ? r1(Math.max(b.sexo === 'F' ? 12 : 5, ((gordKg0 - perdaGordura) / Math.max(30, kg)) * 100)) : null;
  const energia: Simulacao['energia'] = sonoRuim || h.deficitKcal > 750 ? 'baixa' : h.treinosSemana >= 3 && h.sonoH >= 7.5 ? 'alta' : 'ok';
  const textos: string[] = [];
  if (sonoRuim) textos.push(`Dormindo ${String(h.sonoH).replace('.', ',')} h, parte do peso que sai é músculo. Dormir 7 h ou mais protege a sua massa magra.`);
  if (h.semAcucar) textos.push(`Sem açúcar: ~${r1((150 * 7 * semanas) / 7700).toString().replace('.', ',')} kg a menos só disso em ${semanas} semanas.`);
  if (h.deficitKcal > 750) textos.push('Déficit muito alto: fome e cansaço sobem e fica difícil manter. Algo entre 300 e 500 kcal é mais sustentável.');
  if (h.treinosSemana >= 3 && !sonoRuim) textos.push(`Treinando ${h.treinosSemana}x, você ganha ~${r1(ganhoMusculo).toString().replace('.', ',')} kg de músculo no período.`);
  if (h.treinosSemana === 0) textos.push('Sem treino, o corpo emagrece "murcho": perde músculo junto com a gordura.');
  return { kg, gordura, massaMagraKg: r1(-perdaMagra), energia, textos };
}

// ---------- 3. Fantasma da corrida: você contra o seu melhor ----------
export interface CardioFeito { tipo?: string; minutos?: number; km?: number }
// Melhor ritmo (segundos por km) do mesmo tipo, em percursos de pelo menos 1 km.
export function melhorRitmo(treinos: { cardio?: CardioFeito[] }[], tipo: string): number | null {
  let melhor: number | null = null;
  for (const t of treinos) for (const c of t.cardio ?? []) {
    if ((c.tipo || '').toLowerCase() !== tipo.toLowerCase() || !c.km || c.km < 1 || !c.minutos) continue;
    const s = (c.minutos * 60) / c.km;
    if (s >= 150 && s <= 1500 && (melhor == null || s < melhor)) melhor = s;
  }
  return melhor;
}
// Metros à frente (+) ou atrás (−) do fantasma que corre no seu melhor ritmo.
export function vantagemFantasma(kmAtual: number, seg: number, ritmoSegKm: number): number {
  return Math.round((kmAtual - seg / ritmoSegKm) * 1000);
}

// ---------- 9. Coach no fone: o que falar a cada km ----------
const minSeg = (s: number) => { const m = Math.floor(s / 60), r = Math.round(s % 60); return r ? `${m} minutos e ${r} segundos` : `${m} minutos`; };
export function fraseKm(km: number, ritmoSegKm: number, opc: { fc?: number | null; fcMax?: number | null; fantasmaM?: number | null } = {}): string {
  const partes = [`${km} quilômetro${km > 1 ? 's' : ''}. Ritmo de ${minSeg(ritmoSegKm)} por quilômetro.`];
  if (opc.fc && opc.fcMax) {
    const z = opc.fc / opc.fcMax;
    partes.push(z > 0.9 ? 'Batimento muito alto: diminua um pouco.' : z < 0.65 ? 'Batimento tranquilo: dá para acelerar.' : 'Batimento na zona boa. Mantém.');
  }
  if (opc.fantasmaM != null) partes.push(opc.fantasmaM >= 0 ? `Você está ${opc.fantasmaM} metros à frente do seu recorde!` : `O seu recorde está ${-opc.fantasmaM} metros à frente. Bora buscar!`);
  else partes.push(['Boa! Constância é tudo.', 'Respira fundo e solta os ombros.', 'Você é mais forte do que pensa.'][km % 3]);
  return partes.join(' ');
}

// ---------- 8. Desafio da cidade ----------
export const normalizarCidade = (c: string) => (c || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
export const mesDe = (d = new Date()) => d.toISOString().slice(0, 7);
