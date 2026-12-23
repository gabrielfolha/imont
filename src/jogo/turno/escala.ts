import type { Cuidado } from './cuidado';

/**
 * Os turnos do manobrista: quem está no estacionamento, quem chega, quando, e quanto cada um fica à mesa. Só dados.
 * Ninguém janta em menos de quatro minutos: quem pede o carro logo no começo já estava lá dentro antes do turno.
 */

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

/** Um cliente nesta noite: quando chega, quanto janta e o que espera de quem guardou o carro dele. */
export interface Jantar {
  carro: string;
  /** Segundos de turno em que ele aparece na rua; nulo é quem já estava à mesa quando o turno começou. */
  chega: number | null;
  /** O que diz ao largar o carro, sem aspas. */
  entra?: string;
  /** O que essa frase conta de quanto ele vai ficar: serve para escolher a vaga. Quem é rapidinho paga mais se não esperar na porta. */
  pista?: 'rapido' | 'demora';
  /** O que ele pede com o carro. */
  cuidado?: Cuidado;
  /** Segundos à mesa: desde que largou a chave ou, para quem já estava, desde o começo do turno. */
  janta: number;
  /** O que diz na porta, quando quer o carro de volta. */
  pede: string;
  /** O que se passou lá dentro até ele pedir a conta. */
  passou?: string;
  /** Gorjeta de quem saiu contente, em reais. */
  base: number;
  /** Segundos na porta com a paciência inteira e segundos até ela acabar. */
  calma: number;
  limite: number;
}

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
  jantares: readonly Jantar[];
}

export const TURNOS: readonly TurnoEscalado[] = [
  {
    id: 'primeiro-cliente',
    nome: 'Primeiro cliente',
    resumo: 'Movimento calmo: eles largam o carro na faixa e vão comer. Guarde cada um onde couber, e traga de volta quando pedirem a conta.',
    semente: 11,
    vazias: ['3', '4', '8', '9', '12', '18', '14', '20', '24', '103', '104', '108', '113', '116', '117', '121', '124'],
    carros: [
      { id: 'marlene', dono: 'Dona Marlene', cor: CORES.vermelho, modelo: 'hatch91', vaga: null },
      { id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', vaga: null },
      { id: 'fatima', dono: 'Professora Fátima', cor: CORES.prata, modelo: 'vertice', vaga: null },
      { id: 'osvaldo', dono: 'Seu Osvaldo', cor: CORES.bege, modelo: 'hatch91', vaga: '7' },
    ],
    jantares: [
      { carro: 'marlene', chega: 3, entra: 'Cuidado com a lataria, que esse carro é de estimação.', janta: 300, passou: 'Uma moqueca depois', pede: 'Comi bem demais. Traz meu carro, meu anjo?', base: 12, calma: 90, limite: 330 },
      { carro: 'lurdes', chega: 85, entra: 'Tem um bolo no banco de trás. Não corre, meu filho. Nem em pensamento.', cuidado: 'macio', janta: 380, passou: 'Uma canja depois', pede: 'Meu filho, já é tarde. Para mim, depois do almoço já é tarde.', base: 12, calma: 90, limite: 330 },
      { carro: 'fatima', chega: 150, entra: 'Reunião de professores: vai longe. Estaciona direitinho, que eu dou nota.', pista: 'demora', janta: 410, passou: 'Quarenta provas corrigidas depois', pede: 'Vamos lá, valendo nota: meu carro na porta.', base: 13, calma: 90, limite: 330 },
      { carro: 'osvaldo', chega: null, janta: 175, passou: 'Um cafezinho depois', pede: 'Já li o cardápio inteiro, até o telefone da gráfica. Pode trazer o meu.', base: 14, calma: 95, limite: 340 },
    ],
  },
  {
    id: 'casa-cheia',
    nome: 'Casa cheia',
    resumo: 'O térreo lotou. Quem chega vai lá para cima, e a faixa da entrada só tem lugar para três.',
    semente: 23,
    vazias: ['105', '106', '118', '125', '109'],
    carros: [
      { id: 'nonato', dono: 'Seu Nonato', cor: CORES.verde, modelo: 'lumiar4', vaga: null },
      { id: 'juninho', dono: 'Juninho', cor: CORES.amarelo, modelo: 'quadradinho', vaga: null },
      { id: 'marlene', dono: 'Dona Marlene', cor: CORES.vermelho, modelo: 'hatch91', vaga: null },
      { id: 'rita', dono: 'Rita do 302', cor: CORES.vinho, modelo: 'lumiar4', vaga: '9' },
    ],
    jantares: [
      { carro: 'nonato', chega: 3, entra: 'Tem um queijo no banco de trás. Se ele falar com você, não responda.', janta: 340, passou: 'Três sambas depois', pede: 'Lembrei do queijo no meio da sobremesa. Corre!', base: 16, calma: 90, limite: 330 },
      { carro: 'juninho', chega: 100, entra: 'Primeiro encontro. Se der certo, demora. Se der muito certo, demora mais.', pista: 'demora', janta: 410, passou: 'Dois chopes sem álcool depois', pede: 'Ela riu da minha piada. Traz o carro antes que passe.', base: 11, calma: 90, limite: 330 },
      { carro: 'marlene', chega: 110, entra: 'Vim só buscar uma fofoca. É rapidinho, meu anjo.', pista: 'rapido', janta: 260, passou: 'Uma fofoca inteira depois', pede: 'Já comi, já falei mal de todo mundo. Pode trazer.', base: 13, calma: 90, limite: 330 },
      { carro: 'rita', chega: null, janta: 215, passou: 'Um pudim depois', pede: 'Oi! O meu é o vinho. O carro, não a garrafa.', base: 12, calma: 90, limite: 330 },
    ],
  },
  {
    id: 'a-conta',
    nome: 'A conta, por favor',
    resumo: 'Tem cliente pedindo a conta e cliente chegando. O quadro de chaves diz quem sai primeiro.',
    semente: 37,
    vazias: ['2', '7', '19', '25', '102', '109', '119', '123', '122'],
    carros: [
      { id: 'celia', dono: 'Dra. Célia', cor: CORES.azul, modelo: 'norte', vaga: '116' },
      { id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', vaga: '5' },
      { id: 'fatima', dono: 'Professora Fátima', cor: CORES.prata, modelo: 'vertice', vaga: null },
      { id: 'ademir', dono: 'Tio Ademir', cor: CORES.cinza, modelo: 'carreto', vaga: null },
      { id: 'rita', dono: 'Rita do 302', cor: CORES.vinho, modelo: 'lumiar4', vaga: null },
    ],
    jantares: [
      { carro: 'celia', chega: null, janta: 6, pede: 'Já paguei, já me despedi e já me arrependi da sobremesa. Meu carro, por favor.', base: 14, calma: 90, limite: 330 },
      { carro: 'fatima', chega: 95, entra: 'Tem quarenta provas no banco de trás. Se sumir uma, eu agradeço.', janta: 370, passou: 'Três provas corrigidas depois', pede: 'Corrigi três provas na sobremesa. Preciso ir embora.', base: 13, calma: 90, limite: 330 },
      { carro: 'ademir', chega: 165, entra: 'Vim só comer um pastel. Eu sempre digo isso, e sempre saio por último.', pista: 'demora', janta: 410, passou: 'Onze pastéis depois', pede: 'Era só um pastel. Traz meu carro antes que eu peça outro.', base: 14, calma: 90, limite: 330 },
      { carro: 'rita', chega: 175, entra: 'Só vim devolver um pote. É rapidinho.', pista: 'rapido', janta: 265, passou: 'Um pote devolvido depois', pede: 'Meu ex entrou aí dentro. Traz o carro, por favor.', base: 12, calma: 90, limite: 330 },
      { carro: 'lurdes', chega: null, janta: 255, passou: 'Dez minutos de despedida na porta depois', pede: 'Meu filho, meu carro. E põe um casaco.', base: 14, calma: 85, limite: 320 },
    ],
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
      { id: 'juninho', dono: 'Juninho', cor: CORES.amarelo, modelo: 'quadradinho', vaga: null },
      { id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', vaga: null },
    ],
    jantares: [
      { carro: 'osvaldo', chega: null, janta: 6, pede: 'Tenho consulta marcada. O médico atrasa, eu não.', base: 18, calma: 120, limite: 420 },
      { carro: 'rita', chega: null, janta: 225, passou: 'Um pudim depois', pede: 'Oi! O meu é o vinho. O carro, não a garrafa.', base: 12, calma: 90, limite: 330 },
      { carro: 'juninho', chega: 150, entra: 'É rapidinho, nem dá tempo de mexer no som. Nem mexe.', pista: 'rapido', janta: 265, passou: 'Dois chopes sem álcool depois', pede: 'E aí, chefe? Mexeu na rádio, né?', base: 12, calma: 90, limite: 330 },
      { carro: 'lurdes', chega: 162, entra: 'Hoje tem bingo, vai longe. O banco está no lugar certo, deixa ele lá.', pista: 'demora', janta: 420, passou: 'Uma foto com todo mundo piscando depois', pede: 'Já é tarde. Para mim, depois do almoço já é tarde.', base: 14, calma: 90, limite: 330 },
    ],
  },
  {
    id: 'sexta-a-noite',
    nome: 'Casa em festa',
    resumo: 'Eles chegam aos montes e vão embora aos montes. Onde você deixa um carro muda o trabalho do próximo.',
    semente: 59,
    vazias: ['14', '10', '106', '118', '3', '109', '121'],
    carros: [
      { id: 'juninho', dono: 'Juninho', cor: CORES.amarelo, modelo: 'quadradinho', vaga: null },
      { id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', vaga: '20' },
      { id: 'ademir', dono: 'Tio Ademir', cor: CORES.cinza, modelo: 'carreto', vaga: null },
      { id: 'nonato', dono: 'Seu Nonato', cor: CORES.verde, modelo: 'lumiar4', vaga: null },
      { id: 'celia', dono: 'Dra. Célia', cor: CORES.azul, modelo: 'norte', vaga: null },
      { id: 'marlene', dono: 'Dona Marlene', cor: CORES.vermelho, modelo: 'hatch91', vaga: null },
    ],
    jantares: [
      { carro: 'juninho', chega: 3, entra: 'Não mexe no som, que eu demorei pra achar essa rádio.', janta: 350, passou: 'Dois chopes sem álcool depois', pede: 'E aí, chefe? Mexeu na rádio, né?', base: 12, calma: 90, limite: 330 },
      { carro: 'lurdes', chega: null, janta: 95, passou: 'Dez minutos depois', pede: 'Meu filho, meu carro. E põe um casaco.', base: 14, calma: 90, limite: 330 },
      { carro: 'ademir', chega: 75, entra: 'Vim só comer um pastel. Volto daqui a três horas.', pista: 'demora', janta: 420, passou: 'Onze pastéis depois', pede: 'Era só um pastel. Traz meu carro antes que eu peça outro.', base: 14, calma: 90, limite: 330 },
      { carro: 'nonato', chega: 215, entra: 'Hoje não tem queijo, tem peixe. Deixa na sombra, pelo amor de Deus.', cuidado: 'coberto', janta: 340, passou: 'Três sambas depois', pede: 'O peixe ficou no carro. Eu sei. Corre.', base: 15, calma: 80, limite: 320 },
      { carro: 'celia', chega: 224, entra: 'Uma salada e já volto. É rapidinho, tenho plantão.', pista: 'rapido', janta: 260, passou: 'Uma salada com torresmo depois', pede: 'A salada tinha torresmo. Não conta pra ninguém. Meu carro?', base: 16, calma: 80, limite: 320 },
      { carro: 'marlene', chega: 235, entra: 'Aniversário da minha sogra. Vai longe, meu anjo.', pista: 'demora', janta: 440, passou: 'Uma moqueca depois', pede: 'Meu carro, meu anjo. Sem pressa, mas hoje.', base: 13, calma: 90, limite: 330 },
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
