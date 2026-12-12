import { useEffect, useMemo, useState } from 'react';
import { chatApi } from '@/lib/chat';
import { confirmar } from '@/lib/dialogo';

// Agenda do coach: horários fixos de cada aluno (repetem toda semana), aulas avulsas e cancelar um dia só.
// O aluno vê os próximos horários dele no cartão "Seu personal" e recebe aviso quando o coach cancela.
interface Base { id: string; alunoUid: string; hora: string; duracao: number; local: string }
interface Fixo extends Base { dia: number }
interface Avulso extends Base { data: string; obs?: string }
interface Proximo extends Base { data: string; fixo: boolean; cancelado: boolean }
interface Resp { fixos: Fixo[]; avulsos: Avulso[]; proximos: Proximo[]; alunos: { uid: string; nome: string }[]; hoje: string }

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const campo = 'w-full rounded-lg border border-background-200 bg-background-50 px-2.5 py-2 text-sm text-foreground-900 outline-none focus:border-primary-300';
const novoId = () => Math.random().toString(36).slice(2, 10);
const rotuloDia = (data: string, hoje: string) => {
  const d = new Date(`${data}T12:00:00Z`);
  const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  const base = `${DIAS[d.getUTCDay()]}, ${data.slice(8, 10)}/${data.slice(5, 7)}`;
  return data === hoje ? `Hoje · ${base}` : data === amanha ? `Amanhã · ${base}` : base;
};

export default function Agenda() {
  const [r, setR] = useState<Resp | null>(null);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [novo, setNovo] = useState<{ tipo: 'fixo' | 'avulso'; alunoUid: string; dias: number[]; data: string; hora: string; duracao: number; local: string } | null>(null);

  const carregar = () => chatApi<Resp>({ acao: 'horarios_ver' }).then(setR).catch((e: Error) => setErro(e.message));
  useEffect(() => { void carregar(); }, []);
  const nome = useMemo(() => Object.fromEntries((r?.alunos ?? []).map((a) => [a.uid, a.nome])), [r]);

  const salvar = async (fixos: Fixo[], avulsos: Avulso[]) => {
    setSalvando(true); setErro('');
    try { await chatApi({ acao: 'horarios_salvar', fixos, avulsos }); await carregar(); return true; }
    catch (e) { setErro((e as Error).message); return false; }
    finally { setSalvando(false); }
  };
  const adicionar = async () => {
    if (!r || !novo || !novo.alunoUid || !novo.hora) return;
    const base = { alunoUid: novo.alunoUid, hora: novo.hora, duracao: novo.duracao, local: novo.local.trim() };
    const ok = novo.tipo === 'fixo'
      ? await salvar([...r.fixos, ...novo.dias.map((dia) => ({ ...base, id: novoId(), dia }))], r.avulsos)
      : await salvar(r.fixos, [...r.avulsos, { ...base, id: novoId(), data: novo.data }]);
    if (ok) setNovo(null);
  };
  const cancelar = async (p: Proximo) => {
    const msg = p.cancelado ? `Confirmar de novo o horário de ${nome[p.alunoUid] ?? 'aluno'} às ${p.hora}?` : `Cancelar só este dia (${p.data.slice(8, 10)}/${p.data.slice(5, 7)} às ${p.hora}) de ${nome[p.alunoUid] ?? 'aluno'}? O aluno recebe um aviso.`;
    if (!(await confirmar(msg))) return;
    try { await chatApi({ acao: 'horario_cancelar', data: p.data, id: p.id, cancelar: !p.cancelado }); await carregar(); } catch (e) { setErro((e as Error).message); }
  };

  if (!r) return <p className="mx-auto max-w-2xl p-4 text-sm text-foreground-500">{erro || <><i className="ri-loader-4-line mr-2 animate-spin"></i>Carregando agenda...</>}</p>;

  const porDia = r.proximos.reduce<Record<string, Proximo[]>>((a, p) => { (a[p.data] ||= []).push(p); return a; }, {});
  const ativos = r.proximos.filter((p) => !p.cancelado);
  const horas = Math.round(ativos.reduce((a, p) => a + p.duracao, 0) / 6) / 10;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3" data-testid="agenda-coach">
      <h1 className="font-heading text-2xl font-bold text-foreground-950">Agenda</h1>
      {erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{erro}</p>}
      <div className="rounded-2xl bg-gradient-to-br from-[#1f2226] to-black p-4 text-white">
        <p className="text-xs text-white/70">Próximos 7 dias</p>
        <p className="font-heading text-xl font-bold" data-testid="agenda-resumo">{ativos.length} atendimento{ativos.length === 1 ? '' : 's'} · {horas.toString().replace('.', ',')} h</p>
      </div>

      {!r.alunos.length && <p className="rounded-xl border border-background-200 bg-background-50 p-3 text-sm text-foreground-600">Você ainda não tem alunos. Convide um aluno para marcar horários.</p>}

      {r.alunos.length > 0 && !novo && (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => setNovo({ tipo: 'fixo', alunoUid: r.alunos[0].uid, dias: [1], data: r.hoje, hora: '07:00', duracao: 60, local: '' })} className="rounded-xl bg-primary-500 px-3 py-3 text-sm font-semibold text-background-50 dark:text-foreground-950" data-testid="agenda-novo-fixo"><i className="ri-repeat-line mr-1"></i>Fixo</button>
          <button type="button" onClick={() => setNovo({ tipo: 'avulso', alunoUid: r.alunos[0].uid, dias: [], data: r.hoje, hora: '07:00', duracao: 60, local: '' })} className="rounded-xl border border-primary-300 px-3 py-3 text-sm font-semibold text-primary-700"><i className="ri-calendar-event-line mr-1"></i>Avulsa</button>
          <button type="button" onClick={() => setNovo({ tipo: 'avulso', alunoUid: 'LIVRE', dias: [], data: r.hoje, hora: '07:00', duracao: 60, local: '' })} className="rounded-xl border border-background-200 px-3 py-3 text-sm font-semibold text-foreground-700"><i className="ri-add-line mr-1"></i>Janela</button>
        </div>
      )}

      {novo && (
        <div className="space-y-2 rounded-2xl border border-primary-200 bg-primary-50 p-3" data-testid="agenda-form">
          <p className="text-sm font-semibold text-foreground-900">{novo.tipo === 'fixo' ? 'Horário fixo (repete toda semana)' : 'Aula avulsa (um dia só)'}</p>
          <label className="block text-xs font-semibold text-foreground-600">Aluno
            <select value={novo.alunoUid} onChange={(e) => setNovo({ ...novo, alunoUid: e.target.value })} className={`${campo} mt-1`} aria-label="Aluno">
              {r.alunos.map((a) => <option key={a.uid} value={a.uid}>{a.nome}</option>)}
            </select>
          </label>
          {novo.tipo === 'fixo' ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana">
              {DIAS.map((d, i) => {
                const on = novo.dias.includes(i);
                return <button key={d} type="button" aria-pressed={on} onClick={() => setNovo({ ...novo, dias: on ? novo.dias.filter((x) => x !== i) : [...novo.dias, i] })} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${on ? 'bg-primary-500 text-background-50' : 'border border-background-200 bg-background-50 text-foreground-700'}`}>{d.slice(0, 3)}</button>;
              })}
            </div>
          ) : (
            <label className="block text-xs font-semibold text-foreground-600">Dia
              <input type="date" value={novo.data} min={r.hoje} onChange={(e) => setNovo({ ...novo, data: e.target.value })} className={`${campo} mt-1`} />
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-foreground-600">Hora
              <input type="time" value={novo.hora} onChange={(e) => setNovo({ ...novo, hora: e.target.value })} className={`${campo} mt-1`} />
            </label>
            <label className="text-xs font-semibold text-foreground-600">Duração
              <select value={novo.duracao} onChange={(e) => setNovo({ ...novo, duracao: Number(e.target.value) })} className={`${campo} mt-1`}>
                {[30, 45, 60, 75, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
            </label>
          </div>
          <label className="block text-xs font-semibold text-foreground-600">Local (opcional)
            <input value={novo.local} onChange={(e) => setNovo({ ...novo, local: e.target.value })} maxLength={60} placeholder="ex.: Academia Fit, online, parque" className={`${campo} mt-1`} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setNovo(null)} className="rounded-xl border border-background-200 py-2.5 text-sm font-semibold text-foreground-700">Cancelar</button>
            <button type="button" disabled={salvando || (novo.tipo === 'fixo' && !novo.dias.length)} onClick={() => void adicionar()} className="rounded-xl bg-primary-500 py-2.5 text-sm font-semibold text-background-50 disabled:opacity-50 dark:text-foreground-950" data-testid="agenda-salvar">{salvando ? 'Salvando...' : 'Salvar'}</button>
          </div>
        </div>
      )}

      <section className="space-y-2">
        {Object.keys(porDia).length === 0 && <p className="text-sm text-foreground-500">Nenhum horário nos próximos 7 dias.</p>}
        {Object.entries(porDia).map(([data, lista]) => (
          <div key={data} className="rounded-2xl border border-background-200 bg-background-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground-500">{rotuloDia(data, r.hoje)}</p>
            <ul className="mt-1 divide-y divide-background-200">
              {lista.map((p) => (
                <li key={`${p.data}-${p.id}`} className={`flex items-center gap-3 py-2 ${p.cancelado ? 'opacity-50' : ''}`} data-testid="agenda-item">
                  <span className="w-14 shrink-0 font-heading text-base font-bold text-foreground-950">{p.hora}</span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-semibold text-foreground-900 ${p.cancelado ? 'line-through' : ''}`}>{nome[p.alunoUid] ?? 'Aluno'}</p>
                    <p className="truncate text-xs text-foreground-500">{p.duracao} min{p.local ? ` · ${p.local}` : ''}{p.fixo ? ' · fixo' : ' · avulsa'}{p.cancelado ? ' · cancelado' : ''}</p>
                  </div>
                  <button type="button" onClick={() => void cancelar(p)} className="shrink-0 rounded-lg border border-background-200 px-2.5 py-1.5 text-xs font-semibold text-foreground-700">{p.cancelado ? 'Desfazer' : 'Cancelar dia'}</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {(r.fixos.length > 0 || r.avulsos.length > 0) && (
        <section className="rounded-2xl border border-background-200 bg-background-50 p-3">
          <p className="text-sm font-semibold text-foreground-900">Todos os horários</p>
          <ul className="mt-1 divide-y divide-background-200">
            {[...r.fixos.map((f) => ({ ...f, quando: `${DIAS[f.dia]} ${f.hora}`, tipo: 'fixo' as const })), ...r.avulsos.map((a) => ({ ...a, quando: `${a.data.slice(8, 10)}/${a.data.slice(5, 7)} ${a.hora}`, tipo: 'avulso' as const }))].map((x) => (
              <li key={x.id} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate"><b>{nome[x.alunoUid] ?? 'Aluno'}</b> · {x.quando}{x.local ? ` · ${x.local}` : ''}</span>
                <button type="button" aria-label={`Apagar horário de ${nome[x.alunoUid] ?? 'aluno'}`} onClick={async () => { if (await confirmar('Apagar este horário?')) await salvar(r.fixos.filter((f) => f.id !== x.id), r.avulsos.filter((a) => a.id !== x.id)); }} className="rounded p-1 text-red-600"><i className="ri-delete-bin-line"></i></button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
