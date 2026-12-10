import { useState, useMemo } from 'react';
import { useReadiness } from '@/components/feature/ReadinessContext';
import { computeReadiness, statusMeta } from '@/lib/readinessEngine';

// Check-in em 3 passos curtos (redesign A8, 09/12/2026), no lugar de 7 réguas 0–10 numa tela só.
// As notas são de 1 a 5 na tela e viram a escala antiga (1–10) por dentro: a prontidão e o histórico continuam iguais.
const NOMES: Record<string, string[]> = {
  fadiga: ['nenhuma', 'leve', 'moderada', 'alta', 'muito alta'],
  energia: ['muito baixa', 'baixa', 'média', 'alta', 'muito alta'],
  dores: ['nenhuma', 'leves', 'moderadas', 'fortes', 'muito fortes'],
  estresse: ['nenhum', 'leve', 'moderado', 'alto', 'muito alto'],
  dor: ['nenhuma', 'leve', 'moderada', 'forte', 'muito forte'],
  sono: ['péssimo', 'ruim', 'ok', 'bom', 'ótimo'],
};

function Escala({ titulo, chave, valor, onMudar }: { titulo: string; chave: string; valor: number; onMudar: (v: number) => void }) {
  return (
    <div className="rounded-2xl border border-background-200 bg-background-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-foreground-950">{titulo}</span>
        <span className="text-xs text-foreground-500">{NOMES[chave][valor - 1]}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={titulo}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={valor === n} onClick={() => onMudar(n)}
            className={`h-11 rounded-xl text-sm font-semibold transition ${n <= valor ? 'bg-primary-600 text-background-50' : 'bg-background-100 text-foreground-500'}`}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function DailyCheckIn() {
  const { checkIn, hasCheckedToday, today } = useReadiness();
  const [passo, setPasso] = useState(1);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [sono, setSono] = useState(4);
  const [fadiga, setFadiga] = useState(2);
  const [energia, setEnergia] = useState(4);
  const [dores, setDores] = useState(2);
  const [estresse, setEstresse] = useState(2);
  const [dor, setDor] = useState(1);
  const [hrv, setHrv] = useState('');
  const [rhr, setRhr] = useState('');
  const [relogio, setRelogio] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [erro, setErro] = useState(false);

  // 1–5 da tela para a escala do motor de prontidão (1–10; dor 0–10, e só conta quando as dores estão altas).
  const dados = useMemo(() => ({
    sleepHours,
    sleepQuality: sono,
    soreness: dores * 2,
    fatigue: fadiga * 2,
    energy: energia * 2,
    stress: estresse * 2,
    painLevel: dores >= 4 ? (dor - 1) * 2.5 : 0,
    hrv: hrv ? Number(hrv) : null,
    rhr: rhr ? Number(rhr) : null,
  }), [sleepHours, sono, dores, fadiga, energia, estresse, dor, hrv, rhr]);
  const preview = useMemo(() => computeReadiness(dados), [dados]);
  const meta = statusMeta[preview.status];
  const dorAlta = dores >= 4 && dor >= 4;

  const enviar = async () => {
    setSubmitting(true);
    setMessage(null);
    const { error } = await checkIn(dados, notes.trim() || undefined);
    setSubmitting(false);
    setErro(!!error);
    setMessage(error || 'Check-in feito! Sua prontidão de hoje foi atualizada.');
  };

  return (
    <section className="rounded-2xl border border-background-200 bg-background-50 p-3" data-testid="checkin">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-heading text-base font-bold text-foreground-950">Check-in diário</h2>
        <span className="text-xs font-medium text-foreground-500">{passo} de 3</span>
      </div>
      <div className="mb-3 h-1.5 rounded-full bg-background-200"><div className="h-full rounded-full bg-primary-500 transition-all" style={{ width: `${(passo / 3) * 100}%` }}></div></div>
      {hasCheckedToday && today && passo === 1 && (
        <p className="mb-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Você já fez hoje (prontidão {today.readiness_score}). Se quiser, ajuste e envie de novo.</p>
      )}

      {passo === 1 && (
        <div className="space-y-2">
          <p className="font-heading text-lg font-bold text-foreground-950">Como você dormiu?</p>
          <div className="flex items-center justify-between rounded-2xl border border-background-200 p-3">
            <span className="text-sm font-semibold text-foreground-950">Horas de sono</span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Menos meia hora" onClick={() => setSleepHours((h) => Math.max(0, h - 0.5))} className="h-10 w-10 rounded-xl bg-background-100 text-lg font-bold">−</button>
              <span className="w-12 text-center font-heading text-lg font-bold">{sleepHours.toLocaleString('pt-BR')}h</span>
              <button type="button" aria-label="Mais meia hora" onClick={() => setSleepHours((h) => Math.min(14, h + 0.5))} className="h-10 w-10 rounded-xl bg-background-100 text-lg font-bold">+</button>
            </div>
          </div>
          <Escala titulo="Qualidade do sono" chave="sono" valor={sono} onMudar={setSono} />
        </div>
      )}

      {passo === 2 && (
        <div className="space-y-2">
          <p className="font-heading text-lg font-bold text-foreground-950">Como está seu corpo hoje?</p>
          <p className="-mt-1 text-xs text-foreground-500">1 = nada · 5 = muito</p>
          <Escala titulo="Fadiga" chave="fadiga" valor={fadiga} onMudar={setFadiga} />
          <Escala titulo="Energia" chave="energia" valor={energia} onMudar={setEnergia} />
          <Escala titulo="Dores musculares" chave="dores" valor={dores} onMudar={setDores} />
          <Escala titulo="Estresse" chave="estresse" valor={estresse} onMudar={setEstresse} />
        </div>
      )}

      {passo === 3 && (
        <div className="space-y-2">
          <p className="font-heading text-lg font-bold text-foreground-950">Algo mais?</p>
          {/* A dor só aparece quando as dores estão altas (divulgação progressiva). */}
          {dores >= 4 && <Escala titulo="Dor ou desconforto" chave="dor" valor={dor} onMudar={setDor} />}
          {dorAlta && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="avisar-coach">Dor forte: vale avisar o seu coach antes de treinar.</p>}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={3} placeholder="Como está se sentindo? (opcional)"
            className="w-full resize-none rounded-2xl border border-background-200 bg-background-50 px-3 py-2 text-sm outline-none focus:border-primary-300" />
          <button type="button" onClick={() => setRelogio((v) => !v)} aria-expanded={relogio} className="text-xs font-medium text-foreground-500 underline">Tenho relógio (HRV e batimento)</button>
          {relogio && (
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={hrv} onChange={(e) => setHrv(e.target.value)} placeholder="HRV (ms)" aria-label="HRV (ms)" className="rounded-xl border border-background-200 px-3 py-2 text-sm" />
              <input type="number" value={rhr} onChange={(e) => setRhr(e.target.value)} placeholder="Batimento em repouso" aria-label="Batimento em repouso (bpm)" className="rounded-xl border border-background-200 px-3 py-2 text-sm" />
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 rounded-xl bg-background-100 px-3 py-2">
        <i className="ri-flashlight-line text-primary-600"></i>
        <span className="text-xs text-foreground-600">Prontidão estimada</span>
        <span className={`ml-auto text-sm font-bold ${meta.text}`}>{preview.score} · {meta.label}</span>
      </div>

      {message && <p className={`mt-2 rounded-xl px-3 py-2 text-sm ${erro ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}>{message}</p>}

      <div className="mt-3 flex gap-2">
        {passo > 1 && <button type="button" onClick={() => setPasso((p) => p - 1)} className="rounded-xl border border-background-200 px-4 py-3 text-sm font-semibold text-foreground-700">Voltar</button>}
        {passo < 3
          ? <button type="button" onClick={() => setPasso((p) => p + 1)} className="flex-1 rounded-xl bg-primary-600 py-3 text-base font-semibold text-background-50" data-testid="checkin-continuar">Continuar</button>
          : <button type="button" onClick={() => void enviar()} disabled={submitting} className="flex-1 rounded-xl bg-primary-600 py-3 text-base font-semibold text-background-50 disabled:opacity-60" data-testid="checkin-enviar">{submitting ? 'Enviando…' : 'Concluir check-in'}</button>}
      </div>
    </section>
  );
}
