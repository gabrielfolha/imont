import type { TipoCoisa } from '../tipos';

/** Pedaços de texto das missões por regra. `{quem}`, `{coisa}` e `{carro}` são trocados na hora de montar. */

/** Só o primeiro nome, de gente que não existe. */
export const NOMES: readonly string[] = [
  'Adelar', 'Alzira', 'Anselmo', 'Arlete', 'Celso', 'Cleusa', 'Darci', 'Deise', 'Dirceu', 'Edite', 'Elói', 'Eunice', 'Genésio', 'Gislaine', 'Hilário', 'Iraci', 'Ivete', 'Jandir', 'Jurema', 'Leonir',
  'Lourdes', 'Marilde', 'Moacir', 'Neusa', 'Nelci', 'Odair', 'Osmar', 'Otília', 'Rogério', 'Rosane', 'Salete', 'Sidnei', 'Tereza', 'Valdir', 'Vilma', 'Zelinda',
];

export const TITULOS: Readonly<Record<string, readonly string[]>> = {
  corrida: ['{quem} chamou', 'Corrida: {quem}', '{quem} com destino', 'Lá vai {quem}', '{quem} no banco de trás'],
  entrega: ['{coisa} a caminho', 'Leva pra {quem}', '{coisa} de {quem}', 'Entrega: {coisa}'],
  carona: ['Carona pra {quem}', '{quem} sem ônibus', '{quem} e a carona'],
  cliente: ['O {carro} de {quem}', 'Chave de {quem}', 'Emprestado de {quem}', '{quem} confia em você'],
  dupla: ['Dois endereços', '{quem} e mais um', 'Duas portas, um carro', 'Uma pra cá, outra pra lá'],
};

export const CONVITES: Readonly<Record<string, readonly string[]>> = {
  corrida: [
    'Nova corrida perto de você: {quem}. O aplicativo acha que vocês combinam.', '{quem} pediu um carro e aceitou o seu. Coragem dos dois.', 'Corrida na região. Passageiro: {quem}. Sem bagagem, com opinião.',
    '{quem} está esperando na calçada, olhando para os dois lados.', 'Chamado novo: {quem}. Nota do passageiro: quatro e uns quebrados.',
  ],
  entrega: [
    'Preciso que leve isto: {coisa}. Não é pesado, é delicado. Que nem eu.', 'Tem {coisa} aqui esperando motorista. Cuidado, que tem história.', 'Leva {coisa} pra mim? Eu ia a pé, mas o vento não deixa.',
    'O combinado era eu entregar {coisa} ontem. Me ajuda hoje?', '{coisa}: um destino, um motorista e nenhuma segunda chance.',
  ],
  carona: ['Tá de bobeira? Preciso de uma carona rapidinha. Rapidinha mesmo, dessa vez.', 'O ônibus passou. Passou direto. Me busca?', 'Me dá uma carona? Pago com fofoca.', 'Tô a pé, tô com frio e lembrei de você. Nessa ordem.'],
  cliente: [
    'O {carro} de {quem} precisa trocar de lugar. A vaga é apertada, o dono é apegado.', '{quem} deixou a chave aqui e saiu a pé. Leva o {carro} pra ele? Do jeito que está, sem enfeite novo.',
    'Tem um {carro} para manobrar e só confio em você. E porque os outros não atenderam.', '{quem} não sabe fazer baliza e assumiu. Vai lá buscar o {carro} dele.',
  ],
  dupla: ['São duas entregas, uma de cada lado. A ordem você escolhe, a culpa também.', 'Duas paradas: não troca as sacolas, que da outra vez deu namoro.', 'Tem coisa pra dois endereços. Começa por onde quiser, só não acaba no meio.'],
};

/** Como cada coisa é chamada no meio da frase. */
export const DA_COISA: Readonly<Partial<Record<TipoCoisa, string>>> = {
  bolo: 'um bolo de aniversário', panela: 'uma panela de feijão', louca: 'a louça da bisavó', planta: 'uma muda de araucária', aquario: 'um aquário com o peixe dentro', gaita: 'uma gaita de oito baixos',
  pinhao: 'um saco de pinhão aberto', televisao: 'uma televisão de tubo', compras: 'as compras do mês', ovos: 'uma bandeja de ovos', documento: 'um envelope lacrado',
};

export const PEGUEI: readonly string[] = ['Tá na mão. Vai pela sombra.', 'Pronto. Se perguntarem, saiu daqui inteiro.', 'Segura firme. Quer dizer, dirige firme.', 'Vai com cuidado, que eu já me apeguei.', 'Leva. E não abre, que eu vou saber.'];
export const CHEGOU: Readonly<Record<'inteira' | 'arranhada' | 'acabou' | 'tarde', readonly string[]>> = {
  inteira: ['Chegou inteiro! Vou até conferir de novo, por costume.', 'Que capricho. Nem parece que veio de carro.', 'Perfeito. Quer um café? É passado agora.', 'Ó, direitinho. Vou te indicar pra minha irmã.'],
  arranhada: ['Hm. Veio com uma novidade aqui do lado.', 'Tá bom. Eu viro esse lado pra parede.', 'Isso já tava assim? Tava, né? Vamos dizer que tava.', 'Dá pra aproveitar. Quase tudo.'],
  acabou: ['O que é isso? Digo, o que ERA isso?', 'Você veio rolando?', 'Vou guardar de lembrança. De quem, eu não sei.', 'Deixa ali fora. Longe das crianças.'],
  tarde: ['Achei que vinha de carroça.', 'Chegou! Eu já tinha até feito outro plano de vida.', 'Tarde, mas veio. Que nem o verão.', 'Olha só, ainda é hoje.'],
};
export const DO_DONO: Readonly<Record<'limpo' | 'riscado' | 'torto' | 'tarde', readonly string[]>> = {
  limpo: ['Sem um risco? Deixa eu olhar de novo. Sem um risco!', 'Você estacionou melhor que eu. Não conta pra ninguém.', 'Ficou no meio certinho da vaga. Vou tirar foto.', 'Isso é baliza de quem dorme bem.'],
  riscado: ['Esse amassadinho é novo. Eu conheço os velhos pelo nome.', 'Ele saiu daqui sorrindo e voltou assim.', 'Vou descontar. Do teu e do meu coração.'],
  torto: ['Parou. Onde, eu não sei explicar.', 'A vaga era ali. ALI. Tá vendo o espaço vazio?', 'Interessante. Metade na vaga, metade na poesia.'],
  tarde: ['Eu ia usar esse carro. Ontem.', 'Foi dar a volta por Curitiba?'],
};
export const MUDOU: readonly string[] = ['Ih, me enganei. Não é lá. É na {rua:outro}.', 'Mudança de planos: agora é na {rua:outro}. Não pergunta.', 'Acabaram de me ligar. Toca pra {rua:outro}, por favor.', 'Eu falei errado. Na {rua:outro}. Eu sempre confundo, e olha que eu nasci aqui.'];
export const PASSADINHA: readonly string[] = ['Dá uma paradinha na {lugar:parada}? É um minuto. Meu, não do relógio.', 'Para na {lugar:parada} rapidinho? Esqueci uma coisa. Várias.', 'Encosta ali na {lugar:parada}, que eu desço correndo. Correndo do meu jeito.'];
export const VOLTEI: readonly string[] = ['Pronto! Tinha fila. Eu furei com educação.', 'Voltei. Não tinha o que eu queria, comprei três.', 'Vamos. Encontrei um conhecido e fingi que não.', 'Resolvido. Agora toca.'];
/** Quando quem pede não está no carro. */
export const PASSADINHA_LONGE: readonly string[] = ['Aproveita e passa na {lugar:parada}? Já tá pago. É só encostar que eles trazem.', 'Encosta na {lugar:parada} no caminho, faz favor. Tem uma sacolinha no meu nome.', 'Passa na {lugar:parada} antes. Eu explico depois. Ou não explico.'];
export const VOLTEI_LONGE: readonly string[] = ['Me avisaram que você pegou. Agora toca.', 'Isso, era essa sacola. Não abre.', 'Pronto. Viu como era rapidinho?'];
export const PRESSA: readonly string[] = ['Ó, tem hora marcada, viu. E a hora já tá me olhando torto.', 'Se atrasar, a culpa é do sinaleiro. Mas não atrasa.', 'É urgente. Urgente de verdade, não urgente de cunhado.'];
export const MURCHO: readonly string[] = ['Vi teu carro passar. Tem um pneu pedindo socorro baixinho.', 'Esse teu pneu tá mais murcho que festa sem gaita.', 'Passa aqui calibrar, antes que o carro aprenda a andar mancando.'];
export const NA_RESERVA: readonly string[] = ['Teu ponteiro da gasolina tá mais deitado que gato no sol. Dica de amigo.', 'Esse carro tá andando de teimoso. Põe combustível, criatura.', 'Se secar, me liga. Mas eu cobro.'];

export const FINAIS_GERADOS: Readonly<Record<'inteira' | 'arranhada' | 'acabou' | 'tarde' | 'limpo' | 'riscado' | 'torto', readonly (readonly [titulo: string, texto: string])[]>> = {
  inteira: [['Entregue', 'Saiu inteiro, chegou inteiro. Parece fácil, mas pergunta para os outros.'], ['Mão leve', 'Nem a coisa percebeu que viajou.'], ['Serviço limpo', 'Já ganhou recomendação na fila do pão.']],
  arranhada: [['Quase tudo lá', 'O que faltou, ninguém contou em voz alta.'], ['Com detalhes', 'Chegou com marcas da estrada. A estrada tinha seis quadras.']],
  acabou: [['Virou lembrança', 'Entregou a ideia da coisa. A coisa, não.'], ['Pó de entrega', 'Foi recebida de pá e vassoura.']],
  tarde: [['Antes tarde', 'Chegou depois do assunto acabar.'], ['No tempo dele', 'O relógio reclamou. O resto veio certo.']],
  limpo: [['Na vaga', 'Entrou de primeira, ou pelo menos ninguém viu a segunda.'], ['Nenhum risco', 'O dono procurou com lanterna.'], ['Coube', 'E sobrou espaço para abrir a porta.']],
  riscado: [['Voltou diferente', 'Todo carro tem história. A desse ficou maior hoje.'], ['Assinado', 'Sua marca ficou na lataria.']],
  torto: [['Parou por ali', 'A vaga continua disponível.'], ['Conceito de vaga', 'Você tem o seu.']],
};
