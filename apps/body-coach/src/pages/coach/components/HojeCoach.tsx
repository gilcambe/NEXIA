import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import { textoAlerta, type HojeCoach as Dados } from '@/lib/coach/hoje';

// "Hoje" (12/12/2026): o que o coach precisa fazer hoje, numa tela só. Cada linha leva para onde se resolve.
// Só aparece o que tem pendência; sem nada pendente, mostra uma linha curta de "tudo em dia".
const nomes = (l: { nome: string }[], max = 3) => {
  const p = l.slice(0, max).map((a) => a.nome.split(' ')[0]);
  return l.length > max ? `${p.join(', ')} e mais ${l.length - max}` : p.join(', ');
};

function Linha({ icone, cor, titulo, detalhe, to, testid }: { icone: string; cor: string; titulo: string; detalhe: string; to: string; testid: string }) {
  return (
    <Link to={to} data-testid={testid} className="flex items-center gap-3 rounded-xl px-1 py-2 hover:bg-foreground-100/40">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg ${cor}`}><i className={icone}></i></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground-950">{titulo}</span>
        <span className="block truncate text-xs text-foreground-600">{detalhe}</span>
      </span>
      <i className="ri-arrow-right-s-line text-foreground-500"></i>
    </Link>
  );
}

export default function HojeCoach({ dados }: { dados: Dados | null }) {
  if (!dados) return null;
  const { horarios, checkin, termo, habitosBaixos, alertasCheckin } = dados;
  const nada = !horarios.length && !checkin.faltam.length && !termo.pendentes.length && !habitosBaixos.length && !alertasCheckin.length;
  return (
    <Card padding="p-3">
      <div data-testid="coach-hoje">
        <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-foreground-950"><i className="ri-sun-line text-primary-500"></i>Hoje</p>
        {nada && <p className="text-xs text-foreground-600" data-testid="hoje-em-dia">Nada pendente em agenda, check-in, termo ou hábitos.</p>}
        {horarios.length > 0 && (
          <Linha testid="hoje-horarios" to="/coach/agenda" icone="ri-calendar-check-line" cor="bg-sky-500/15 text-sky-500"
            titulo={`${horarios.length} ${horarios.length === 1 ? 'horário' : 'horários'} hoje`}
            detalhe={horarios.slice(0, 3).map((h) => `${h.hora}${h.aluno ? ` ${h.aluno.split(' ')[0]}` : ''}`).join(' · ') + (horarios.length > 3 ? ' …' : '')} />
        )}
        {alertasCheckin.length > 0 && (
          <Linha testid="hoje-alertas" to="/coach/checkin" icone="ri-heart-pulse-line" cor="bg-rose-500/15 text-rose-400"
            titulo={`${alertasCheckin.length} ${alertasCheckin.length === 1 ? 'aluno precisa' : 'alunos precisam'} de ajuste`}
            detalhe={alertasCheckin.slice(0, 2).map((a) => `${a.nome.split(' ')[0]}: ${textoAlerta(a)}`).join(' · ')} />
        )}
        {checkin.faltam.length > 0 && (
          <Linha testid="hoje-checkin" to="/coach/checkin" icone="ri-survey-line" cor="bg-amber-500/15 text-amber-500"
            titulo={`${checkin.faltam.length} sem check-in nesta semana`} detalhe={nomes(checkin.faltam)} />
        )}
        {termo.pendentes.length > 0 && (
          <Linha testid="hoje-termo" to="/coach/termo" icone="ri-file-shield-2-line" cor="bg-violet-500/15 text-violet-400"
            titulo={`${termo.pendentes.length} sem aceitar o termo`} detalhe={nomes(termo.pendentes)} />
        )}
        {habitosBaixos.length > 0 && (
          <Linha testid="hoje-habitos" to={`/coach/alunos/${habitosBaixos[0].uid}`} icone="ri-checkbox-multiple-line" cor="bg-emerald-500/15 text-emerald-500"
            titulo={`${habitosBaixos.length} com hábitos abaixo de 50%`} detalhe={habitosBaixos.slice(0, 3).map((a) => `${a.nome.split(' ')[0]} ${a.adesao7}%`).join(' · ')} />
        )}
      </div>
    </Card>
  );
}
