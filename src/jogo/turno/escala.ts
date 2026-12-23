/** Os turnos do manobrista: quem está no estacionamento, quem chega e quem pede a conta. Só dados. */

export interface CorDeCarro {
  nome: string;
  cor: string;
}

const cor = (nome: string, c: string): CorDeCarro => ({ nome, cor: c });
export const CORES = {
  prata: cor('prata', '#b4b8ba'), branco: cor('branco', '#e4e1d8'), preto: cor('preto', '#23262a'), cinza: cor('cinza', '#6d7276'),
  vermelho: cor('vermelho', '#94302a'), azul: cor('azul', '#23466b'), verde: cor('verde', '#2e5d57'), bege: cor('bege', '#bda981'),
  vinho: cor('vinho', '#5a2230'), amarelo: cor('amarelo', '#c79a2c'),
} as const;

export interface CarroEscalado {
  id: string;
  dono: string;
  cor: CorDeCarro;
  /** Id da ficha. */
  modelo: string;
  /** Vaga em que já está; nulo é quem ainda vai chegar. */
  vaga: string | null;
}

/** Um carro para guardar: não vale dinheiro na hora, mas o que acontecer com ele aparece na gorjeta quando o dono voltar. */
export interface Guardar {
  tipo: 'guardar';
  carro: string;
  /** O que o cliente diz, sem aspas. */
  fala: string;
}

/** O dono quer o carro na porta. */
export interface Buscar {
  tipo: 'buscar';
  carro: string;
  fala: string;
  /** O que passou desde o pedido anterior. */
  passou: string;
  /** Gorjeta de quem saiu contente, em reais. */
  base: number;
  /** Segundos com a paciência inteira e segundos até ela acabar. */
  calma: number;
  limite: number;
}

export type PedidoDoTurno = Guardar | Buscar;

export interface TurnoEscalado {
  id: string;
  nome: string;
  /** Uma linha para o menu: o que se espera, não como fazer. */
  resumo: string;
  /** Sorteia os outros carros: mesma semente, mesmo estacionamento. */
  semente: number;
  /** Vagas que começam vazias, além das dos carros que ainda vão chegar. */
  vazias: readonly string[];
  carros: readonly CarroEscalado[];
  pedidos: readonly PedidoDoTurno[];
}

export const TURNOS: readonly TurnoEscalado[] = [
  {
    id: 'primeiro-cliente',
    nome: 'Primeiro cliente',
    resumo: 'Guarde o carro onde couber. Depois do jantar, a dona quer ele de volta.',
    semente: 11,
    vazias: ['3', '4', '8', '9', '12', '18', '14', '20', '24', '103', '104', '108', '113', '116', '117', '121', '124'],
    carros: [{ id: 'marlene', dono: 'Dona Marlene', cor: CORES.vermelho, modelo: 'hatch91', vaga: null }],
    pedidos: [
      { tipo: 'guardar', carro: 'marlene', fala: 'Cuidado com a lataria, que esse carro é de estimação.' },
      { tipo: 'buscar', carro: 'marlene', passou: 'Uma moqueca depois', fala: 'Comi bem demais. Traz meu carro, meu anjo?', base: 12, calma: 90, limite: 280 },
    ],
  },
  {
    id: 'casa-cheia',
    nome: 'Casa cheia',
    resumo: 'O térreo lotou. Guarde o carro lá em cima.',
    semente: 23,
    vazias: ['105', '106', '118', '125'],
    carros: [{ id: 'nonato', dono: 'Seu Nonato', cor: CORES.verde, modelo: 'lumiar4', vaga: null }],
    pedidos: [
      { tipo: 'guardar', carro: 'nonato', fala: 'Pode deixar na sombra? Tem um queijo no banco de trás.' },
      { tipo: 'buscar', carro: 'nonato', passou: 'Três sambas depois', fala: 'Lembrei do queijo no meio da sobremesa. Corre!', base: 16, calma: 110, limite: 330 },
    ],
  },
  {
    id: 'a-conta',
    nome: 'A conta, por favor',
    resumo: 'A cliente está na porta. Traga o carro dela, que está no andar de cima.',
    semente: 37,
    vazias: ['2', '7', '19', '25', '102', '109', '119', '123', '122'],
    carros: [{ id: 'celia', dono: 'Dra. Célia', cor: CORES.azul, modelo: 'norte', vaga: '116' }],
    pedidos: [{ tipo: 'buscar', carro: 'celia', passou: '', fala: 'Já paguei, já me despedi e já me arrependi da sobremesa. Meu carro, por favor.', base: 14, calma: 120, limite: 340 }],
  },
  {
    id: 'vaga-dupla',
    nome: 'Vaga dupla',
    resumo: 'O carro pedido está preso atrás de outro. Resolva como quiser.',
    semente: 41,
    vazias: ['6', '107', '120'],
    carros: [
      { id: 'osvaldo', dono: 'Seu Osvaldo', cor: CORES.bege, modelo: 'hatch91', vaga: '19' },
      { id: 'rita', dono: 'Rita do 302', cor: CORES.vinho, modelo: 'lumiar4', vaga: '13' },
    ],
    pedidos: [
      { tipo: 'buscar', carro: 'osvaldo', passou: '', fala: 'Tenho novela às nove. Você tem até a vinheta.', base: 18, calma: 190, limite: 480 },
      { tipo: 'buscar', carro: 'rita', passou: 'Um pudim depois', fala: 'Oi! O meu é o vinho. O carro, não a garrafa.', base: 12, calma: 110, limite: 330 },
    ],
  },
  {
    id: 'sexta-a-noite',
    nome: 'Sexta à noite',
    resumo: 'Três clientes, dois chegando e todos saindo. Onde você deixa um carro muda o trabalho do próximo.',
    semente: 59,
    vazias: ['14', '10', '106', '118'],
    carros: [
      { id: 'juninho', dono: 'Juninho', cor: CORES.amarelo, modelo: 'quadradinho', vaga: null },
      { id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', vaga: '20' },
      { id: 'ademir', dono: 'Tio Ademir', cor: CORES.cinza, modelo: 'carreto', vaga: null },
    ],
    pedidos: [
      { tipo: 'guardar', carro: 'juninho', fala: 'Não mexe no som, que eu demorei pra achar essa rádio.' },
      { tipo: 'buscar', carro: 'lurdes', passou: 'Dez minutos depois', fala: 'Meu filho, já é tarde. Tarde são oito horas.', base: 14, calma: 150, limite: 420 },
      { tipo: 'guardar', carro: 'ademir', fala: 'Vim só comer um pastel. Volto daqui a três horas.' },
      { tipo: 'buscar', carro: 'juninho', passou: 'Dois chopes sem álcool depois', fala: 'E aí, chefe? Mexeu na rádio, né?', base: 12, calma: 130, limite: 380 },
      { tipo: 'buscar', carro: 'ademir', passou: 'Onze pastéis depois', fala: 'Era só um pastel. Traz meu carro antes que eu peça outro.', base: 14, calma: 130, limite: 380 },
    ],
  },
];

/** Donos dos outros carros, para o quadro de chaves. */
export const DONOS = [
  'Mesa 4', 'Mesa 7', 'Mesa 9', 'Mesa 12', 'Mesa 15', 'Mesa 18', 'Mesa 21', 'O cozinheiro', 'A gerente', 'O violonista', 'Aniversário', 'Formatura', 'Turma do vôlei', 'Primeiro encontro',
  'Bodas de prata', 'Mesa 23', 'Mesa 2', 'Mesa 11', 'Família do interior', 'O sommelier', 'Mesa 30', 'Mesa 31', 'O contador', 'Mesa 6', 'Mesa 8', 'A nutricionista', 'Time de futsal', 'Mesa 14',
  'Mesa 16', 'Mesa 17', 'Reunião de condomínio', 'Mesa 19', 'Mesa 20', 'Vizinha do lado', 'Mesa 22', 'Mesa 24', 'Mesa 25', 'Mesa 26', 'O garçom de folga', 'Mesa 27', 'Mesa 28', 'Mesa 29',
  'Mesa 1', 'Mesa 3', 'Mesa 5', 'Mesa 10', 'Mesa 13', 'Mesa 32', 'Mesa 33', 'Mesa 34',
] as const;
