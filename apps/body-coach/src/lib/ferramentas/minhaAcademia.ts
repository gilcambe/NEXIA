// "Minha academia": guardada no celular. Ao abrir o app perto dela, o Hoje pergunta se é hora de treinar.
import { distanciaKm } from './gps';

export interface MinhaAcademia { id: string; nome: string; lat: number; lon: number }
const CHAVE = 'bc_minha_academia';
export function minhaAcademia(): MinhaAcademia | null {
  try { const v = JSON.parse(localStorage.getItem(CHAVE) || 'null'); return v && typeof v.lat === 'number' ? v : null; } catch { return null; }
}
export function guardarMinhaAcademia(a: MinhaAcademia | null) {
  try { if (a) localStorage.setItem(CHAVE, JSON.stringify(a)); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ }
}
// Está a até 150 m da academia?
export const chegou = (a: MinhaAcademia, p: { lat: number; lon: number }, raioKm = 0.15) => distanciaKm(a, p) <= raioKm;
