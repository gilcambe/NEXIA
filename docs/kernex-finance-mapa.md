# KERNEX Finance — mapa (Fase 0 do plano de 09/12/2026)

## Onde fica
- O app se chama **Prumo** por dentro. Telas: `prumo/*.js` (sem framework, `MB.api(acao, dados)`).
- O servidor é `netlify/functions/prumo.js` + `netlify/functions/prumo-lib/*.js`. Roda no Worker `nexia`
  (`wrangler.jsonc`, `cloudflare/worker.js`), na rota `/api/prumo`. Cada pedido é `{ acao: '...' }`.
- O conector MCP (Muse/Claude/ChatGPT) lê o mesmo servidor: `netlify/functions/kernex-mcp.js`
  (`finance_resumo_mes` = ação `lanc_listar`).
- Testes: `tests/contrato/finance-*.test.js` (banco em memória). Rodar:
  `node --test tests/contrato/finance-*.test.js`.

## Banco (descoberta que muda o plano)
- **Não há tabelas SQL do Finance.** Os dados são documentos no estilo Firestore:
  `prumo_users/{uid}/{coleção}/{id}`. O `lib/firebase-lite` grava no Firestore grátis e, quando a cota acaba,
  no D1 `nexia-cortex` (tabela única `docs(path, parent, col, fields…)`, índice `docs_col(col, parent)`).
- Por isso os `CREATE INDEX` da seção 3 do plano não se aplicam como escritos. Cada coleção já é lida por
  `(col, parent)`; filtrar por mês é feito depois, em memória.
- O D1 `nexia-cortex` é dividido com o Cortex (fila, cotas das IAs). Os alertas de 87% de leituras não são
  só do Finance. Isso precisa de medição antes de mudar (Fase 2).

## Coleções do Finance (as principais)
| Coleção | Para que serve |
|---|---|
| `lancamentos` | gastos e entradas. Id = hash do conteúdo (`idDe`), fatura = `fat-AAAA-MM-DD-cartao` |
| `lancamentos_arquivados` | **novo**: cópias tiradas (motivo, quando, fatura que ficou). Desfazível |
| `auditoria` | uma linha por ação que grava (já existia, `prumo.js`, `ACAO_GRAVA`) |
| `carteira`, `historico` | investimentos e foto diária |
| `cartoes`, `regras`, `lotes`, `orcamento` (contas fixas) | cartões, categorias aprendidas, lotes de importação, fixas |

## O que do plano já existia antes desta correção
- Auditoria de toda gravação (T0.4).
- Exportar meus dados (`meus_dados_exportar`, T0.2 em parte; falta restaurar).
- Leitura de extrato OFX/CSV/QIF/CAMT/XLSX (`extrato.js`) e lotes de importação (`lotes.js`).
- Categoria aprendida quando a pessoa corrige (`aprender`/`aplicarRegras`, parte de T3.10–T3.11).
- Contas fixas (`orcamento.fixas`) e previsto do mês (`previsto.js`).
- Cotações com cache (`cotacoes.js`, Brapi grátis).
- Totais: `motor.totais` já soma só `despesa` e `receita`. Pagamento de fatura e Pix para si mesmo ficam fora.

## Feito nesta etapa (Fase 1)
- `prumo-lib/duplicidade.js`:
  - `fatura_duplicadas` só lê e mostra os pares;
  - `fatura_duplicada_remover` tira a cópia para `lancamentos_arquivados` (nunca a fatura `fat-*`);
  - `arquivado_desfazer` devolve a cópia;
  - `arquivados_listar` mostra o que foi tirado.
- `doc_confirmar` recusa gravar de novo o total de uma fatura já gravada (mesmo valor, até 7 dias).
- Tela Mês: cartão "Fatura lançada 2 vezes" com o botão "Tirar a cópia" (pergunta antes).
- Teste com os 11 lançamentos reais de dezembro (`finance-fatura-duplicada.test.js`):
  - antes: 6.785,39;
  - depois: 3.765,26, saldo -2.136,06;
  - desfazer volta.

## Feito nesta etapa (pagamento da fatura, 10/12)
- O dono paga a fatura no dia 30, no fechamento, mesmo vencendo só em janeiro. Pagamento e vencimento são
  datas separadas e ligadas: o pagamento (`pagamento_fatura`, fora dos totais) leva `fatura_id` + `pago_em` e
  a fatura (`categoria 'fatura'`) leva `pago_em` + `pagamento_id` — a tela mostra "paga em 30/12, vence em
  10/01". Pagar cedo não muda os totais do mês do pagamento nem duplica a fatura.
- `prumo-lib/faturas.js`: `fatura_pagar` (`{fatura_id | vencimento, pago_em, valor?}`; um pagamento por
  fatura — pagar de novo move/atualiza, não duplica; parcial não marca a fatura como paga);
  `fatura_pagamento_vincular` casa pagamentos antigos sem vínculo (mesmo valor, até 60 dias antes do
  vencimento ou 7 depois) — sem `aplicar: true` só sugere; `fatura_gravar` de novo preserva `pago_em`.
- `prumo-lib/documentos.js`: `normalizarLancamento` aceita `fatura_id`/`pago_em`; `doc_confirmar` com
  pagamento ligado marca a fatura como paga. `painel.js`: `proximas_contas` leva o `pago_em` da fatura.
- Testes: `tests/contrato/finance-fatura-pagamento.test.js` (6 testes, banco em memória).

## Divergência com o plano (decisão do dono)
- O plano pede "uma fatura por cartão + mês". Mas dezembro tem **duas** faturas do mesmo cartão (Itaú Uniclass
  Black): 06/12 (R$ 3.020,13) e 10/12 (R$ 628,13). O próprio plano diz para manter as duas.
- Com essa regra, uma apagaria a outra. Por isso ela **não** foi aplicada. Continua valendo "mesmo cartão +
  mesmo vencimento = mesma fatura" (já existia).
- `pluggy.js` (Meu Pluggy, marcado como grátis pelo dono em 20/11) existe. O plano proíbe Pluggy. Não foi
  mexido: precisa da palavra do dono.
