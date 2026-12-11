// B36 (compilado de 10/12/2026): previsão de resultado em 90 dias pela tendência real das medidas e o efeito de
// faltar 1 treino por semana. É ESTIMATIVA pela linha de tendência (regressão das últimas medidas), não promessa:
// o corpo não muda em linha reta. O efeito de faltar supõe que o ritmo acompanha a frequência de treino.

export interface Projecao { atual: number; em90: number; porSemana: number; seFaltar1: number | null; treinosSemana: number }

/** Treinos por semana: média das últimas 4 semanas completas (lista de datas ISO dos treinos feitos). */
export function treinosPorSemana(datas: string[], agora = new Date()): number {
  const fim = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const ini = fim - 28 * 86400000;
  const n = datas.filter((d) => { const t = new Date(d).getTime(); return t >= ini && t < fim; }).length;
  return Math.round((n / 4) * 10) / 10;
}

export function projetar90(atual: number | null | undefined, porSemana: number | null | undefined, treinosSemana: number): Projecao | null {
  if (atual == null || porSemana == null || !Number.isFinite(atual) || !Number.isFinite(porSemana) || porSemana === 0) return null;
  const semanas = 90 / 7;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const em90 = r1(atual + porSemana * semanas);
  const seFaltar1 = treinosSemana >= 2 ? r1(atual + porSemana * ((treinosSemana - 1) / treinosSemana) * semanas) : null;
  return { atual: r1(atual), em90, porSemana, seFaltar1, treinosSemana };
}
