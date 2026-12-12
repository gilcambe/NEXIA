import { useState } from 'react';
import Card from '@/components/base/Card';
import { dataCurta } from '@/lib/acesso';
import type { Cupom } from './painelTipos';

const campo = 'w-full rounded-lg border border-background-200 bg-background-50 px-3 py-2.5 text-base';
const botao = 'rounded-lg bg-primary-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed';

// Validação simples e eficaz de e-mail
const emailValido = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

// Presente, cupom e promoção: cada formulário chama uma ação de admin no servidor.
export default function Ferramentas({ cupons, fazer }: { cupons: Cupom[]; fazer: (corpo: Record<string, unknown>, ok: string) => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [cupom, setCupom] = useState({ codigo: '', pct: '20', dias: '30', maxUsos: '0' });
  const [promo, setPromo] = useState({ pct: '20', ate: '', texto: '' });

  // Feedback local ao lado do botão clicado
  const [presenteandoDia, setPresenteandoDia] = useState<number | null>(null);
  const [statusPresente, setStatusPresente] = useState<{ dia?: number; tipo: 'ok' | 'erro'; texto: string } | null>(null);
  const [criandoConvite, setCriandoConvite] = useState(false);
  const [statusConvite, setStatusConvite] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  const valido = emailValido(email);
  const dicaEmail = !valido ? 'digite um e-mail válido' : undefined;

  async function handlePresentear(dias: number) {
    if (!valido) return;
    setPresenteandoDia(dias);
    setStatusPresente(null);
    try {
      if (dias === 0) {
        await fazer({ acao: 'dono_isentar_email', email: email.trim(), isento: true }, `Isenção vitalícia aplicada para ${email.trim()}.`);
        setStatusPresente({ dia: 0, tipo: 'ok', texto: 'Isenção vitalícia enviada com sucesso!' });
      } else {
        await fazer({ acao: 'dono_presente', email: email.trim(), dias }, `Presente de ${dias} dias enviado para ${email.trim()}.`);
        setStatusPresente({ dia: dias, tipo: 'ok', texto: `Presente de ${dias} dias enviado com sucesso!` });
      }
    } catch (err: unknown) {
      const msgErro = err instanceof Error ? err.message : 'Erro ao presentear';
      setStatusPresente({ dia: dias, tipo: 'erro', texto: msgErro });
    } finally {
      setPresenteandoDia(null);
    }
  }

  async function handleConviteVitalicio() {
    setCriandoConvite(true);
    setStatusConvite(null);
    try {
      await fazer({ acao: 'cupom_convite', dias: 0 }, 'Convite vitalício criado com sucesso.');
      setStatusConvite({ tipo: 'ok', texto: 'Convite vitalício criado com sucesso!' });
    } catch (err: unknown) {
      const msgErro = err instanceof Error ? err.message : 'Erro ao criar convite';
      setStatusConvite({ tipo: 'erro', texto: msgErro });
    } finally {
      setCriandoConvite(false);
    }
  }

  return (
    <>
      <Card>
        <h2 className="font-semibold text-foreground-900"><i className="ri-gift-line mr-1"></i>Presentear</h2>
        <p className="text-sm text-foreground-500">A pessoa pode já ter conta ou receber assim que entrar pela primeira vez.</p>
        <input
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setStatusPresente(null);
          }}
          type="email"
          placeholder="email@da.pessoa"
          className={`${campo} mt-2`}
        />

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {[
            { rotulo: '7 dias', dias: 7 },
            { rotulo: '30 dias', dias: 30 },
            { rotulo: '90 dias', dias: 90 },
            { rotulo: '365 dias', dias: 365 },
            { rotulo: 'Vitalício', dias: 0 },
          ].map(({ rotulo, dias: d }) => (
            <div key={d} title={dicaEmail} className="inline-flex items-center gap-2">
              <button
                type="button"
                title={dicaEmail}
                disabled={!valido || presenteandoDia !== null}
                onClick={() => void handlePresentear(d)}
                className={botao}
              >
                {presenteandoDia === d ? 'Enviando...' : rotulo}
              </button>
              {statusPresente?.dia === d && (
                <div
                  className={`flex items-center gap-1.5 text-sm font-medium ${
                    statusPresente.tipo === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  <i className={statusPresente.tipo === 'ok' ? 'ri-checkbox-circle-line' : 'ri-error-warning-line'} />
                  <span>{statusPresente.texto}</span>
                </div>
              )}
            </div>
          ))}
          {statusPresente && statusPresente.dia === undefined && (
            <div
              className={`flex items-center gap-1.5 text-sm font-medium ${
                statusPresente.tipo === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              <i className={statusPresente.tipo === 'ok' ? 'ri-checkbox-circle-line' : 'ri-error-warning-line'} />
              <span>{statusPresente.texto}</span>
            </div>
          )}
        </div>
      </Card>
      <Card>
        <h2 className="font-semibold text-foreground-900"><i className="ri-coupon-line mr-1"></i>Cupom de desconto</h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="col-span-2 text-sm">Código<input value={cupom.codigo} onChange={(e) => setCupom({ ...cupom, codigo: e.target.value.toUpperCase() })} placeholder="VOLTA20" className={campo} /></label>
          <label className="text-sm">Desconto (%)<input value={cupom.pct} onChange={(e) => setCupom({ ...cupom, pct: e.target.value })} inputMode="numeric" className={campo} /></label>
          <label className="text-sm">Vale por (dias)<input value={cupom.dias} onChange={(e) => setCupom({ ...cupom, dias: e.target.value })} inputMode="numeric" className={campo} /></label>
          <label className="col-span-2 text-sm">Máximo de usos (0 = sem limite)<input value={cupom.maxUsos} onChange={(e) => setCupom({ ...cupom, maxUsos: e.target.value })} inputMode="numeric" className={campo} /></label>
        </div>
        <button disabled={cupom.codigo.length < 3} onClick={() => void fazer({ acao: 'cupom_criar', codigo: cupom.codigo, pct: Number(cupom.pct), dias: Number(cupom.dias), maxUsos: Number(cupom.maxUsos) }, `Cupom ${cupom.codigo} criado.`)} className={`${botao} mt-2 w-full`}>Criar cupom</button>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-background-200 pt-3">
          <button
            type="button"
            disabled={criandoConvite}
            onClick={() => void handleConviteVitalicio()}
            className={botao}
          >
            {criandoConvite ? 'Gerando...' : 'Gerar convite vitalício (1 uso)'}
          </button>
          {statusConvite && (
            <div
              className={`flex items-center gap-1.5 text-sm font-medium ${
                statusConvite.tipo === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              <i className={statusConvite.tipo === 'ok' ? 'ri-checkbox-circle-line' : 'ri-error-warning-line'} />
              <span>{statusConvite.texto}</span>
            </div>
          )}
        </div>
        {cupons.length > 0 && (
          <ul className="mt-3 divide-y divide-background-200 text-sm">
            {cupons.map((c) => (
              <li key={c.codigo} className="flex justify-between py-2">
                <b>{c.codigo}</b>
                <span>
                  {(c as { vitalicio?: boolean }).vitalicio || (c as { dias?: number }).dias === 0 ? 'Vitalício' : `${c.pct}%`} · {c.usos}
                  {c.maxUsos ? `/${c.maxUsos}` : ''} usos
                  {c.validoAte ? ` · até ${dataCurta(c.validoAte)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="font-semibold text-foreground-900"><i className="ri-megaphone-line mr-1"></i>Promoção</h2>
        <p className="text-sm text-foreground-500">Aparece para todos na tela de assinar o Premium.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-sm">Desconto (%)<input value={promo.pct} onChange={(e) => setPromo({ ...promo, pct: e.target.value })} inputMode="numeric" className={campo} /></label>
          <label className="text-sm">Até<input type="date" value={promo.ate} onChange={(e) => setPromo({ ...promo, ate: e.target.value })} className={campo} /></label>
          <label className="col-span-2 text-sm">Texto<input value={promo.texto} onChange={(e) => setPromo({ ...promo, texto: e.target.value })} maxLength={120} placeholder="Semana Fit: Premium com 30% off" className={campo} /></label>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button disabled={!promo.ate} onClick={() => void fazer({ acao: 'promo_salvar', pct: Number(promo.pct), ate: new Date(`${promo.ate}T23:59:59-03:00`).getTime(), texto: promo.texto }, 'Promoção no ar.')} className={botao}>Lançar promoção</button>
          <button onClick={() => void fazer({ acao: 'promo_salvar', pct: 0 }, 'Promoção encerrada.')} className="rounded-lg border border-background-300 px-4 py-2.5 text-sm font-semibold text-foreground-700">Encerrar promoção</button>
        </div>
      </Card>
    </>
  );
}
