import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '@/components/base/Card';
import { chatApi, type Contato } from '@/lib/chat';
import { papelEContatos } from '@/lib/papelCoach';
import { EXERCICIOS, lesoesDoTexto, permitido, type Lesao } from '@/lib/exerciseDb';

const NOME: Record<Lesao, string> = { ombro: 'ombro', cotovelo: 'cotovelo', punho: 'punho', lombar: 'lombar', joelho: 'joelho', quadril: 'quadril', tornozelo: 'tornozelo', pescoco: 'pescoço' };
const GRUPO: Record<string, string> = { peito: 'Peito', costas: 'Costas', ombros: 'Ombros', biceps: 'Bíceps', triceps: 'Tríceps', quadriceps: 'Quadríceps', posterior: 'Posterior de coxa', gluteos: 'Glúteos', panturrilha: 'Panturrilha', abdomen: 'Abdômen' };
const ALERTA = /formig|dormen|inchad|estal|nao consigo|não consigo|muita dor|dor forte|caí|cai |torci|sangr/i;
type Rec = { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void };

// "Doeu? Fala comigo": a pessoa conta (falando ou escrevendo) onde dói. O app tira do treino de hoje
// os exercícios que forçam aquela região, mostra as trocas e avisa o coach.
export default function AgenteLesao() {
  const [texto, setTexto] = useState('');
  const [ouvindo, setOuvindo] = useState(false);
  const [feito, setFeito] = useState<'' | 'salvo' | 'avisado'>('');
  const [coach, setCoach] = useState<Contato | null>(null);
  useEffect(() => { void papelEContatos().then((i) => { if (i.papel === 'aluno') setCoach(i.contatos[0] ?? null); }).catch(() => {}); }, []);

  const lesoes = useMemo(() => lesoesDoTexto(texto), [texto]);
  const fora = useMemo(() => EXERCICIOS.filter((e) => !permitido(e, lesoes)), [lesoes]);
  const trocas = useMemo(() => {
    const grupos = [...new Set(fora.map((e) => e.grupo))];
    return grupos.slice(0, 5).map((g) => ({ grupo: g, sai: fora.filter((e) => e.grupo === g).slice(0, 2).map((e) => e.nome), entra: EXERCICIOS.filter((e) => e.grupo === g && permitido(e, lesoes)).slice(0, 2).map((e) => e.nome) }));
  }, [fora, lesoes]);
  const grave = ALERTA.test(texto);

  const ouvir = () => {
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const C = W.SpeechRecognition || W.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = 'pt-BR'; r.interimResults = false;
    r.onresult = (e) => setTexto((t) => `${t} ${e.results[0][0].transcript}`.trim());
    r.onend = () => setOuvindo(false);
    setOuvindo(true); r.start();
  };

  const aplicar = async () => {
    try { localStorage.setItem('bc_dor_hoje', JSON.stringify({ dia: new Date().toISOString().slice(0, 10), texto })); } catch { /* sem armazenamento */ }
    setFeito('salvo');
    if (coach) {
      const regioes = [...lesoes].map((l) => NOME[l]).join(', ');
      await chatApi({ acao: 'enviar', com: coach.uid, texto: `🩹 Aviso automático do Body Coach: senti dor hoje (${regioes || 'sem região clara'}). Nas minhas palavras: "${texto.slice(0, 300)}". O app tirou do treino de hoje os exercícios que forçam essa região.` }).then(() => setFeito('avisado')).catch(() => {});
    }
  };

  return (
    <div className="space-y-3" data-testid="agente-lesao">
      <div className="rounded-[28px] bg-[linear-gradient(135deg,#0d9488,#115e59_60%,#0b0f17)] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/70">Agente de lesão</p>
        <p className="mt-1 font-heading text-2xl font-extrabold leading-tight">Doeu? Fala comigo.</p>
        <p className="mt-1 text-sm text-white/85">Ex.: "dói o joelho quando agacho". Eu troco os exercícios de hoje e aviso o seu coach.</p>
      </div>

      <Card>
        <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setFeito(''); }} rows={3} placeholder="Onde dói e quando dói?" className="w-full rounded-xl border border-background-200 bg-background-50 p-3 text-sm" />
        <button type="button" onClick={ouvir} className={`mt-2 w-full rounded-xl border py-2.5 text-sm font-semibold ${ouvindo ? 'border-red-400 text-red-400' : 'border-background-200 text-foreground-700'}`}>
          <i className={`${ouvindo ? 'ri-record-circle-fill animate-pulse' : 'ri-mic-line'} mr-1`}></i>{ouvindo ? 'Ouvindo…' : 'Falar em vez de escrever'}
        </button>
      </Card>

      {grave && (
        <p role="alert" className="rounded-xl border border-red-400/50 bg-red-500/10 p-3 text-sm text-red-300"><i className="ri-alarm-warning-line mr-1"></i>Formigamento, inchaço, estalo ou dor forte: <strong>não treine essa região hoje</strong> e procure um médico ou fisioterapeuta.</p>
      )}

      {texto.trim().length > 3 && (
        <Card>
          {lesoes.size === 0 ? (
            <p className="text-sm text-foreground-700">Não entendi a região. Tente dizer a parte do corpo: joelho, ombro, lombar, punho, cotovelo, quadril, tornozelo ou pescoço.</p>
          ) : (
            <>
              <p className="text-sm text-foreground-800">Entendi: <strong className="text-primary-500">{[...lesoes].map((l) => NOME[l]).join(', ')}</strong>. Hoje saem {fora.length} exercícios que forçam essa região.</p>
              <ul className="mt-3 space-y-2">
                {trocas.map((t) => (
                  <li key={t.grupo} className="rounded-xl bg-background-100 p-2.5 text-xs">
                    <p className="font-semibold text-foreground-900">{GRUPO[t.grupo] ?? t.grupo}</p>
                    <p className="text-red-400"><i className="ri-close-line"></i> {t.sai.join(', ')}</p>
                    {t.entra.length > 0 ? <p className="text-emerald-400"><i className="ri-check-line"></i> {t.entra.join(', ')}</p> : <p className="text-foreground-500">Hoje sem esse grupo: o treino foca no que não dói.</p>}
                  </li>
                ))}
              </ul>
              {feito ? (
                <div className="mt-3 space-y-2">
                  <p className="text-center text-sm font-semibold text-emerald-400"><i className="ri-check-line mr-1"></i>{feito === 'avisado' ? `Pronto! Treino de hoje ajustado e ${coach?.nome?.split(' ')[0] || 'o coach'} avisado.` : 'Pronto! O treino de hoje já vem ajustado.'}</p>
                  <Link to="/workout" className="block rounded-xl bg-primary-500 py-3 text-center text-sm font-bold text-background-50">Ir para o treino ajustado</Link>
                </div>
              ) : (
                <button type="button" onClick={() => void aplicar()} className="mt-3 w-full rounded-xl bg-primary-500 py-3 text-sm font-bold text-background-50">{coach ? `Ajustar meu treino e avisar ${coach.nome.split(' ')[0]}` : 'Ajustar meu treino de hoje'}</button>
              )}
            </>
          )}
        </Card>
      )}
      <p className="text-center text-[11px] text-foreground-500">Não é diagnóstico. Dor que não passa em poucos dias precisa de avaliação profissional.</p>
    </div>
  );
}
