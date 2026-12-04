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

## Conversa: "WhatsApp interno" com agente IA (🆕 04/12/2026)
- Aba **Conversa** (`prumo/conversa.js`, servidor `prumo-lib/agente.js`, teste `tests/contrato/finance-conversa.test.js`):
  - funciona como o Meu Assessor no WhatsApp, só que dentro do app;
  - recebe texto, **áudio** (gravar e enviar), foto, print, PDF e XML de nota;
  - pelo botão **Compartilhar** do celular, texto e XML vão direto para a Conversa.
- Áudio vira texto de graça: Whisper da Cloudflare primeiro, Gemini de reserva. O áudio não é guardado, só a transcrição.
- O agente identifica, por regras fixas primeiro e IA grátis só como reserva:
  - gasto e receita;
  - perguntas (quanto gastei hoje, ontem, na semana ou no mês; quais contas vencem; comparar com o mês passado);
  - DAS pago, nota emitida e faturamento do MEI;
  - busca de notas;
  - comprovante, fatura ou PDF (pelo leitor de documentos);
  - XML de nota;
  - pedido de relatório em PDF.
- Toda gravação aparece como prévia com **Confirmar/Cancelar**. A confirmação só executa ações de uma lista fechada.
- A IA só classifica e nunca grava; um valor absurdo é recusado.
- Há um botão para ler as respostas em voz alta (voz do próprio celular, grátis).

## Captura automática sem nada pago (🆕 04/12/2026)
- Saiu o MacroDroid: a versão grátis dele limita o uso. Entraram:
  - **Android**: Automate (LlamaLab), grátis até 30 blocos ativos; o fluxo usa 3;
  - **iPhone**: app Atalhos (automação "Mensagem" com o SMS do banco → POST no link pessoal);
  - **qualquer celular**: Compartilhar → Conversa.
- O link de captura e a regra "entra marcado para conferir" não mudaram.

## Módulos do PDF (seção 1 e 9)
| Módulo | Estado |
|---|---|
| Dashboard | ✅ Início (`painel_resumo`), gráficos, alertas |
| Financeiro (contas, lançamentos, categorias, parcelas, recorrência) | ✅ Lançar, documentos, previsto, categorias que aprendem |
| Cartões e faturas (sem dupla contagem) | ✅ cartões, faturas (`faturas.js`) |
| Fiscal | 🆕 notas MEI/PJ por XML; ✅ pasta anual para o contador (Impostos) |
| Obrigações / calendário | ✅ calendário, A pagar, alertas de vencimento |
| Conciliação | 🆕 nota ↔ lançamento; comprovante entra pela Conversa/Documentos e vira lançamento; ⏳ comprovante ↔ conta prevista |
| Relatórios | ✅ relatório anual CSV/PDF (também pela Conversa); 🆕 relatório mensal MEI; 🆕 DRE gerencial (caixa) com centro de custo e CSV (`prumo-lib/dre.js`) |
| Alexa Finance (texto e voz) | 🆕 Conversa com áudio, transcrição grátis, resposta falada e confirmação; ✅ Assistente antigo continua; ⏳ nome "Alexa Finance" precisa de decisão do dono (é marca da Amazon) |
| Administração / auditoria | ✅ cadastros, privacidade, backup; 🆕 auditoria: toda gravação registra ação, hora, resultado e origem, sem valores, visível em Perfil → Histórico de alterações |

## Integrações (seção 5)
- ✅ Extrato OFX/CSV com deduplicação; 🆕 QIF, CAMT.053 (XML) e XLSX (zip lido sem biblioteca). XML de nota mandado como extrato recebe um aviso para ir à aba MEI.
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

## Próximos itens
1. Nome "Alexa Finance": "Alexa" é marca da Amazon. Precisa de decisão do dono (sugestão: "Kexa" ou "Assistente Kernex").
2. Conciliação de comprovante com a conta prevista (marcar a conta como paga sozinha).
3. Buscar notas direto na SEFAZ/ADN: exige certificado digital e habilitação. Por enquanto entram por XML.
