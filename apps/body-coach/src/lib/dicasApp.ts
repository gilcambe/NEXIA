// Dicas do app (10/12/2026): um pop-up por dia mostrando UMA função que a pessoa ainda não usou.
// Some sozinha quando a pessoa já abriu aquela tela. Puro (o armazenamento fica em funções pequenas no fim).
export interface DicaApp { id: string; icone: string; cor: string; titulo: string; texto: string; rota: string; botao?: string; usou?: string[] }

const g = (a: string, b: string) => `linear-gradient(140deg,${a},${b})`;

export const DICAS_ALUNO: DicaApp[] = [
  { id: 'camera', icone: 'ri-user-voice-line', cor: g('#f97316', '#c2410c'), titulo: 'Um personal pela câmera', texto: 'Apoie o celular, faça o exercício e ele conta as repetições, corrige a postura falando e dá nota para a execução.', rota: '/ferramentas/contador' },
  { id: 'raiox', icone: 'ri-scan-2-line', cor: g('#10b981', '#047857'), titulo: 'Raio-X do prato', texto: 'Tire foto do prato: a IA mostra as calorias e a proteína de cada comida e o que falta para a sua meta.', rota: '/ferramentas/raio-x' },
  { id: 'bolso', icone: 'ri-headphone-line', cor: g('#334155', '#0f172a'), titulo: 'Treine sem tocar no celular', texto: 'No modo bolso você diz "feito", "próximo" ou "descanso" e o app conduz o treino só pela voz.', rota: '/workout?bolso=1', usou: ['/workout?bolso'] },
  { id: 'disputas', icone: 'ri-trophy-line', cor: g('#7c3aed', '#db2777'), titulo: 'Desafie os amigos', texto: 'Crie uma disputa de 30 dias: quem treinar mais dias ganha. Tem placar, feed com km e calorias e certificado de campeão.', rota: '/ferramentas/disputas' },
  { id: 'gemeo', icone: 'ri-user-shared-line', cor: g('#14b8a6', '#0f766e'), titulo: 'Seu gêmeo digital', texto: 'E se você dormisse mais ou cortasse o açúcar? Mexa nos hábitos e veja o seu corpo mudar na hora.', rota: '/ferramentas/gemeo' },
  { id: 'aparelho', icone: 'ri-camera-lens-line', cor: g('#3b82f6', '#1d4ed8'), titulo: 'Não sabe usar um aparelho?', texto: 'Aponte a câmera para ele: o app diz o nome, como usar, os erros comuns e a carga para começar.', rota: '/ferramentas/aparelho' },
  { id: 'idade', icone: 'ri-hourglass-2-line', cor: g('#6366f1', '#1e1b4b'), titulo: 'Quantos anos tem o seu corpo?', texto: 'Descubra a idade do seu corpo e o que fazer para ficar mais jovem. Depois poste e desafie os amigos.', rota: '/ferramentas/idade-corpo' },
  { id: 'corrida', icone: 'ri-run-line', cor: g('#f59e0b', '#b45309'), titulo: 'Corra contra o seu recorde', texto: 'Na corrida com GPS, um fantasma corre no seu melhor ritmo e o coach no fone fala o ritmo a cada km.', rota: '/ferramentas/corrida' },
  { id: 'dor', icone: 'ri-first-aid-kit-line', cor: g('#0d9488', '#115e59'), titulo: 'Doeu algo?', texto: 'Conte onde dói: o app tira do treino de hoje os exercícios que forçam a região e avisa o seu coach.', rota: '/ferramentas/dor' },
  { id: 'cidade', icone: 'ri-building-4-line', cor: g('#0ea5e9', '#6366f1'), titulo: 'O mais ativo da cidade', texto: 'Cada dia treinado vale 1 ponto no ranking da sua cidade. Veja a sua posição neste mês.', rota: '/ferramentas/cidade' },
  { id: 'corpo-vivo', icone: 'ri-body-scan-line', cor: g('#a855f7', '#6d28d9'), titulo: 'Corpo vivo', texto: 'Veja no seu corpo quais músculos estão prontos para treinar e quais ainda estão recuperando.', rota: '/ferramentas/corpo-vivo' },
  { id: 'futuro', icone: 'ri-time-line', cor: g('#ec4899', '#be185d'), titulo: 'Você em 12 semanas', texto: 'Arraste e veja como o seu corpo fica se mantiver o ritmo atual da balança.', rota: '/ferramentas/futuro' },
  { id: 'antes-depois', icone: 'ri-contrast-2-line', cor: g('#f43f5e', '#9f1239'), titulo: 'Antes e depois pronto', texto: 'Escolha duas fotos e o app monta um post com o que mudou, pronto para o Instagram.', rota: '/ferramentas/antes-depois' },
  { id: 'hyrox', icone: 'ri-fire-line', cor: g('#f59e0b', '#b91c1c'), titulo: 'Treine para o Hyrox', texto: 'Simulado cronometrado das 8 estações, a prova explicada e um plano de 8 semanas.', rota: '/ferramentas/hyrox' },
  { id: 'treinos-prontos', icone: 'ri-play-circle-line', cor: g('#22c55e', '#15803d'), titulo: 'Treinos prontos guiados', texto: 'HIIT, abdômen, yoga, 60+, gestante, em casa... Escolha e o app guia por voz.', rota: '/ferramentas/treinos-prontos' },
  { id: 'lista', icone: 'ri-shopping-cart-2-line', cor: g('#eab308', '#a16207'), titulo: 'Lista de compras da dieta', texto: 'A sua dieta da semana vira lista de mercado, com carrinho para comprar online.', rota: '/ferramentas/lista-compras' },
  { id: 'mapa', icone: 'ri-map-pin-line', cor: g('#06b6d4', '#0e7490'), titulo: 'Academias perto de você', texto: 'Veja academias, parques e pistas por perto, com nota, preço e horário cheio de quem treina lá.', rota: '/ferramentas/mapa' },
  { id: 'loja', icone: 'ri-store-2-line', cor: g('#f97316', '#9a3412'), titulo: 'Loja fitness', texto: 'Suplementos, acessórios e tênis recomendados para o seu objetivo, direto na Amazon e no Mercado Livre.', rota: '/ferramentas/loja' },
  { id: 'personais', icone: 'ri-user-search-line', cor: g('#0ea5e9', '#1e40af'), titulo: 'Encontre um personal', texto: 'Busque profissionais por cidade e especialidade, inclusive quem atende online.', rota: '/ferramentas/personais' },
  { id: 'relogio', icone: 'ri-heart-pulse-line', cor: g('#ef4444', '#991b1b'), titulo: 'Conecte o relógio', texto: 'Ligue uma cinta ou relógio com Bluetooth e veja batimentos e calorias reais no treino.', rota: '/ferramentas/relogio' },
  { id: 'evolucao-carga', icone: 'ri-line-chart-line', cor: g('#8b5cf6', '#5b21b6'), titulo: 'Sua carga subiu?', texto: 'Veja o gráfico de cada exercício e quanto você ficou mais forte.', rota: '/ferramentas/evolucao-carga' },
  { id: 'conquistas', icone: 'ri-medal-line', cor: g('#facc15', '#ca8a04'), titulo: 'Conquistas e nível', texto: 'Cada treino dá pontos. Veja suas medalhas, sequência de dias e o próximo nível.', rota: '/ferramentas/conquistas' },
  { id: 'jejum', icone: 'ri-timer-line', cor: g('#64748b', '#334155'), titulo: 'Jejum intermitente', texto: 'Cronômetro do jejum com as fases do corpo e aviso quando acabar.', rota: '/ferramentas/jejum' },
  { id: 'saude', icone: 'ri-stethoscope-line', cor: g('#e11d48', '#9f1239'), titulo: 'Pressão e glicemia', texto: 'Anote pressão, glicemia e exames e acompanhe tudo num gráfico.', rota: '/ferramentas/saude' },
  { id: 'viagem', icone: 'ri-suitcase-line', cor: g('#0891b2', '#155e75'), titulo: 'Viajando?', texto: 'O modo viagem monta um treino no quarto do hotel com o tempo que você tiver.', rota: '/ferramentas/viagem' },
  { id: 'avisos', icone: 'ri-notification-3-line', cor: g('#f97316', '#ea580c'), titulo: 'Ligue os lembretes', texto: 'Receba aviso de treino, água e mensagens do coach no celular.', rota: '/avisos' },
  { id: 'indique', icone: 'ri-gift-line', cor: g('#d946ef', '#86198f'), titulo: 'Indique e ganhe', texto: 'Mande o seu link para um amigo: quando ele entrar, vocês dois ganham dias de acesso.', rota: '/ferramentas/indique' },
  { id: 'coach-ia', icone: 'ri-robot-2-line', cor: g('#7c3aed', '#4c1d95'), titulo: 'Pergunte ao coach de IA', texto: 'O botão "Coach" responde dúvidas de treino, dieta e descanso a qualquer hora.', rota: '/', botao: 'Entendi' },
];

export const DICAS_COACH: DicaApp[] = [
  { id: 'c-carteira', icone: 'ri-robot-2-line', cor: g('#8b5cf6', '#5b21b6'), titulo: 'Agente da carteira', texto: 'Em "Alunos", toque em "Analisar": a IA diz com quem falar primeiro e já deixa a mensagem pronta.', rota: '/coach/alunos', botao: 'Ver meus alunos', usou: ['/coach/alunos?ia'] },
  { id: 'c-clone', icone: 'ri-magic-line', cor: g('#a78bfa', '#6d28d9'), titulo: 'A IA responde no seu estilo', texto: 'Na Conversa, toque na varinha: a IA escreve a resposta do seu jeito. Você revisa e envia.', rota: '/chat', usou: ['/chat?clone'] },
  { id: 'c-modelos', icone: 'ri-file-copy-2-line', cor: g('#0ea5e9', '#0369a1'), titulo: 'Uma ficha para vários alunos', texto: 'Crie um modelo de treino ou dieta e aplique em muitos alunos de uma vez.', rota: '/coach/modelos' },
  { id: 'c-aula', icone: 'ri-live-line', cor: g('#ef4444', '#991b1b'), titulo: 'Dê aula ao vivo', texto: 'Abra uma sala de vídeo grátis e todos os seus alunos recebem o link na Conversa.', rota: '/ferramentas/aula' },
  { id: 'c-financeiro', icone: 'ri-money-dollar-circle-line', cor: g('#10b981', '#047857'), titulo: 'Receba por Pix', texto: 'Cadastre a sua chave Pix, veja quem pagou e mande lembrete de cobrança com um toque.', rota: '/coach/financeiro' },
  { id: 'c-marca', icone: 'ri-palette-line', cor: g('#f97316', '#c2410c'), titulo: 'O app com a sua marca', texto: 'Coloque logo, nome e cor. E ligue "Aparecer em Encontre um personal" para ganhar alunos novos.', rota: '/coach/marca' },
  { id: 'c-programas', icone: 'ri-store-2-line', cor: g('#eab308', '#a16207'), titulo: 'Venda treinos prontos', texto: 'Monte programas e venda numa loja com o seu link.', rota: '/coach/programas' },
  { id: 'c-demonstracoes', icone: 'ri-video-add-line', cor: g('#06b6d4', '#0e7490'), titulo: 'Grave suas demonstrações', texto: 'Grave você fazendo o exercício: o vídeo aparece para todos os seus alunos.', rota: '/coach/demonstracoes' },
  { id: 'c-anamnese', icone: 'ri-questionnaire-line', cor: g('#64748b', '#334155'), titulo: 'Anamnese do seu jeito', texto: 'Escolha as perguntas que o aluno responde ao entrar: saúde, lesões e objetivo.', rota: '/coach/anamnese' },
  { id: 'c-evolucao', icone: 'ri-line-chart-line', cor: g('#ec4899', '#be185d'), titulo: 'Evolução dos alunos', texto: 'Peso, medidas, fotos e cargas de cada aluno, com relatório pronto para mandar.', rota: '/coach/evolucao' },
  { id: 'c-convites', icone: 'ri-user-add-line', cor: g('#f97316', '#9a3412'), titulo: 'Traga a sua lista de alunos', texto: 'Mande o seu link pelo WhatsApp: quem entrar já vira seu aluno.', rota: '/coach/convites' },
];

export const dicasDo = (papel: string | null) => (papel === 'coach' ? DICAS_COACH : DICAS_ALUNO);

export interface EstadoDicas { ultimoDia: string; vezes: Record<string, number>; nunca: string[]; desligadas: boolean }
export const ESTADO_VAZIO: EstadoDicas = { ultimoDia: '', vezes: {}, nunca: [], desligadas: false };
const MAX_VEZES = 2;

// Já usou a função? Basta ter aberto a rota (ou uma das rotas de "usou").
export function jaUsou(d: DicaApp, rotas: string[]): boolean {
  const alvos = d.usou ?? [d.rota.split('?')[0]];
  return alvos.some((a) => a !== '/' && rotas.some((r) => r.startsWith(a)));
}

// A próxima dica: no máximo uma por dia; pula o que a pessoa já usou, dispensou ou já viu 2 vezes.
// Gira a lista: começa pela que foi vista menos vezes, na ordem de prioridade.
export function proximaDica(papel: string | null, rotas: string[], e: EstadoDicas, hoje: string): DicaApp | null {
  if (e.desligadas || e.ultimoDia === hoje) return null;
  const cand = dicasDo(papel).filter((d) => !e.nunca.includes(d.id) && (e.vezes[d.id] ?? 0) < MAX_VEZES && !jaUsou(d, rotas));
  if (!cand.length) return null;
  const menos = Math.min(...cand.map((d) => e.vezes[d.id] ?? 0));
  return cand.find((d) => (e.vezes[d.id] ?? 0) === menos) ?? null;
}

// Quantas funções a pessoa ainda não conhece (para o "faltam X").
export const faltam = (papel: string | null, rotas: string[]) => dicasDo(papel).filter((d) => !jaUsou(d, rotas)).length;

// ---- armazenamento no aparelho ----
const ROTAS = 'bc_rotas_usadas';
const ESTADO = 'bc_dicas_app';
export function rotasUsadas(): string[] { try { const v = JSON.parse(localStorage.getItem(ROTAS) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
export function registrarRota(rota: string): void {
  try {
    const l = rotasUsadas();
    if (l.includes(rota)) return;
    localStorage.setItem(ROTAS, JSON.stringify([...l, rota].slice(-300)));
  } catch { /* sem armazenamento */ }
}
export function lerEstado(): EstadoDicas { try { return { ...ESTADO_VAZIO, ...JSON.parse(localStorage.getItem(ESTADO) || '{}') }; } catch { return { ...ESTADO_VAZIO }; } }
export function salvarEstado(e: EstadoDicas): void { try { localStorage.setItem(ESTADO, JSON.stringify(e)); } catch { /* sem armazenamento */ } }
