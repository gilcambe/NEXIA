import { useEffect, useState } from 'react';
import Card from '@/components/base/Card';
import { useAuth } from '@/components/feature/AuthContext';
import { setUserDoc } from '@/lib/userData';
import { sexoDe, type Menopausa, type SintomaMenopausa } from '@/lib/dayPlan';

const SINTOMAS: { id: SintomaMenopausa; nome: string }[] = [
  { id: 'fogacho', nome: 'Calorões' },
  { id: 'sono', nome: 'Sono ruim' },
  { id: 'articulacao', nome: 'Dor nas articulações' },
  { id: 'cansaco', nome: 'Cansaço' },
];

// B21 (compilado de 10/12/2026): menopausa/perimenopausa. Opcional e desligado por padrão
// (profile/main.onboarding.menopausa). O treino do dia ajusta reserva e avisos pelos sintomas marcados.
export default function MenopausaCard() {
  const { user, profile, refreshProfile } = useAuth();
  const ob = (profile?.onboarding ?? {}) as Record<string, unknown>;
  const salvo = (ob.menopausa ?? {}) as Menopausa;
  const [ligado, setLigado] = useState(!!salvo.ligado);
  const [sintomas, setSintomas] = useState<SintomaMenopausa[]>(salvo.sintomas ?? []);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setLigado(!!salvo.ligado); setSintomas(salvo.sintomas ?? []); }, [salvo.ligado, (salvo.sintomas ?? []).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (sexoDe({ ...ob, gender: profile?.gender }) !== 'F') return null;

  const guardar = async (m: Menopausa) => {
    if (!user?.id) return;
    try {
      await setUserDoc(user.id, 'profile', 'main', { onboarding: { ...ob, menopausa: m } }, true);
      refreshProfile();
      setMsg(m.ligado ? 'Pronto: o treino do dia passa a considerar os sintomas marcados.' : 'Desligado.');
    } catch { setMsg('Não consegui salvar agora. Tente de novo.'); }
  };
  const alternar = (id: SintomaMenopausa) => setSintomas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  return (
    <Card padding="p-3">
      <label className="flex items-center justify-between gap-3">
        <span className="text-sm text-foreground-700"><i className="ri-temp-hot-line mr-1 text-primary-500"></i><b className="font-heading font-semibold text-foreground-950">Menopausa:</b> ajustar o treino pelos sintomas (opcional)</span>
        <input type="checkbox" role="switch" checked={ligado} data-testid="menopausa-ligar" className="h-6 w-6 accent-primary-500"
          onChange={(e) => { setLigado(e.target.checked); if (!e.target.checked) void guardar({ ligado: false, sintomas }); }} />
      </label>
      {ligado && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {SINTOMAS.map((s) => (
            <label key={s.id} className="flex items-center gap-2 rounded-lg border border-background-200 px-2 py-2 text-sm">
              <input type="checkbox" checked={sintomas.includes(s.id)} onChange={() => alternar(s.id)} className="h-5 w-5 accent-primary-500" />{s.nome}
            </label>
          ))}
          <button type="button" onClick={() => void guardar({ ligado: true, sintomas })} className="col-span-2 rounded-xl bg-primary-500 px-4 py-3 text-sm font-semibold text-background-50" data-testid="menopausa-salvar">Salvar</button>
        </div>
      )}
      <p className="mt-1 text-[11px] text-foreground-400">O app só ajusta a intensidade do dia; não diagnostica nem substitui a sua médica ou médico.</p>
      {msg && <p className="mt-2 text-sm text-primary-700">{msg}</p>}
    </Card>
  );
}
