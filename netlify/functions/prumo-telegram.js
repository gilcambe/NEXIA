'use strict';

const { Bot, InlineKeyboard, webhookCallback } = require('grammy');
const {
  validarCodigoVincular,
  obterUsuarioPorChatId,
  desvincularChatId,
  salvarLancamentoTelegram,
  processarPerguntaTelegram,
  processarDocumentoTelegram,
  transcreverAudioGroq,
} = require('./prumo-lib/telegram');

const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET || '';

let botInstance = null;

function criarBot() {
  if (botInstance) return botInstance;
  if (!botToken) return null;

  const bot = new Bot(botToken);

  // /start ou /start CODIGO
  bot.command('start', async (ctx) => {
    const texto = (ctx.match || '').trim();
    const chatId = ctx.chat?.id;

    if (!chatId) return;

    if (!texto) {
      const vinculo = await obterUsuarioPorChatId(chatId).catch(() => null);
      if (vinculo) {
        await ctx.reply(
          'Olá! Sua conta do Kernex Finance já está ligada a este Telegram.\n\n' +
          'Você pode me enviar gastos por texto ou áudio (ex: "Gastei 42 no almoço"), fotos de comprovantes, PDFs de extrato ou fazer perguntas como "Quanto gastei este mês?".'
        );
      } else {
        await ctx.reply(
          'Olá! Para ligar este robô ao Kernex Finance:\n' +
          '1. Abra o app Kernex Finance e vá em Perfil.\n' +
          '2. Toque em "Ligar Telegram" para gerar seu código de 6 dígitos.\n' +
          '3. Envie aqui: /start SEU_CODIGO'
        );
      }
      return;
    }

    // Validação de código de 6 dígitos
    const codigo = texto.replace(/\D/g, '').slice(0, 6);
    try {
      const res = await validarCodigoVincular(codigo, chatId);
      if (res && res.sucesso) {
        await ctx.reply('✅ Conta conectada com sucesso ao Kernex Finance! Agora você pode registrar despesas, enviar áudios, fotos de recibos ou consultar suas finanças.');
      } else {
        await ctx.reply('⚠️ Código inválido ou expirado. Gere um novo código na aba Perfil do Kernex Finance.');
      }
    } catch (err) {
      await ctx.reply('⚠️ Erro ao vincular conta: ' + (err.message || 'tente novamente mais tarde.'));
    }
  });

  bot.command('desligar', async (ctx) => {
    const chatId = ctx.chat?.id;
    if (!chatId) return;
    try {
      await desvincularChatId(chatId);
      await ctx.reply('Sua conta do Telegram foi desvinculada do Kernex Finance.');
    } catch {
      await ctx.reply('Não foi possível desvincular agora.');
    }
  });

  bot.command('ajuda', async (ctx) => {
    await ctx.reply(
      '🤖 *Kernex Finance Telegram*\n\n' +
      '• *Lançar gastos:* "Almoço 35", "Uber 22 no crédito", "Gastei 50 no mercado"\n' +
      '• *Áudio:* Mande uma mensagem de voz falando seu gasto ou pergunta.\n' +
      '• *Comprovantes:* Envie foto do recibo ou PDF do extrato.\n' +
      '• *Perguntas:* "Quanto tenho disponível?", "Qual foi minha maior despesa?"\n' +
      '• /desligar para desvincular seu Telegram.',
      { parse_mode: 'Markdown' }
    );
  });

  // Callbacks dos botões inline (Gravar / Corrigir)
  bot.on('callback_query:data', async (ctx) => {
    const data = ctx.callbackQuery.data || '';
    const chatId = ctx.chat?.id;
    await ctx.answerCallbackQuery().catch(() => {});

    if (data.startsWith('gravar:')) {
      const idTemp = data.replace('gravar:', '');
      try {
        const res = await salvarLancamentoTelegram(chatId, idTemp);
        await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
        await ctx.reply(`✅ Lançamento gravado: ${res.titulo} (R$ ${Number(res.valor || 0).toFixed(2)})`);
      } catch (e) {
        await ctx.reply('⚠️ Erro ao gravar lançamento: ' + (e.message || 'tente novamente.'));
      }
    } else if (data.startsWith('corrigir:')) {
      await ctx.reply('Para corrigir, basta enviar o valor e a categoria novamente (ex: "Almoço 45 no débito").');
    }
  });

  // Mensagens de áudio / voz
  bot.on(['message:voice', 'message:audio'], async (ctx) => {
    const chatId = ctx.chat?.id;
    const vinculo = await obterUsuarioPorChatId(chatId).catch(() => null);
    if (!vinculo) {
      await ctx.reply('Você ainda não ligou sua conta do Kernex Finance. Vá em Perfil › "Ligar Telegram" no app e envie /start CODIGO.');
      return;
    }

    try {
      await ctx.replyWithChatAction('typing');
      const voice = ctx.message.voice || ctx.message.audio;
      const file = await ctx.api.getFile(voice.file_id);
      const fileUrl = `https://api.telegram.org/file/bot${botToken}/${file.file_path}`;

      const texto = await transcreverAudioGroq(fileUrl);
      if (!texto || !texto.trim()) {
        await ctx.reply('Não consegui entender o áudio. Pode tentar falar mais perto ou enviar por texto?');
        return;
      }

      await ctx.reply(`🎤 _Entendi:_ "${texto}"`, { parse_mode: 'Markdown' });
      await processarTextoMensagem(ctx, texto, vinculo);
    } catch (e) {
      await ctx.reply('⚠️ Erro ao processar áudio: ' + (e.message || 'tente novamente'));
    }
  });

  // Documentos e fotos (recibos, notas, PDF)
  bot.on(['message:document', 'message:photo'], async (ctx) => {
    const chatId = ctx.chat?.id;
    const vinculo = await obterUsuarioPorChatId(chatId).catch(() => null);
    if (!vinculo) {
      await ctx.reply('Vincule sua conta primeiro enviando /start CODIGO gerado na aba Perfil.');
      return;
    }

    try {
      await ctx.replyWithChatAction('upload_document');
      let fileId = null;
      let nomeArquivo = 'comprovante';

      if (ctx.message.photo && ctx.message.photo.length) {
        const maiorFoto = ctx.message.photo[ctx.message.photo.length - 1];
        fileId = maiorFoto.file_id;
        nomeArquivo = 'foto.jpg';
      } else if (ctx.message.document) {
        fileId = ctx.message.document.file_id;
        nomeArquivo = ctx.message.document.file_name || 'documento';
      }

      if (!fileId) {
        await ctx.reply('Arquivo não encontrado.');
        return;
      }

      const file = await ctx.api.getFile(fileId);
      const fileUrl = `https://api.telegram.org/file/bot${botToken}/${file.file_path}`;

      const res = await processarDocumentoTelegram(vinculo, fileUrl, nomeArquivo);
      if (res && res.sucesso) {
        await ctx.reply(`🧾 Recebido! ${res.mensagem || 'Documento processado com sucesso.'}`);
      } else {
        await ctx.reply('Recebi o documento, mas não foi possível ler os lançamentos automaticamente.');
      }
    } catch (err) {
      await ctx.reply('⚠️ Falha ao ler documento: ' + (err.message || 'formato não suportado.'));
    }
  });

  // Mensagens de texto gerais
  bot.on('message:text', async (ctx) => {
    const texto = ctx.message.text.trim();
    if (texto.startsWith('/')) return; // outros comandos não tratados

    const chatId = ctx.chat?.id;
    const vinculo = await obterUsuarioPorChatId(chatId).catch(() => null);
    if (!vinculo) {
      await ctx.reply('Para usar o robô, ligue sua conta primeiro. Gere um código no app (Perfil › "Ligar Telegram") e me mande /start CODIGO.');
      return;
    }

    await processarTextoMensagem(ctx, texto, vinculo);
  });

  return bot;
}

async function processarTextoMensagem(ctx, texto, vinculo) {
  let interpretarFrase;
  try {
    const modFrase = require('../../prumo-lib/frase');
    interpretarFrase = modFrase.interpretarFrase || modFrase;
  } catch {
    interpretarFrase = null;
  }

  const interpretado = typeof interpretarFrase === 'function' ? interpretarFrase(texto) : null;
  const isGasto = interpretado && (interpretado.tipo === 'despesa' || interpretado.tipo === 'receita' || interpretado.valor > 0);

  if (isGasto) {
    const teclado = new InlineKeyboard()
      .text('Gravar', `gravar:${interpretado.tempId || Date.now()}`)
      .text('Corrigir', `corrigir:${interpretado.tempId || Date.now()}`);

    const sinal = interpretado.tipo === 'receita' ? '+' : '−';
    const msg = `📝 *Lançamento detectado*\n\n` +
      `• *Descrição:* ${interpretado.descricao || 'Sem descrição'}\n` +
      `• *Valor:* ${sinal} R$ ${Number(interpretado.valor || 0).toFixed(2)}\n` +
      (interpretado.categoria ? `• *Categoria:* ${interpretado.categoria}\n` : '') +
      (interpretado.contaOuCartao ? `• *Forma:* ${interpretado.contaOuCartao}\n` : '') +
      `\nDeseja confirmar a gravação?`;

    await ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: teclado });
  } else {
    // Tratar como pergunta para o assistente
    await ctx.replyWithChatAction('typing');
    try {
      const resp = await processarPerguntaTelegram(vinculo, texto);
      if (resp && resp.resposta) {
        let msg = resp.resposta;
        if (resp.fonte) msg += `\n\n_Fonte: ${resp.fonte}_`;
        await ctx.reply(msg, { parse_mode: 'Markdown' });
      } else {
        await ctx.reply('Não consegui encontrar essa resposta no momento.');
      }
    } catch (e) {
      await ctx.reply('⚠️ Não consegui processar a pergunta: ' + (e.message || 'tente novamente.'));
    }
  }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, status: botToken ? 'ativo' : 'sem_token' }),
    };
  }

  // 1. Verificar header de segredo se configurado
  if (secretToken) {
    const recebido =
      event.headers['x-telegram-bot-api-secret-token'] ||
      event.headers['X-Telegram-Bot-Api-Secret-Token'];
    if (recebido !== secretToken) {
      return { statusCode: 403, body: JSON.stringify({ error: 'Acesso negado' }) };
    }
  }

  const bot = criarBot();
  if (!bot) {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: false, aviso: 'TELEGRAM_BOT_TOKEN não configurado' }),
    };
  }

  try {
    const handleWebhook = webhookCallback(bot, 'aws-lambda');
    return await handleWebhook(event);
  } catch (err) {
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: err.message }),
    };
  }
};
