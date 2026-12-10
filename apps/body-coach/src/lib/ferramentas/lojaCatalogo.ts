// Catálogo grande da loja (09/12/2026): centenas de itens por busca com o código de afiliado.
// Cada item vira um link de busca da Amazon / Mercado Livre com o código da NEXIA: comissão em qualquer compra da busca.
import type { CategoriaLoja, ProdutoLoja } from './loja';

type Item = [nome: string, busca: string, porque: string];
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
function grupo(categoria: CategoriaLoja, icone: string, tags: string[], itens: Item[]): ProdutoLoja[] {
  return itens.map(([nome, busca, porque]) => ({ id: `c-${slug(nome)}`, nome, categoria, busca, porque, icone, tags }));
}

export const CATALOGO: ProdutoLoja[] = [
  ...grupo('Vitaminas e saúde', 'ri-capsule-line', ['saude'], [
    ['Vitamina C 1g', 'vitamina c 1g efervescente', 'Imunidade, principalmente no inverno.'], ['Complexo B', 'complexo b capsulas', 'Energia e sistema nervoso.'], ['Vitamina B12', 'vitamina b12 metilcobalamina', 'Importante para quem come pouca carne.'],
    ['Vitamina K2 + D3', 'vitamina k2 d3', 'Leva o cálcio para os ossos.'], ['Ferro quelato', 'ferro quelato capsulas', 'Só com exame mostrando ferro baixo.'], ['Cálcio', 'calcio citrato capsulas', 'Ossos fortes, principalmente após os 50.'],
    ['Ácido fólico', 'acido folico 5mg', 'Indicado para quem planeja gravidez (com médico).'], ['Polivitamínico feminino', 'polivitaminico feminino', 'Básico do dia para mulheres.'], ['Polivitamínico masculino', 'polivitaminico masculino', 'Básico do dia para homens.'],
    ['Polivitamínico 50+', 'polivitaminico 50 mais', 'Pensado para quem tem mais de 50.'], ['Probiótico', 'probiotico capsulas', 'Intestino e digestão.'], ['Fibra solúvel', 'fibra soluvel po', 'Intestino regular e saciedade.'],
    ['Psyllium', 'psyllium 500g', 'Fibra que dá saciedade.'], ['Coenzima Q10', 'coenzima q10 capsulas', 'Energia das células.'], ['Cúrcuma', 'curcuma capsulas', 'Anti-inflamatório natural.'],
    ['Selênio', 'selenio quelato', 'Tireoide e antioxidante.'], ['Vitamina E', 'vitamina e 400ui', 'Antioxidante.'], ['Biotina', 'biotina 10mg', 'Cabelo e unhas.'],
    ['Colágeno tipo 2', 'colageno tipo 2 uc-ii', 'Articulações e cartilagem.'], ['Glucosamina e condroitina', 'glucosamina condroitina', 'Articulações de quem treina pesado.'], ['Spirulina', 'spirulina capsulas', 'Proteína e minerais.'],
    ['Chá verde em cápsulas', 'cha verde capsulas', 'Antioxidante com um pouco de cafeína.'], ['Óleo de coco', 'oleo de coco extra virgem', 'Para cozinhar com sabor.'], ['Ashwagandha', 'ashwagandha capsulas', 'Ajuda com o estresse.'],
    ['Termômetro digital', 'termometro digital', 'Básico da farmácia de casa.'], ['Medidor de pressão', 'medidor de pressao digital braco', 'Acompanhe a pressão em casa.'], ['Oxímetro', 'oximetro de dedo', 'Oxigenação e batimentos.'],
    ['Glicosímetro', 'glicosimetro kit', 'Para quem precisa acompanhar a glicemia.'], ['Balança de bioimpedância', 'balanca bioimpedancia bluetooth', 'Peso, gordura e músculo em casa.'], ['Fita métrica corporal', 'fita metrica corporal', 'Medir cintura e braço toda semana.'],
    ['Adipômetro', 'adipometro plicometro', 'Medir dobras de gordura.'], ['Organizador de remédios', 'porta comprimidos semanal', 'Nunca esquecer as cápsulas.'],
  ]),
  ...grupo('Suplementos', 'ri-cup-line', ['proteina'], [
    ['Whey 3W (concentrado + isolado + hidrolisado)', 'whey 3w 900g', 'Absorção rápida e lenta juntas.'], ['Whey hidrolisado', 'whey hidrolisado', 'Absorção mais rápida.'], ['Proteína vegana', 'proteina vegana ervilha arroz', 'Para quem não come derivados de leite.'],
    ['Caseína', 'caseina micelar 900g', 'Proteína lenta para antes de dormir.'], ['Creatina 1kg', 'creatina monohidratada 1kg', 'Economia para quem usa todo dia.'], ['Creatina em cápsulas', 'creatina capsulas', 'Praticidade na viagem.'],
    ['Pré-treino sem cafeína', 'pre treino sem cafeina', 'Para quem treina à noite.'], ['Cafeína 420mg', 'cafeina 420mg', 'Dose alta: só para quem já tolera.'], ['Taurina', 'taurina 300g', 'Foco e resistência.'],
    ['Arginina', 'arginina 120 capsulas', 'Fluxo sanguíneo.'], ['Citrulina', 'citrulina malato', 'Mais bombeamento e resistência.'], ['Carnitina', 'l carnitina', 'Apoio no emagrecimento.'],
    ['Ômega 3 alta concentração', 'omega 3 concentrado tg', 'Mais EPA e DHA por cápsula.'], ['Hidratação pós-treino', 'isotonico em po', 'Repor sais depois do suor.'], ['Palatinose', 'palatinose 400g', 'Energia que dura mais.'],
    ['Waxy maize', 'waxy maize 1kg', 'Carboidrato para treinos longos.'], ['Sachês de whey', 'whey sache dose unica', 'Uma dose para levar.'], ['Shake pronto de proteína', 'bebida proteica pronta', 'Pronto para beber.'],
    ['Cookie proteico', 'cookie proteico', 'Doce com proteína.'], ['Wafer proteico', 'wafer proteico', 'Lanche gostoso com proteína.'], ['Granola proteica', 'granola proteica', 'Café da manhã reforçado.'],
    ['Panqueca proteica (mistura)', 'panqueca proteica mix', 'Café da manhã em 5 minutos.'], ['Pasta de amendoim com whey', 'pasta de amendoim com whey', 'Mais proteína na pasta.'], ['Doce de leite proteico', 'doce de leite proteico', 'Doce sem estragar a dieta.'],
    ['Chocolate proteico', 'chocolate proteico zero acucar', 'Vontade de doce resolvida.'], ['Gelatina proteica', 'gelatina proteica', 'Sobremesa leve.'], ['Café com proteína', 'cafe proteico', 'Café e proteína juntos.'],
  ]),
  ...grupo('Acessórios de treino', 'ri-boxing-line', ['forca', 'hipertrofia'], [
    ['Cinto de musculação', 'cinto de musculacao couro', 'Segurança no agachamento e no terra.'], ['Strap de punho', 'strap musculacao', 'Pegada firme no terra e na remada.'], ['Joelheira de compressão', 'joelheira compressao 7mm', 'Joelho aquecido no agachamento.'],
    ['Cotoveleira', 'cotoveleira compressao', 'Protege o cotovelo no tríceps.'], ['Hand grip', 'hand grip ajustavel', 'Antebraço e pegada.'], ['Giz de magnésio', 'magnesio giz po', 'Mão seca, barra firme.'],
    ['Faixa elástica mini band (kit)', 'mini band kit 5', 'Glúteo e aquecimento.'], ['Elástico extensor com alças', 'elastico extensor alcas', 'Treino completo em qualquer lugar.'], ['Super band', 'super band elastico', 'Ajuda na barra fixa.'],
    ['Corda de pular com rolamento', 'corda de pular rolamento', 'Cardio rápido e eficiente.'], ['Corda naval', 'corda naval 9m', 'Cardio intenso de braços.'], ['Kettlebell 12 kg', 'kettlebell 12kg', 'Swing, agachamento e força.'],
    ['Kettlebell 16 kg', 'kettlebell 16kg', 'Para quem já domina o swing.'], ['Medicine ball', 'medicine ball 6kg', 'Arremessos e abdômen.'], ['Wall ball', 'wall ball 9kg', 'Igual à da prova de Hyrox.'],
    ['Slam ball', 'slam ball 10kg', 'Arremesso no chão para descarregar.'], ['Anilha emborrachada (par)', 'anilha emborrachada par', 'Para montar o treino em casa.'], ['Barra W', 'barra w rosca', 'Rosca com menos dor no punho.'],
    ['Barra reta 1,20 m', 'barra reta musculacao', 'Base do treino com peso livre.'], ['Halter ajustável', 'halter ajustavel 20kg', 'Vários pesos num só.'], ['Banco ajustável', 'banco supino ajustavel', 'Supino e remada em casa.'],
    ['Barra fixa de porta', 'barra fixa porta', 'Costas e bíceps em casa.'], ['Paralela de chão', 'paralela mini parallettes', 'Flexão e dips.'], ['Roda abdominal', 'roda abdominal', 'Abdômen forte.'],
    ['Colchonete', 'colchonete ginastica', 'Abdominal e alongamento.'], ['Step', 'step academia', 'Aeróbico e subida.'], ['Caneleira 3 kg (par)', 'caneleira 3kg par', 'Glúteo e posterior.'],
    ['Colete de peso', 'colete de peso 10kg', 'Corrida e calistenia mais difíceis.'], ['Trenó de arrasto', 'treno de arrasto', 'Treino de Hyrox em casa.'], ['Saco de areia (sandbag)', 'sandbag treino funcional', 'Afundo de Hyrox.'],
    ['Caixa de salto', 'caixa pliometrica', 'Box jump e step-up.'], ['Escada de agilidade', 'escada de agilidade', 'Coordenação e velocidade.'], ['Cones de treino', 'cones de treino kit', 'Treino de agilidade.'],
    ['TRX / fita de suspensão', 'fita de suspensao treino', 'Corpo todo com o próprio peso.'], ['Argolas de ginástica', 'argolas ginastica olimpica', 'Calistenia avançada.'], ['Bolsa de academia', 'bolsa academia', 'Tudo do treino num lugar.'],
    ['Garrafa térmica 1 L', 'garrafa termica 1 litro', 'Água gelada o treino todo.'], ['Galão de água 2 L', 'garrafa galao 2 litros marcador', 'Bater a meta de água do dia.'], ['Toalha de microfibra', 'toalha microfibra academia', 'Seca rápido.'],
    ['Cadeado para armário', 'cadeado academia', 'Pertences seguros.'], ['Suporte de celular para academia', 'suporte celular espelho academia', 'Filmar a execução.'], ['Tripé com controle', 'tripe celular controle bluetooth', 'Gravar o treino e postar.'],
  ]),
  ...grupo('Corrida e bike', 'ri-run-line', ['corrida', 'resistencia'], [
    ['Tênis de corrida amortecido', 'tenis corrida amortecimento', 'Conforto nos treinos longos.'], ['Tênis de corrida leve', 'tenis corrida leve', 'Para provas e tiros.'], ['Meia de compressão', 'meia de compressao corrida', 'Panturrilha descansada.'],
    ['Pochete de corrida', 'pochete corrida', 'Celular e chave sem pular.'], ['Braçadeira de celular', 'bracadeira celular corrida', 'Música e GPS no braço.'], ['Viseira', 'viseira corrida', 'Sol fora dos olhos.'],
    ['Óculos esportivo', 'oculos esportivo corrida', 'Proteção na corrida e no pedal.'], ['Colete de hidratação', 'colete hidratacao corrida', 'Água nas provas longas.'], ['Lanterna de cabeça', 'lanterna de cabeca led', 'Correr de madrugada com segurança.'],
    ['Faixa de cabeça', 'headband esportiva', 'Suor longe do rosto.'], ['Short de corrida', 'short corrida masculino', 'Leve e sem atrito.'], ['Legging de corrida', 'legging corrida bolso', 'Bolso para o celular.'],
    ['Capacete de ciclismo', 'capacete ciclismo', 'Segurança no pedal.'], ['Luva de ciclismo', 'luva ciclismo', 'Mão protegida.'], ['Bermuda de ciclismo com forro', 'bermuda ciclismo forro', 'Conforto no selim.'],
    ['Farol e lanterna de bike', 'farol lanterna bike recarregavel', 'Ser visto no trânsito.'], ['Suporte de celular para bike', 'suporte celular bike', 'GPS no guidão.'], ['Rolo de treino para bike', 'rolo treino bike', 'Pedalar em casa.'],
    ['Bomba de ar portátil', 'bomba de ar bike portatil', 'Pneu sempre cheio.'], ['Garrafinha de bike', 'caramanhola bike', 'Água no quadro.'],
  ]),
  ...grupo('Natação e luta', 'ri-water-flash-line', ['resistencia'], [
    ['Óculos de natação', 'oculos natacao', 'Visão clara na piscina.'], ['Touca de silicone', 'touca natacao silicone', 'Cabelo protegido do cloro.'], ['Prancha de natação', 'prancha natacao', 'Treino de pernas.'],
    ['Pull buoy', 'pull buoy natacao', 'Treino de braços.'], ['Nadadeira curta', 'nadadeira curta treino', 'Mais força na pernada.'], ['Protetor de ouvido', 'protetor ouvido natacao', 'Ouvido seco.'],
    ['Luva de boxe 12 oz', 'luva de boxe 12oz', 'Treino de saco e manopla.'], ['Bandagem elástica', 'bandagem boxe elastica', 'Punho firme dentro da luva.'], ['Caneleira de muay thai', 'caneleira muay thai', 'Proteção no treino em dupla.'],
    ['Protetor bucal', 'protetor bucal moldavel', 'Dentes protegidos.'], ['Saco de pancada', 'saco de pancada', 'Descarregar o estresse em casa.'], ['Manopla de foco', 'manopla foco boxe', 'Treino com parceiro.'],
    ['Kimono de jiu-jitsu', 'kimono jiu jitsu', 'Para começar no tatame.'], ['Rash guard', 'rash guard', 'Treino no-gi.'],
  ]),
  ...grupo('Yoga e recuperação', 'ri-mental-health-line', ['recuperacao', 'sono'], [
    ['Tapete de yoga antiderrapante', 'tapete yoga antiderrapante', 'Firmeza nas posturas.'], ['Bloco de yoga', 'bloco yoga', 'Ajuda nas posturas difíceis.'], ['Faixa de alongamento', 'faixa alongamento yoga', 'Alongar mais fundo.'],
    ['Rolo de liberação (foam roller)', 'foam roller', 'Soltar a musculatura depois do treino.'], ['Bola de massagem', 'bola massagem liberacao miofascial', 'Pé, glúteo e ombro.'], ['Pistola de massagem', 'pistola massagem muscular', 'Recuperação rápida.'],
    ['Bolsa térmica gel', 'bolsa termica gel', 'Gelo ou calor nas dores.'], ['Bola suíça 65 cm', 'bola suica 65cm', 'Core e postura.'], ['Rolo de massagem para pé', 'rolo massagem pe', 'Alívio para quem corre.'],
    ['Máscara de dormir', 'mascara de dormir', 'Sono mais profundo.'], ['Protetor auricular para dormir', 'protetor auricular dormir', 'Silêncio para dormir.'], ['Travesseiro cervical', 'travesseiro cervical', 'Pescoço sem dor.'],
    ['Difusor de aromas', 'difusor de aromas', 'Relaxar antes de dormir.'], ['Banheira de gelo inflável', 'banheira gelo inflavel', 'Banho de gelo pós-treino.'], ['Corretor postural', 'corretor postural', 'Lembrete para ficar reto.'],
  ]),
  ...grupo('Relógios e cintas', 'ri-heart-pulse-line', ['corrida', 'resistencia'], [
    ['Smartwatch com GPS', 'smartwatch gps corrida', 'Corrida e batimentos no pulso.'], ['Smartband', 'smartband monitor cardiaco', 'Passos, sono e batimentos baratos.'], ['Cinta cardíaca Bluetooth', 'cinta cardiaca bluetooth', 'Batimento exato e conecta no app.'],
    ['Fone esportivo sem fio', 'fone bluetooth esportivo', 'Não cai na corrida.'], ['Fone de condução óssea', 'fone conducao ossea', 'Ouve a rua enquanto corre.'], ['Caixa de som portátil', 'caixa de som bluetooth portatil', 'Música no treino em casa.'],
    ['Anel inteligente', 'anel inteligente sono', 'Sono e recuperação sem relógio.'], ['Balança de cozinha digital', 'balanca cozinha digital', 'Pesar a comida certinho.'],
  ]),
  ...grupo('Roupas e tênis', 'ri-t-shirt-line', [], [
    ['Camiseta dry fit', 'camiseta dry fit masculina', 'Seca rápido.'], ['Regata de treino', 'regata academia', 'Liberdade nos braços.'], ['Top esportivo alta sustentação', 'top esportivo alta sustentacao', 'Corrida e saltos sem incômodo.'],
    ['Legging cintura alta', 'legging cintura alta', 'Firme no agachamento.'], ['Short de academia', 'short academia masculino', 'Confortável no treino de perna.'], ['Bermuda de compressão', 'bermuda compressao', 'Sem assadura.'],
    ['Tênis de musculação (solado reto)', 'tenis treino solado reto', 'Mais firmeza no agachamento.'], ['Tênis de cross training', 'tenis cross training', 'Funcional e Hyrox.'], ['Meia antibolhas', 'meia esportiva antibolhas', 'Pés sem bolha.'],
    ['Agasalho esportivo', 'agasalho esportivo', 'Treinar no frio.'], ['Corta-vento', 'jaqueta corta vento corrida', 'Corrida com vento ou garoa.'], ['Chinelo de recuperação', 'chinelo recuperacao', 'Pés descansados depois da prova.'],
  ]),
  ...grupo('Cozinha fit', 'ri-restaurant-line', ['dieta', 'emagrecimento'], [
    ['Marmitas de vidro (kit)', 'kit marmita vidro', 'Dieta da semana pronta.'], ['Bolsa térmica de marmita', 'bolsa termica marmita', 'Comida certa no trabalho.'], ['Liquidificador portátil', 'liquidificador portatil', 'Shake em qualquer lugar.'],
    ['Mixer', 'mixer de mao', 'Vitaminas e sopas rápidas.'], ['Panela de pressão elétrica', 'panela pressao eletrica', 'Feijão e frango sem esforço.'], ['Grill elétrico', 'grill eletrico', 'Carne magra sem óleo.'],
    ['Pipoqueira sem óleo', 'pipoqueira sem oleo', 'Lanche leve à noite.'], ['Fatiador de legumes', 'fatiador legumes', 'Salada em 2 minutos.'], ['Potes medidores', 'copo medidor cozinha', 'Porções certas.'],
    ['Adoçante natural (stevia)', 'stevia adocante', 'Doce sem açúcar.'], ['Azeite extra virgem', 'azeite extra virgem 500ml', 'Gordura boa.'], ['Aveia em flocos', 'aveia em flocos 1kg', 'Café da manhã que segura a fome.'],
    ['Chia', 'chia 500g', 'Fibra e ômega 3.'], ['Cacau 100%', 'cacau 100 po', 'Chocolate sem açúcar.'], ['Temperos sem sódio', 'tempero sem sodio', 'Sabor com menos sal.'],
    ['Café especial em grãos', 'cafe especial graos', 'O pré-treino natural.'], ['Chá de hibisco', 'cha de hibisco', 'Sem calorias e gostoso gelado.'], ['Garrafa infusora de frutas', 'garrafa infusora frutas', 'Água com sabor sem açúcar.'],
  ]),
  ...grupo('Treino em casa', 'ri-home-heart-line', ['casa'], [
    ['Esteira dobrável', 'esteira eletrica dobravel', 'Corrida em casa no dia de chuva.'], ['Bicicleta ergométrica', 'bicicleta ergometrica', 'Cardio sem impacto.'], ['Simulador de remo', 'remo ergometro', 'Corpo todo e igual ao do Hyrox.'],
    ['Elíptico', 'eliptico transport', 'Cardio sem dor no joelho.'], ['Estação de musculação', 'estacao de musculacao', 'Academia completa em casa.'], ['Rack de agachamento', 'rack agachamento', 'Treino pesado com segurança.'],
    ['Tatame EVA', 'tatame eva 1m', 'Piso protegido.'], ['Espelho de parede', 'espelho parede grande', 'Conferir a execução.'], ['Ventilador de coluna', 'ventilador de coluna', 'Treino sem calor.'],
    ['Mini stepper', 'mini stepper', 'Cardio no espaço de um tapete.'], ['Plataforma vibratória', 'plataforma vibratoria', 'Ativação e circulação.'], ['Cama elástica fitness', 'mini trampolim fitness', 'Cardio divertido e de baixo impacto.'],
  ]),
];
