import type { ModuloCurso } from '@/lib/coach/negocio';

// Coach: módulos do curso e as aulas de cada um (título + link do vídeo: YouTube não listado, Vimeo ou Drive).
const campo = 'w-full rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm text-foreground-900 outline-none focus:border-primary-300';

export default function ModulosCurso({ modulos, onChange }: { modulos: ModuloCurso[]; onChange: (m: ModuloCurso[]) => void }) {
  const mudarModulo = (i: number, m: Partial<ModuloCurso>) => onChange(modulos.map((x, k) => (k === i ? { ...x, ...m } : x)));
  const total = modulos.reduce((n, m) => n + m.aulas.length, 0);
  return (
    <div className="space-y-2" data-testid="curso-modulos">
      <p className="text-xs font-semibold text-foreground-600">Módulos e aulas ({modulos.length} módulo{modulos.length === 1 ? '' : 's'} · {total} aula{total === 1 ? '' : 's'})</p>
      {modulos.map((m, i) => (
        <div key={i} className="space-y-1.5 rounded-xl border border-background-200 p-2.5">
          <div className="flex gap-1.5">
            <input value={m.titulo} onChange={(e) => mudarModulo(i, { titulo: e.target.value })} maxLength={60} placeholder={`Módulo ${i + 1} (ex.: Fundamentos)`} className={`${campo} font-semibold`} aria-label={`Nome do módulo ${i + 1}`} />
            <button type="button" onClick={() => onChange(modulos.filter((_, k) => k !== i))} aria-label={`Apagar módulo ${i + 1}`} className="shrink-0 px-1 text-red-600"><i className="ri-delete-bin-line"></i></button>
          </div>
          {m.aulas.map((a, j) => (
            <div key={j} className="grid grid-cols-[1fr_auto] gap-1.5 pl-3">
              <div className="space-y-1">
                <input value={a.titulo} onChange={(e) => mudarModulo(i, { aulas: m.aulas.map((x, k) => (k === j ? { ...x, titulo: e.target.value } : x)) })} maxLength={80} placeholder={`Aula ${j + 1}`} className={campo} aria-label={`Aula ${j + 1} do módulo ${i + 1}`} />
                <input value={a.video} onChange={(e) => mudarModulo(i, { aulas: m.aulas.map((x, k) => (k === j ? { ...x, video: e.target.value.trim() } : x)) })} placeholder="https:// link do vídeo" inputMode="url" className={campo} aria-label={`Link da aula ${j + 1} do módulo ${i + 1}`} />
              </div>
              <button type="button" onClick={() => mudarModulo(i, { aulas: m.aulas.filter((_, k) => k !== j) })} aria-label={`Apagar aula ${j + 1}`} className="self-start px-1 pt-2 text-red-600"><i className="ri-close-line"></i></button>
            </div>
          ))}
          {m.aulas.length < 20 && <button type="button" onClick={() => mudarModulo(i, { aulas: [...m.aulas, { titulo: '', video: '' }] })} className="ml-3 text-xs font-semibold text-primary-700">+ Aula</button>}
        </div>
      ))}
      {modulos.length < 12 && <button type="button" onClick={() => onChange([...modulos, { titulo: '', aulas: [{ titulo: '', video: '' }] }])} className="w-full rounded-lg border border-dashed border-primary-300 py-2 text-sm font-semibold text-primary-700" data-testid="curso-mais-modulo">+ Módulo</button>}
      <p className="text-xs text-foreground-500">Quem compra assiste no app, marca as aulas vistas e ganha um certificado com o seu nome ao terminar.</p>
    </div>
  );
}
