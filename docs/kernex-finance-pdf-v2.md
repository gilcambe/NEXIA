# Kernex Finance: PDF "Projeto Completo v2.0" (04/12/2026) x o que existe

O app é o **Prumo** (`prumo/` telas, `netlify/functions/prumo.js` + `prumo-lib/` servidor, API `/api/prumo`, Firestore `prumo_users/{uid}`).
Regra do dono: entra o que FALTA; o que já funciona não é refeito. Legenda: ✅ existe · 🆕 feito nesta entrega · ⏳ falta · 🚫 fora do escopo (PDF ou regra do dono).

## Pedido do dono: MEI e notas fiscais (🆕 04/12/2026, branch `nexia/pc3-finance-mei`)
- 🆕 Aba **MEI e notas** (`prumo/mei.js`, servidor `prumo-lib/mei.js`, teste `tests/contrato/finance-mei.test.js`):
  - cadastro da MEI: CNPJ conferido, atividade, abertura, valor do DAS, limite e empregado;
  - **importar XML** de NF-e, NFC-e, NFS-e padrão nacional e NFS-e ABRASF (vários de uma vez);
  - nota lançada à mão;
  - emitida ou recebida é decidida pelo CNPJ;
  - reimportar não duplica (chave fiscal ou tipo+emitente+série+número), e o hash do arquivo fica guardado;
  - XML com DOCTYPE/ENTITY é recusado (proteção contra XXE).
- 🆕 Faturamento do ano contra o limite:
  - o limite é proporcional no ano de abertura;
  - alertas em 80%, 100% e 120%;
  - nota cancelada e nota recebida ficam fora da soma;
  - receitas sem nota entram por mês;
  - a soma é feita em centavos inteiros.
- 🆕 DAS: calendário (vence dia 20 do mês seguinte), marcar pago um a um ou todos os atrasados, e alerta de atraso e de vencimento próximo.
- 🆕 DASN-SIMEI: prazo de 31/05, receita do ano anterior separada em comércio+indústria e serviços, e a marcação "já entreguei".
- 🆕 Relatório Mensal das Receitas Brutas em CSV, com 12 meses e proteção contra fórmula.
- 🆕 Conciliação explicável nota ↔ lançamento:
  - critérios: valor, data, nome e perfil PJ;
  - cada sugestão mostra os motivos e a confiança;
  - liga só quando a pessoa confirma;
  - "Criar lançamento da empresa" gera um lançamento PJ ligado à nota, sem duplicar.
- 🚫 Emitir nota, pagar DAS ou transmitir declaração (PDF: fora do escopo inicial; exige habilitação). O app mostra onde fazer.
- ⏳ Buscar notas automaticamente na SEFAZ/ADN: exige certificado digital A1/A3 e habilitação. Até lá, entram por XML.
- SUPOSIÇÃO: o limite do MEI é R$ 81.000 por ano (R$ 6.750 por mês na abertura). O campo é editável. Validar se a lei mudar.

## Módulos do PDF (seção 1 e 9)
| Módulo | Estado |
|---|---|
| Dashboard | ✅ Início (`painel_resumo`), gráficos, alertas |
| Financeiro (contas, lançamentos, categorias, parcelas, recorrência) | ✅ Lançar, documentos, previsto, categorias que aprendem |
| Cartões e faturas (sem dupla contagem) | ✅ cartões, faturas (`faturas.js`) |
| Fiscal | 🆕 notas MEI/PJ por XML; ✅ pasta anual para o contador (Impostos) |
| Obrigações / calendário | ✅ calendário, A pagar, alertas de vencimento |
| Conciliação | 🆕 nota ↔ lançamento; ⏳ comprovante ↔ obrigação |
| Relatórios | ✅ relatório anual CSV/PDF; 🆕 relatório mensal MEI; ⏳ DRE gerencial e centro de custo |
| Alexa Finance (texto e voz) | ✅ Assistente com voz (`assistente.js`, `frase.js`, ditado em `lancar.js`); ⏳ trocar o nome para "Alexa Finance" (decisão do dono: o nome lembra a Amazon) |
| Administração / auditoria | ✅ cadastros, privacidade, backup (`prumo-backup.js`); ⏳ log de auditoria append-only por pessoa |

## Integrações (seção 5)
- ✅ Extrato OFX/CSV com deduplicação; ⏳ QIF/CAMT (o teste de contrato já existe e o código falta); ⏳ XLSX.
- ✅ Open Finance pelo Meu Pluggy (grátis, `pluggy.js`). 🚫 Scraping ou senha de banco: nunca.
- ✅ Print, PDF e imagem lidos pela IA grátis, com prévia e confirmação.

## Arquitetura do PDF (seções 3, 4, 8 e 14)
O PDF sugere Next.js, FastAPI, PostgreSQL, Docker, Ollama e Whisper. **Não foi adotado:** a regra do dono é tudo grátis (Cloudflare Worker + Firestore/D1), e a stack atual está no ar. Trocar a stack seria reescrever um sistema que funciona. Os princípios do PDF já valem no Prumo:
- isolamento por pessoa;
- deduplicação e idempotência;
- dinheiro arredondado em centavos;
- escrita da IA só com confirmação;
- dados demo marcados;
- segredos fora do Git.

## Próximos itens (ordem sugerida)
1. QIF/CAMT no extrato (contrato pronto).
2. DRE gerencial e centro de custo para PJ/MEI.
3. Log de auditoria por pessoa.
4. Importar XLSX.
5. Alertas de MEI (DAS e limite) também na aba Alertas e por e-mail.
6. Nome "Alexa Finance": precisa de decisão do dono.
