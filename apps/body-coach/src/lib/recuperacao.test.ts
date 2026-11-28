import { calcularRecuperacao, GRUPOS_RECUPE } from './recuperacao';
import { describe, it, expect } from 'vitest';

describe('calcularRecuperacao', () => {
  it('deve retornar 100% de recuperação quando não há treinos', () => {
    const resultado = calcularRecuperacao([]);
    for (const g of GRUPOS_RECUPE) {
      expect(resultado[g.id]).toBe(100);
    }
  });

  it('deve calcular corretamente a recuperação após treino recente', () => {
    const agora = new Date();
    const dataRecente = new Date(agora.getTime() - 2 * 3600 * 1000).toISOString();

    const treino = {
      done_at: dataRecente,
      series_por_grupo: {
        peito: 10,
      },
    };

    const resultado = calcularRecuperacao([treino], agora);
    // 10 séries * 5 = 50 pontos de desgaste
    // 2 horas * 2% * 0.8 (fator peito) = 3.2 de recuperação
    // 50 - 3.2 = 46.8 de desgaste
    // 100 - 46.8 = 53.2 -> ~53
    expect(resultado['peito']).toBeLessThan(100);
    expect(resultado['peito']).toBeGreaterThan(0);
    expect(resultado['biceps']).toBe(100);
  });

  it('deve lidar com múltiplas séries e diferentes grupos musculares', () => {
    const agora = new Date();
    const dataTreino = new Date(agora.getTime() - 10 * 3600 * 1000).toISOString();

    const treino = {
      done_at: dataTreino,
      series_por_grupo: {
        costas: 12,
        biceps: 6,
      },
    };

    const resultado = calcularRecuperacao([treino], agora);
    expect(resultado['costas']).toBeLessThan(100);
    expect(resultado['biceps']).toBeLessThan(100);
    expect(resultado['costas']).toBeLessThan(resultado['biceps']);
  });
});
