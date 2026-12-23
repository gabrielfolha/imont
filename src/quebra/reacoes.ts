import type { V3 } from '../fisica/matematica';
import { ESPECIES, type Plantada, medidasDaArvore } from '../mapa/arvores';
import type { Objeto } from '../mapa/objetos';

/** Do que a coisa é feita: decide o som, a poeira e as lascas. */
export type Materia = 'madeira' | 'metal' | 'plastico' | 'concreto' | 'reboco' | 'barro' | 'lataria';

/** Como ela está presa no lugar. */
export type Base = 'apoiada' | 'parafusada' | 'fincada' | 'raiz' | 'engastada' | 'construcao';

/**
 * O que acontece quando a base cede.
 * voa: sai rolando inteira. entorta: dobra no pé e depois arranca. tomba: solta dos parafusos e cai.
 * parte: quebra no pé e deixa um toco. abre: cai só o pedaço por onde o carro passa. amassa e marca: não saem do lugar.
 */
export type Jeito = 'voa' | 'entorta' | 'tomba' | 'parte' | 'abre' | 'amassa' | 'marca';

/** Pedaço do corpo solto. `em` é o centro, a partir do pé do objeto, e `peso` a parte da massa que fica nele. */
export type Parte = { em: V3; peso: number } & (
  | { tipo: 'caixa'; meia: V3 }
  | { tipo: 'cilindro'; raio: number; altura: number }
  | { tipo: 'bola'; raio: number }
);

/** Tudo que o mundo precisa saber para derrubar uma coisa. Quem põe um objeto no mapa pode declarar a sua. */
export interface Reacao {
  materia: Materia;
  /** O que se solta, em kg. */
  massa: number;
  base: Base;
  /** Força que a base aguenta na altura do para-choque, em N. Quem empurra devagar também precisa passar dela. */
  forca: number;
  /** Quanto ela cede até soltar, em metros. Força vezes curso é a energia que o carro gasta para arrancar; infinito nunca solta. */
  curso: number;
  /** De frente e a esta velocidade, em m/s, ela cede a qualquer carro, por mais leve que ele seja. */
  certeza?: number;
  jeito: Jeito;
  /** Parte dessa energia em que já fica torta ou trincada de vez. Abaixo disto volta ao lugar. */
  cede: number;
  /** Parte dessa energia em que se vê balançar. */
  balanca: number;
  /** Quanto inclina, em rad, logo antes de soltar. */
  inclina: number;
  /** Altura em que se parte, em metros: o que está embaixo fica de toco. */
  toco: number;
  /** De 0 (gruda no para-choque) a 1 (sai quicando). */
  quica: number;
  /** Forma do corpo depois de solto. */
  corpo: readonly Parte[];
  /** Não some para dar lugar a outro: tronco e poste ficam no caminho. */
  fica: boolean;
}

const G = 9.81;

const parada = (materia: Materia, jeito: Jeito, forca: number): Reacao => ({
  materia, jeito, forca, massa: 0, base: 'construcao', curso: Infinity, cede: 1, balanca: 1, inclina: 0, toco: 0, quica: 0, corpo: [], fica: true,
});

/** Coisa de ferro que não sai do lugar: para quem tem nome de coisa que cai, mas o desenho é de outro e não sabe cair. */
export const FIRME: Reacao = parada('metal', 'marca', 60_000);

/** Coisa leve só apoiada: qualquer toque leva. */
const leve = (o: Objeto, materia: Materia, massa: number, quica: number, corpo?: readonly Parte[]): Reacao => ({
  materia, massa, base: 'apoiada', forca: 0.6 * massa * G, curso: 0.03, jeito: 'voa', cede: 1, balanca: 1, inclina: 0, toco: 0, quica, corpo: corpo ?? [corpoDe(o)], fica: false,
});

/** A forma de colisão do objeto parado, vista do pé dele. */
function corpoDe({ forma: f }: Objeto): Parte {
  if (f.tipo === 'caixa') return { tipo: 'caixa', meia: f.meia, em: [0, f.meia[1], 0], peso: 1 };
  if (f.tipo === 'cilindro') return { tipo: 'cilindro', raio: f.raio, altura: f.altura, em: [0, f.altura / 2, 0], peso: 1 };
  throw new Error('carro parado não se solta');
}

/** O que cai de um tronco partido em `toco`. Começa um raio acima do corte, para girar no toco sem morder nele. */
const haste = (raio: number, toco: number, topo: number, peso: number): Parte => {
  const pe = toco + (toco < 0.2 ? 0 : raio);
  return { tipo: 'cilindro', raio, altura: topo - pe, em: [0, (topo + pe) / 2, 0], peso };
};

/**
 * Energia para quebrar um tronco no pé, em J. Conta de campo de Dorren e Berger (2006), que mediram pedras
 * batendo em árvores: 38,7 vezes o diâmetro na altura do peito, em cm, elevado a 2,31, para madeira mole.
 */
export const energiaDoTronco = (raio: number, dureza: number): number => 38.7 * (raio * 200) ** 2.31 * dureza;

/** A árvore que este objeto é. Quem o pôs no mapa sem dizer ganha uma comum da mesma grossura. */
export const plantadaEm = (o: Objeto): Plantada => o.arvore ?? { especie: 'ligustro', porte: o.forma.tipo === 'cilindro' ? o.forma.raio / ESPECIES.ligustro.pe : 1 };

function arvore(o: Objeto): Reacao {
  const qual = plantadaEm(o);
  const { fina, raio, peito, tronco, copa, raioCopa, dureza } = medidasDaArvore(qual);
  const toco = fina ? 0.13 : 0.5;
  // madeira verde a 900 kg/m³; galhos e folhas pesam mais que o tronco, menos na palmeira
  const massa = Math.PI * raio * raio * tronco * 900 * (qual.especie === 'jeriva' ? 1.2 : 2.2);
  const curso = fina ? 0.5 : 0.35;
  // a copa se amassa no chão: a bola da física é menor que a folhagem que se vê
  const galhos: Parte[] = fina
    ? [{ tipo: 'bola', raio: raioCopa * 0.62, em: [0, copa, 0], peso: 0.55 }]
    : [0, 1, 2].map((k) => ({ tipo: 'bola', raio: raioCopa * 0.38, em: [Math.cos(k * 2.1) * raioCopa * 0.32, copa + (k - 1) * 0.25, Math.sin(k * 2.1) * raioCopa * 0.32], peso: 0.18 }));
  return {
    materia: 'madeira', massa, base: 'raiz', forca: energiaDoTronco(peito, dureza) / curso, curso, jeito: 'parte',
    cede: fina ? 0.35 : 1, balanca: 0.03, inclina: fina ? 0.24 : 0, toco, quica: 0,
    corpo: [haste(raio, toco, tronco, 0.45), ...galhos],
    fica: true,
  };
}

/** O poste inteiro, com o braço da luz para o lado de -x. A colisão dele parado só vai até onde um carro alcança. */
const POSTE = { alto: 9.1, cruzeta: 8.6, braco: 6.56 } as const;

/** Poste fino é de ferro, de iluminação: dobra no pé e arranca. O grosso é de concreto, com a fiação. */
function poste(o: Objeto): Reacao {
  const [raio, altura] = o.forma.tipo === 'cilindro' ? [o.forma.raio, o.forma.altura] : [0.15, 7.6];
  if (raio < 0.1) {
    return {
      materia: 'metal', massa: 52, base: 'parafusada', forca: 14_000, curso: 1.2, jeito: 'entorta', cede: 0.06, balanca: 0.01, inclina: 0.7, toco: 0, quica: 0.1, fica: true,
      corpo: [{ tipo: 'cilindro', raio, altura, em: [0, altura / 2, 0], peso: 1 }],
    };
  }
  const toco = 0.35;
  return {
    materia: 'concreto', massa: 820, base: 'engastada', forca: 110_000, curso: 2, jeito: 'parte', cede: 0.07, balanca: 0.02, inclina: 0.17, toco, quica: 0,
    corpo: [
      haste(raio * 0.85, toco, POSTE.alto, 0.9),
      { tipo: 'caixa', meia: [1, 0.055, 0.055], em: [0, POSTE.cruzeta, 0], peso: 0.08 },
      { tipo: 'caixa', meia: [1, 0.06, 0.05], em: [-1, POSTE.braco, 0], peso: 0.02 },
    ],
    fica: true,
  };
}

const PLACA: Reacao = {
  materia: 'metal', massa: 13, base: 'fincada', forca: 2400, curso: 1.6, jeito: 'entorta', cede: 0.05, balanca: 0.01, inclina: 0.95, toco: 0, quica: 0.25, fica: false,
  corpo: [
    { tipo: 'cilindro', raio: 0.035, altura: 2.7, em: [0, 1.37, 0], peso: 0.7 },
    { tipo: 'caixa', meia: [0.3, 0.24, 0.02], em: [0, 2.42, -0.03], peso: 0.3 },
  ],
};

const ORELHAO: Reacao = {
  materia: 'plastico', massa: 48, base: 'parafusada', forca: 7000, curso: 0.35, jeito: 'tomba', cede: 0.3, balanca: 0.05, inclina: 0.2, toco: 0, quica: 0.12, fica: false,
  corpo: [
    { tipo: 'cilindro', raio: 0.05, altura: 1.5, em: [0, 0.75, 0], peso: 0.45 },
    { tipo: 'bola', raio: 0.4, em: [0, 1.84, 0], peso: 0.55 },
  ],
};

/** Vaso de planta: o de barro é leve; a jardineira de alvenaria, cheia de terra, pesa mais que uma geladeira. */
function vaso(o: Objeto): Reacao {
  if (o.forma.tipo !== 'caixa') return leve(o, 'barro', 34, 0.05);
  const [l, , c] = o.forma.meia;
  const [pe, alto] = [0.12, 0.6];
  return leve(o, 'barro', Math.round(4 * l * c * alto * 1500), 0, [
    { tipo: 'caixa', meia: [l * 0.9, alto / 2, c * 0.9], em: [0, pe + alto / 2, 0], peso: 0.95 },
    { tipo: 'bola', raio: l * 0.6, em: [0, pe + alto + l * 0.9, 0], peso: 0.05 },
  ]);
}

/** O que um carro gasta para arrancar o portão do trilho ou da dobradiça, em J por metro quadrado, e quanto pesa cada metro dele. */
const PORTAO = { energia: 3200, peso: 14, curso: 0.4 } as const;

/** Folha de portão: a batida fraca amassa e entorta; a forte arranca, e ela cai para dentro. */
function portao(o: Objeto): Reacao {
  const [mx, my, mz] = o.forma.tipo === 'caixa' ? o.forma.meia : [1, 1, 0.05];
  const [largo, fino] = [Math.max(mx, mz), Math.min(mx, mz)];
  const area = 4 * largo * my;
  // a folha é mais estreita que o vão: solta, ela não pode nascer dentro do pilar
  const meia: V3 = mx >= mz ? [largo - 0.05, my - 0.02, Math.min(fino, 0.04)] : [Math.min(fino, 0.04), my - 0.02, largo - 0.05];
  return {
    materia: 'metal', massa: PORTAO.peso * area, base: 'parafusada', forca: (PORTAO.energia * area) / PORTAO.curso, curso: PORTAO.curso, certeza: 6.4, jeito: 'tomba',
    cede: 0.12, balanca: 0.02, inclina: 0.16, toco: 0, quica: 0.06, fica: false, corpo: [{ tipo: 'caixa', meia, em: [0, my + 0.02, 0], peso: 1 }],
  };
}

/**
 * Muro de tijolo de um palmo, de frente de terreno: racha antes, e depois abre só onde o carro passa. O que cai pesa
 * tanto que quase para o carro. É para quem sabe o que há atrás dele: o muro que não diz nada não sai do lugar.
 */
export const MURO: Reacao = {
  materia: 'reboco', massa: 900, base: 'construcao', forca: 300_000, curso: 0.2, certeza: 10, jeito: 'abre', cede: 0.35, balanca: 1, inclina: 0, toco: 0, quica: 0, corpo: [], fica: true,
};
/** Cerca de ripa: some na frente de um carro. */
export const CERCA: Reacao = { ...MURO, materia: 'madeira', massa: 40, forca: 14_000, curso: 0.3, certeza: 5, cede: 0.2 };

/** Pedaço de muro que já caiu, na medida dele. */
export const caco = (materia: Materia, massa: number, meia: V3): Reacao => ({
  materia, massa, base: 'apoiada', forca: 0.6 * massa * G, curso: 0.03, jeito: 'voa', cede: 1, balanca: 1, inclina: 0, toco: 0, quica: 0, corpo: [{ tipo: 'caixa', meia, em: [0, meia[1], 0], peso: 1 }], fica: false,
});

/** Quanto cada coisa aguenta, pelo nome. Quem não está aqui é construção: fica marcada e não cai. */
const CATALOGO: Partial<Record<string, (o: Objeto) => Reacao>> = {
  carro: () => parada('lataria', 'marca', 60_000),
  parede: () => parada('reboco', 'marca', 400_000),
  muro: () => parada('reboco', 'marca', 300_000),
  pilar: () => parada('concreto', 'marca', 500_000),
  portao,
  grade: (o) => ({ ...parada('metal', 'amassa', 14_000), base: 'parafusada', massa: 38, curso: 1.3, cede: 0.05, inclina: 0.35, quica: 0.1, corpo: [corpoDe(o)], fica: false }),
  arvore,
  poste,
  placa: () => PLACA,
  orelhao: () => ORELHAO,
  // pés de concreto
  banco: (o) => ({ ...leve(o, 'madeira', 110, 0.05), base: 'parafusada', forca: 5000, curso: 0.2, jeito: 'tomba', cede: 0.4, inclina: 0.05 }),
  lixeira: (o) => leve(o, 'metal', 19, 0.3),
  cavalete: (o) => leve(o, 'madeira', 9, 0.2),
  cone: (o) => leve(o, 'plastico', 3, 0.45, [
    { tipo: 'caixa', meia: [0.18, 0.02, 0.18], em: [0, 0.02, 0], peso: 0.6 },
    { tipo: 'cilindro', raio: 0.075, altura: 0.64, em: [0, 0.36, 0], peso: 0.4 },
  ]),
  // mole: assenta em vez de rolar
  saco: (o) => leve(o, 'plastico', 7, 0, [{ tipo: 'caixa', meia: [0.21, 0.21, 0.21], em: [0, 0.21, 0], peso: 1 }]),
  propaganda: (o) => leve(o, 'madeira', 9, 0.2),
  banca: () => parada('metal', 'amassa', 45_000),
  ponto: () => parada('metal', 'marca', 60_000),
  cacamba: () => parada('metal', 'amassa', 90_000),
  entulho: () => parada('barro', 'marca', 20_000),
  // armário de ferro com o braço levantado, em quatro parafusos
  cancela: () => ({
    ...parada('metal', 'tomba', 9000), base: 'parafusada', massa: 62, curso: 0.25, cede: 0.35, balanca: 0.05, inclina: 0.15, quica: 0.08,
    corpo: [
      { tipo: 'caixa', meia: [0.14, 0.56, 0.14], em: [0, 0.56, 0], peso: 0.85 },
      ...[1.5, 5, 8.5].map((t): Parte => ({ tipo: 'cilindro', raio: 0.036, altura: 0.95, em: [t * 0.05, 1 + t * 0.29, 0], peso: 0.05 })),
    ],
  }),
  // o armário da mangueira amassa na parede; o extintor cai do gancho
  extintor: (o) => (o.forma.tipo === 'caixa' && o.forma.meia[0] > 0.2 ? parada('metal', 'amassa', 20_000) : leve(o, 'metal', 9, 0.15, [{ tipo: 'cilindro', raio: 0.075, altura: 0.56, em: [0, 0.28, 0], peso: 1 }])),
  guarita: () => parada('reboco', 'marca', 300_000),
  vaso,
  balcao: (o) => leve(o, 'madeira', 46, 0.05),
  corrimao: () => parada('metal', 'marca', 40_000),
  mesa: (o) => leve(o, 'plastico', 8, 0.3, [
    { tipo: 'caixa', meia: [0.36, 0.025, 0.36], em: [0, 0.72, 0], peso: 0.6 },
    { tipo: 'caixa', meia: [0.3, 0.34, 0.3], em: [0, 0.34, 0], peso: 0.4 },
  ]),
  cadeira: (o) => leve(o, 'plastico', 2.5, 0.4, [
    { tipo: 'caixa', meia: [0.2, 0.225, 0.2], em: [0, 0.225, 0], peso: 0.65 },
    { tipo: 'caixa', meia: [0.2, 0.195, 0.025], em: [0, 0.645, 0.195], peso: 0.35 },
  ]),
  // a base pesa: tomba e arrasta, sem sair voando
  bandeirola: (o) => leve(o, 'plastico', 9, 0.12, [
    { tipo: 'caixa', meia: [0.2, 0.025, 0.2], em: [0, 0.025, 0], peso: 0.7 },
    { tipo: 'cilindro', raio: 0.025, altura: 2.05, em: [0, 1.075, 0], peso: 0.2 },
    { tipo: 'caixa', meia: [0.25, 0.85, 0.02], em: [0.27, 1.45, 0], peso: 0.1 },
  ]),
  // poste baixo chumbado raso, com a corrente presa nele
  corrente: () => ({ ...PLACA, massa: 7, forca: 1800, curso: 0.6, quica: 0.3, corpo: [{ tipo: 'cilindro', raio: 0.055, altura: 0.85, em: [0, 0.425, 0], peso: 1 }] }),
};

export const reacaoDe = (o: Objeto): Reacao => o.reacao ?? CATALOGO[o.nome]?.(o) ?? parada('concreto', 'marca', 300_000);

/** Energia que a base leva embora até soltar, em J. */
export const energiaParaSoltar = (r: Reacao): number => r.forca * r.curso;

/** Como se chama cada coisa para o jogador. */
export const COMO_SE_CHAMA: Partial<Record<string, string>> = { arvore: 'árvore', portao: 'portão', orelhao: 'orelhão', saco: 'saco de lixo', ponto: 'ponto de ônibus', cacamba: 'caçamba', balcao: 'balcão', corrimao: 'corrimão' };
