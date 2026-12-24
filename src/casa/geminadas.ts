import type { Andar, Movel, Planta, Tinta } from './formato';
import { sobrado } from './sobrado';

/*
 * As geminadas ao lado: o mesmo sobrado, parede com parede com a casa do personagem, com a planta virada. O que é da obra é
 * igual nas três; aqui fica só o que é de quem mora, tudo inventado: móveis, cores, a luz acesa, a planta na sacada.
 */

/** O que vem com a obra ou todo mundo põe no mesmo lugar: a cozinha, os banheiros e as cortinas. */
const DE_TODOS = /^(balcao|gaveteiro|cuba|cooktop|coifa|aereo|geladeira|azulejo|tanque|lavadora|vaso|bancada|espelho|box|nicho|toalheiro|arCond|cortina|varal)/;
const DE_ARMARIO = /^(balcao|gaveteiro|aereo)/;

interface Morada {
  /** As tintas dela, por cima das do sobrado. */
  tintas: Record<string, Tinta>;
  /** Os móveis de cada andar, fora os `DE_TODOS`. */
  moveis: readonly [terreo: readonly Movel[], cima: readonly Movel[]];
  enfeites: readonly Movel[];
  /** A cor da parede de um cômodo. */
  paredes: Record<string, string>;
  /** Onde a luz fica acesa de noite. */
  acesas: readonly string[];
  /** De que lado da frente fica a lanterna: na outra ponta a do vizinho já ilumina. */
  lanterna: 0 | 1;
  /** Um canteiro no pátio, no lugar dos blocos. */
  canteiro?: Planta['quintal'][number]['area'];
}

/** A calçada chega mais alta na ponta de lá da frente: ali o muro sobe com ela. */
const [MURO, GRADIL] = [1.5, 2.75];

function daCasa({ tintas, moveis, enfeites, paredes, acesas, lanterna, canteiro }: Morada): Planta {
  const andar = (a: Andar, n: number): Andar => ({
    ...a,
    comodos: a.comodos.map((c) => ({ ...c, parede: paredes[c.nome] ?? c.parede, acesa: acesas.includes(c.nome) })),
    moveis: [...a.moveis.filter((m) => DE_TODOS.test(m.tipo)).map((m) => (DE_ARMARIO.test(m.tipo) ? { ...m, tinta: 'armario' } : m.tipo === 'cortina' ? { ...m, tinta: 'pano' } : m)), ...moveis[n]!],
  });
  return {
    ...sobrado,
    tintas: { ...sobrado.tintas, ...tintas },
    andares: sobrado.andares.map(andar),
    muros: sobrado.muros.map((m) => (m.gradil ? { ...m, alto: MURO, gradil: { ...m.gradil, ate: GRADIL } } : m)),
    lanternas: [sobrado.lanternas[lanterna]!],
    quintal: canteiro ? [...sobrado.quintal.map((q) => (q.tinta === 'bloco' ? { ...q, area: [canteiro[2], 0, 7.2, 6.9] as const } : q)), { area: canteiro, tinta: 'grama' }] : sobrado.quintal,
    enfeites: [
      { tipo: 'medidor', x: 3.5, z: -0.03, y: 0.85 },
      { tipo: 'interfone', x: 7.125, z: -0.012, y: 1.25 },
      { tipo: 'condensadora', x: 5.9, z: 17.42, giro: 2, y: 2.75 },
      { tipo: 'caixaDagua', x: 5.2, z: 15.2, y: 5.56 },
      ...enfeites,
    ],
  };
}

const pano = (cor: string): Tinta => ({ camada: 'liso', cor, aspereza: 1.5 });
const parede = (cor: string): Tinta => ({ camada: 'liso', cor, aspereza: 0.9 });

/** À direita de quem olha da rua: casa inventada de família com criança pequena. */
export const daDireita = daCasa({
  tintas: {
    branca: parede('#f1ece1'),
    porcelanato: { camada: 'liso', cor: '#c4b7a2', aspereza: 0.16, relevo: { tipo: 'placas', lado: 0.6, junta: '#9d917d' } },
    armario: { camada: 'liso', cor: '#5f7466', aspereza: 0.6 },
    pano: pano('#c9c2b0'), azul: pano('#3d5b78'), verde: pano('#6d8a68'), vermelho: pano('#b8523f'), ceu: pano('#4a88b0'), rosa: pano('#d8a79c'),
    menta: parede('#cfdfd3'), claro: parede('#dbe5ee'),
  },
  paredes: { 'quarto do lado': 'claro', 'quarto dos fundos': 'menta' },
  acesas: ['varanda', 'garagem', 'sala', 'quarto da frente', 'escada'],
  lanterna: 0,
  moveis: [
    [
      { tipo: 'sofa', x: 0.67, z: 4.7, giro: 1, tinta: 'azul' },
      { tipo: 'painelTv', x: 3.39, z: 4.9, giro: 3 },
      { tipo: 'mesinha', x: 1.85, z: 4.7, giro: 1, l: 0.8 },
      { tipo: 'tapete', x: 1.85, z: 4.6, giro: 1, l: 2.6, f: 1.5, tinta: 'verde' },
      { tipo: 'quadro', x: 0.217, z: 4.7, giro: 1, l: 1.2, a: 0.6, tinta: 'azul' },
      { tipo: 'planta', x: 0.5, z: 2.1, a: 1.3 },
      { tipo: 'mesaJantar', x: 1.95, z: 7.62, giro: 1, l: 1.3 },
      { tipo: 'churrasqueira', x: 2.62, z: 11.37 },
    ],
    [
      { tipo: 'camaCasal', x: 2.175, z: 3.15, giro: 3, tinta: 'verde' },
      { tipo: 'criado', x: 3, z: 2.1, giro: 3 },
      { tipo: 'criado', x: 3, z: 4.2, giro: 3 },
      { tipo: 'guardaRoupa', x: 0.475, z: 5.32, giro: 1, l: 1.15, f: 0.55 },
      { tipo: 'quadro', x: 3.183, z: 3.15, giro: 3, l: 1.2, a: 0.45, y: 1.45, tinta: 'verde' },
      { tipo: 'camaSolteiro', x: 6.01, z: 5.75, giro: 3, tinta: 'vermelho' },
      { tipo: 'camaSolteiro', x: 6.01, z: 4.1, giro: 3, tinta: 'ceu' },
      { tipo: 'guardaRoupa', x: 3.66, z: 4.5, giro: 1, l: 1.6 },
      { tipo: 'estante', x: 6.85, z: 2.8, giro: 3, a: 1.3 },
      { tipo: 'tapete', x: 5, z: 2.75, l: 1.7, f: 1.3, tinta: 'ceu' },
      { tipo: 'berco', x: 6.2, z: 10.98 },
      { tipo: 'comoda', x: 5.4, z: 9.16, giro: 2 },
      { tipo: 'sofa', x: 2.72, z: 10.75, giro: 1, l: 0.95, tinta: 'rosa' },
      { tipo: 'tapete', x: 4.4, z: 10.3, l: 1.6, f: 1.2, tinta: 'rosa' },
      { tipo: 'quadro', x: 6.983, z: 9.7, giro: 3, tinta: 'rosa' },
      { tipo: 'espreguicadeira', x: 0.75, z: 0.75, tinta: 'escura' },
      { tipo: 'espreguicadeira', x: 1.65, z: 0.75, tinta: 'escura' },
    ],
  ],
  enfeites: [
    { tipo: 'correio', x: 3, z: -0.04, y: 1.1 },
    { tipo: 'bicicleta', x: 0.34, z: 3.4, giro: 1, y: 0, tinta: 'ceu' },
    { tipo: 'bicicleta', x: 6.9, z: 10.7, giro: 3, y: 1.15 },
    { tipo: 'tapete', x: 4.12, z: 8.02, giro: 1, l: 0.7, f: 0.45, tinta: 'vermelho' },
    { tipo: 'lixeira', x: 0.45, z: 5.1, giro: 1 },
    { tipo: 'vasos', x: 5.9, z: 6.0, y: 2.8, a: 0.75 },
  ],
});

/** À esquerda de quem olha da rua: casa inventada de muita planta e muito livro. */
export const daEsquerda = daCasa({
  tintas: {
    branca: parede('#ede4d0'),
    porcelanato: { camada: 'madeira', cor: '#a87c52', aspereza: 0.45, relevo: { tipo: 'placas', lado: 0.9, junta: '#6d4c30' } },
    imbuia: { camada: 'liso', cor: '#e7e2d6', aspereza: 0.5 },
    cedro: { camada: 'liso', cor: '#e7e2d6', aspereza: 0.5 },
    armario: { camada: 'madeira', cor: '#8a5a3a', aspereza: 0.6 },
    pano: pano('#b9a27c'), barro: pano('#9f5a41'), vinho: pano('#6e2f38'), creme: pano('#d9c9a4'), oliva: pano('#7a7a48'),
    areia: parede('#dcc7a0'), folha: parede('#c3cfae'),
  },
  paredes: { sala: 'areia', 'quarto da frente': 'folha' },
  acesas: ['varanda', 'garagem', 'cozinha', 'sacada', 'quarto do lado'],
  lanterna: 1,
  canteiro: [0, 0, 1.1, 5.6],
  moveis: [
    [
      { tipo: 'sofa', x: 0.67, z: 4.5, giro: 1, l: 1.9, tinta: 'barro' },
      { tipo: 'sofa', x: 1.4, z: 2.2, giro: 2, l: 0.95, tinta: 'oliva' },
      { tipo: 'mesinha', x: 1.75, z: 4.3, giro: 1, l: 0.75 },
      { tipo: 'tapete', x: 1.7, z: 4.2, giro: 1, l: 2.2, f: 1.7, tinta: 'vinho' },
      { tipo: 'estante', x: 3.44, z: 3.6, giro: 3 },
      { tipo: 'estante', x: 3.44, z: 4.52, giro: 3 },
      { tipo: 'planta', x: 0.5, z: 2.05, a: 1.5 },
      { tipo: 'planta', x: 0.5, z: 5.95, a: 1 },
      { tipo: 'quadro', x: 0.217, z: 4.5, giro: 1, l: 0.8, a: 0.6, tinta: 'oliva' },
      { tipo: 'mesaJantar', x: 1.9, z: 7.62, giro: 1, l: 1.2, f: 0.9, tinta: 'armario' },
      { tipo: 'planta', x: 3.95, z: 7.05, a: 1.2 },
    ],
    [
      { tipo: 'camaCasal', x: 1.225, z: 3.4, giro: 1, tinta: 'creme' },
      { tipo: 'criado', x: 0.4, z: 2.35, giro: 1 },
      { tipo: 'criado', x: 0.4, z: 4.45, giro: 1 },
      { tipo: 'guardaRoupa', x: 0.475, z: 5.32, giro: 1, l: 1.15, f: 0.55, tinta: 'armario' },
      { tipo: 'quadro', x: 0.217, z: 3.4, giro: 1, l: 0.7, a: 0.55, tinta: 'vinho' },
      { tipo: 'estante', x: 3.5, z: 2.75, giro: 1 },
      { tipo: 'estante', x: 3.5, z: 3.67, giro: 1 },
      { tipo: 'estante', x: 3.5, z: 4.59, giro: 1 },
      { tipo: 'escrivaninha', x: 6.72, z: 3.4, giro: 3 },
      { tipo: 'sofa', x: 5.75, z: 5.83, l: 1.9, tinta: 'oliva' },
      { tipo: 'tapete', x: 5.2, z: 4.4, l: 1.6, f: 1.2, tinta: 'barro' },
      { tipo: 'planta', x: 6.7, z: 1.85, a: 1.2 },
      { tipo: 'camaSolteiro', x: 6.01, z: 10.9, giro: 3, tinta: 'vinho' },
      { tipo: 'guardaRoupa', x: 5.6, z: 9.2, giro: 2, l: 1.8, tinta: 'armario' },
      { tipo: 'comoda', x: 2.44, z: 10.4, giro: 1 },
      { tipo: 'quadro', x: 2.217, z: 7.1, giro: 1, l: 0.5, a: 0.7, tinta: 'barro' },
      { tipo: 'rede', x: 2, z: 0.62 },
    ],
  ],
  enfeites: [
    { tipo: 'correio', x: 2.9, z: -0.04, y: 1.1, tinta: 'vinho' },
    { tipo: 'mangueira', x: 6.99, z: 3.2, giro: 3, y: 0.85, tinta: 'oliva' },
    { tipo: 'prateleira', x: 6, z: 11.73 },
    { tipo: 'tapete', x: 4.12, z: 8.02, giro: 1, l: 0.7, f: 0.45, tinta: 'barro' },
    { tipo: 'lixeira', x: 1.5, z: 5.3, tinta: 'escura' },
    { tipo: 'vasos', x: 0.45, z: 1.6, giro: 1, a: 1.1 },
    { tipo: 'vasos', x: 0.5, z: 3.9, giro: 1, a: 0.9 },
    { tipo: 'vasos', x: 5.2, z: 6.0, y: 2.8, a: 0.9 },
    { tipo: 'vasos', x: 6.35, z: 5.95, y: 2.8, a: 0.7, l: 1 },
  ],
});
