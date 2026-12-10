# KERNEX Finance se atualizando sozinho (grátis)

Data: 10/12/2026. Dono: Gildivan. Nada aqui é pago.

## O que atualiza sozinho

| O quê | Como | Quando |
|---|---|---|
| Compras e Pix da conta corrente e do cartão **Itaú** | E-mail do Itaú → Google Apps Script (`scripts/gmail-ingestao.gs`) → endpoint de ingestão `?ingestao=` | 1x por dia, às 7h |
| Compras e Pix na hora (celular) | Notificação do banco → Automate (Android) ou Atalhos (iPhone) → link de captura `?captura=` | Na hora |
| Contas fixas (aluguel, internet, Netflix, salário...) | Rotina automática: gasto que se repete 3 meses entra como previsto no mês | 4x por dia (GitHub Actions `kf-rotina-automatica.yml`) |
| Cotação diária dos investimentos (FIIs + IVVB11) | bolsai (primário) com Brapi de fallback, cache diário | Na rotina, 4x por dia |
| Recorrentes/fixas de `orcamento/atual.fixas` | Geração idempotente (id determinístico, nunca duplica) | Na rotina diária |

## O que NÃO atualiza sozinho (e por quê)

- **Saldo em tempo real do Itaú**: não existe API pública do Itaú para pessoa física nem acesso de desenvolvedor individual ao Open Finance. Pluggy (~R$ 2.500/mês) e Belvo (~US$ 1.000/mês) são pagos — fora do orçamento. O Gmail cobre os movimentos com 1 dia de atraso, no máximo.
- **Fatura do cartão item a item**: o e-mail do Itaú só traz o total. Para quebrar a fatura em compras, importe o OFX do Itaú 1x por semana em "Importar extrato" (o motor OFX/CSV já existe em `prumo-lib/extrato.js`; a quebra em compras é o PR de fatura itemizada).
- **Investimentos na Inter**: os investimentos ficam na **Inter, não no Itaú** — nada aqui tenta sincronizar saldos pelo Itaú. O saldo da carteira vem de print 1x por mês ("Atualizar saldos"); a cotação diária vem de dados públicos de mercado (bolsai/Brapi), que não dependem da corretora.
- **Previdência, FGTS e fundos sem código na bolsa**: sem fonte pública grátis. 1 print por mês; o app avisa quando passar de 30 dias.
- **Dinheiro em espécie e vale-refeição sem notificação**: fale ou digite (🎤).

## Ligar a ingestão do Gmail (5 minutos, 1 vez só)

1. No app, aba **Automático** > **Ligar** e toque em **Copiar link de ingestão do Gmail** (o link termina em `?ingestao=CÓDIGO`; é o mesmo código secreto do link de captura — só o hash fica no banco).
2. No computador, abra **script.google.com** com a conta Google que recebe os e-mails do Itaú e crie um **Novo projeto**.
3. Apague o que estiver lá e cole o arquivo **`scripts/gmail-ingestao.gs`** (do repo). Salve.
4. No `CONFIG` do script, cole o link de ingestão em `LINK`.
5. No alto, escolha a função **ligar** e toque em **Executar**. Autorize a sua conta Google (o script só lê os e-mails do banco e manda para o seu link). Pronto: todo dia às 7h ele roda sozinho.

### A confirmar no seu Gmail

O remetente e o assunto exatos dos e-mails do Itaú variam. O padrão do script é:

```
newer_than:2d from:(itau.com.br) ("compra aprovada" OR "pix recebido" OR "pix enviado" OR "pagamento realizado" OR "débito" OR "transferência" OR "compra no cartão")
```

Se nenhum movimento chegar: abra um e-mail de aviso do Itaú, veja o remetente e o assunto, e ajuste `CONFIG.BUSCA` no topo do script. E-mails de código, senha e promoção são ignorados sozinhos.

## Como o endpoint funciona (para quem for mexer no código)

- `POST /api/prumo?ingestao=<código>` com JSON `{data, valor, descricao, tipo, estabelecimento?, instituicao?, confianca?}`.
- Autenticação: o código é o mesmo do link de captura (`donoDoCodigo`); sem ele, 401. Limite por minuto igual ao da captura (429). Nada aceita escrita anônima.
- O lançamento entra pelo mesmo caminho de validação do `doc_confirmar` (`normalizarLancamento`), ganha categoria por palavra-chave e pelas regras de `config/categorias`, e fica marcado `conferir: true` e `origem: 'gmail'`.
- **Nunca duplica**: o id é o hash do conteúdo (`idDe` = data | valor em centavos | estabelecimento | parcela). O mesmo e-mail mandado 2 vezes retorna `{repetido: true}`. Um total de fatura já gravado é recusado com 409.
- Cada ingestão grava `config/automatico.gmail_ultima` (data/hora) e `gmail_qtd` (total de movimentos).

## Como verificar se funcionou

- No app, aba **Automático**: "Gmail: última ingestão <data/hora> (<n> movimento(s))" — se mostrar a data de hoje, rodou.
- No Apps Script, menu **Execuções**: a função `lerBanco` deve aparecer 1x por dia, sem erro.
- Lançamentos novos aparecem na aba **Mês** marcados para conferir (é o comportamento normal: nada duvidoso vira dado confirmado em silêncio).

## Gatilhos agendados (já existem — nada novo para ligar)

- **Rotina 4x por dia**: GitHub Actions `.github/workflows/kf-rotina-automatica.yml` (`cron: '10 1,9,15,21 * * *'`, ~6h10, 12h10, 18h10 e 22h10 em Brasília). Roda `rotina_automatica` (contas fixas, recorrentes, cotações).
- **Gmail 1x por dia às 7h**: acionador do próprio Apps Script, criado pela função `ligar()` (fuso America/Sao_Paulo).
- Não foi criado nenhum Cloudflare Cron Trigger: a rotina já existe no GitHub Actions e o Gmail roda no Google. Criar um cron no Cloudflare gastaria CPU do plano grátis à toa (limite de 10 ms por execução cron) e não faria nada que esses dois já não façam.

## Testes

- `tests/contrato/finance-gmail-ingestao.test.js`: endpoint (200, repetido, 401, 400, 409 de fatura) + script do Apps Script num sandbox (Itaú entra, promoção e e-mail sem valor não entram, segunda rodada não reenvia).
- `tests/contrato/finance-cotacoes-bolsai.test.js` (bolsai) e `tests/contrato/finance-recorrentes.test.js` (recorrentes): ver os PRs de cada frente.
- Rodar antes de abrir PR: `node --test tests/contrato/finance-*.test.js` e `npm test`.

## Custos

R$ 0. Gmail + Apps Script (grátis), bolsai (200 req/dia grátis; a carteira usa ~14 req/dia), Brapi (grátis, fallback), GitHub Actions (grátis no plano do repo), Workers + D1 (plano grátis). Nenhum provedor pago foi ligado.
