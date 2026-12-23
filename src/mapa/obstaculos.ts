import { type FichaCarro, hatch91, lumiar4 } from '../carros';
import { pontas } from '../fisica/forma';
import { raioDoTronco } from './arvores';
import type { Missao } from './missoes';
import { MIUDEZAS, objetoDaMiudeza } from './miudezas';
import { type NomeObjeto, type Objeto, SEM_GIRO, assentar } from './objetos';
import { GARAGEM, RUA } from './rua';
import { alturaChao } from './terreno';

const objetos: Objeto[] = [];

const caixa = (nome: NomeObjeto, x0: number, x1: number, z0: number, z1: number, altura: number, base?: number) => {
  const y = base ?? Math.min(alturaChao(x0, z0), alturaChao(x1, z1)) - 0.4;
  const topo = Math.max(alturaChao(x0, z0), alturaChao(x1, z1)) + altura;
  objetos.push({
    nome,
    forma: { tipo: 'caixa', meia: [(x1 - x0) / 2, (topo - y) / 2, (z1 - z0) / 2] },
    pos: [(x0 + x1) / 2, (y + topo) / 2, (z0 + z1) / 2],
    rot: SEM_GIRO,
  });
};

const cilindro = (nome: NomeObjeto, x: number, z: number, raio: number, altura: number) =>
  objetos.push({ nome, forma: { tipo: 'cilindro', raio, altura }, pos: [x, alturaChao(x, z) + altura / 2, z], rot: SEM_GIRO });

/** Prédio sobre pilotis: linhas de parede do térreo, em x negativo. */
export const PREDIO = { x0: -17.6, x1: -7.5, z0: -20.5, z1: -7.5, parede: 0.2, andar: 2.9, andares: 3 } as const;

/** Pilares da garagem (centro), quadrados. */
export const PILARES = { meia: 0.17, pontos: [[-12.0, GARAGEM.z + 1.52], [-12.0, GARAGEM.z - 1.52]] as [number, number][] };

/** Postes, árvores e placas, usados pelo desenho e pela física. */
export const POSTES: { x: number; z: number }[] = [
  { x: 5.05, z: -36 }, { x: 5.05, z: -10 }, { x: 5.05, z: 15 }, { x: 5.05, z: 39 }, { x: 5.05, z: 63 }, { x: 5.05, z: 87 },
];
/** `nova` é muda de rua, de tronco fino: quebra com batida de carro. */
export const ARVORES: { x: number; z: number; porte: number; flor: 'amarela' | 'verde'; nova?: boolean }[] = [
  { x: -5.35, z: 1.6, porte: 1, flor: 'verde', nova: true },
  { x: -5.35, z: 17.6, porte: 1.12, flor: 'amarela' },
  { x: 5.4, z: 4.5, porte: 1.15, flor: 'verde', nova: true },
  { x: 5.4, z: -20, porte: 1.05, flor: 'amarela' },
  { x: -5.35, z: -30, porte: 1.05, flor: 'verde' },
  { x: 5.4, z: 28, porte: 1.1, flor: 'verde', nova: true },
  { x: -5.35, z: 53.5, porte: 1.05, flor: 'verde', nova: true },
  { x: 5.4, z: 74, porte: 1.1, flor: 'amarela' },
];
export const PLACAS: { x: number; z: number; texto: 'vaga' | 'rua' }[] = [
  { x: -4.95, z: 12.4, texto: 'vaga' },
  { x: -4.95, z: 59.2, texto: 'vaga' },
  { x: 4.95, z: 31.5, texto: 'rua' },
];
/** Lixeiras de calçada, de ferro, com pé. */
export const LIXEIRAS: { x: number; z: number }[] = [
  { x: -5.2, z: -5.6 }, { x: 5.2, z: 11.5 }, { x: 5.2, z: 35 }, { x: -5.2, z: 44 },
];
export const LIXEIRA = { largura: 0.7, fundo: 0.42, altura: 1.05 } as const;

// muros e fachadas na linha do lote, com o vão do portão do prédio
const muro = RUA.linhaMuro;
const fim = RUA.zFim;
caixa('muro', muro, muro + 0.3, RUA.zInicio, RUA.ladeira.inicio, 2.4);
caixa('muro', -muro - 0.3, -muro, RUA.zInicio, PREDIO.z0, 2.4);
caixa('muro', -muro - 0.3, -muro, PREDIO.z1, RUA.ladeira.inicio, 2.4);
for (let z = RUA.ladeira.inicio; z < fim; z += 5) {
  caixa('muro', muro, muro + 0.3, z, Math.min(z + 5, fim), 2.2);
  caixa('muro', -muro - 0.3, -muro, z, Math.min(z + 5, fim), 2.2);
}
// fecha as duas pontas da rua
caixa('muro', -muro, muro, RUA.zInicio + 2, RUA.zInicio + 2.3, 2.6);
caixa('muro', -muro, muro, fim - 3, fim - 2.7, 2.6);

// térreo do prédio: frente com o portão, fundo e laterais
const piso = alturaChao(-10, GARAGEM.z);
const teto = PREDIO.andar;
const vao = GARAGEM.abertura / 2;
caixa('parede', PREDIO.x1 - PREDIO.parede, PREDIO.x1, PREDIO.z0, GARAGEM.z - vao, teto, piso - 0.2);
caixa('parede', PREDIO.x1 - PREDIO.parede, PREDIO.x1, GARAGEM.z + vao, PREDIO.z1, teto, piso - 0.2);
caixa('parede', PREDIO.x0, PREDIO.x0 + PREDIO.parede, PREDIO.z0, PREDIO.z1, teto, piso - 0.2);
caixa('parede', PREDIO.x0, PREDIO.x1, PREDIO.z0, PREDIO.z0 + PREDIO.parede, teto, piso - 0.2);
caixa('parede', PREDIO.x0, PREDIO.x1, PREDIO.z1 - PREDIO.parede, PREDIO.z1, teto, piso - 0.2);
for (const [x, z] of PILARES.pontos) caixa('pilar', x - PILARES.meia, x + PILARES.meia, z - PILARES.meia, z + PILARES.meia, teto, piso - 0.2);

for (const p of POSTES) cilindro('poste', p.x, p.z, 0.15, 7.6);
for (const a of ARVORES) cilindro('arvore', a.x, a.z, raioDoTronco(a.porte, a.nova), a.nova ? 2.2 : 2.6);
for (const l of LIXEIRAS) {
  const y = alturaChao(l.x, l.z);
  caixa('lixeira', l.x - LIXEIRA.fundo / 2, l.x + LIXEIRA.fundo / 2, l.z - LIXEIRA.largura / 2, l.z + LIXEIRA.largura / 2, LIXEIRA.altura, y);
}
for (const p of PLACAS) cilindro('placa', p.x, p.z, 0.03, 2.3);
objetos.push(...MIUDEZAS.map(objetoDaMiudeza));

/** O que não é carro: muros, paredes, pilares, postes, árvores, placas, lixeiras e miudezas. */
export const FIXOS: readonly Objeto[] = objetos;

/** Pneus a 20 cm da guia. */
const xEstacionado = (f: FichaCarro) => RUA.meiaLargura - 0.2 - (f.bitolaTraseira + f.larguraPneu) / 2;

/** Carros parados: os que fecham as vagas acompanham o tamanho delas; os outros dão vida à rua. */
export function estacionados(missoes: readonly Missao[]): Objeto[] {
  const saida: Objeto[] = [];
  const carro = (x: number, z: number, rumo: number, cor: string, ficha = hatch91) => {
    const { pos, rot } = assentar(ficha, x, z, rumo);
    saida.push({ nome: 'carro', forma: { tipo: 'carro', ficha, cor }, pos, rot });
  };
  const { frente, traseira } = pontas(hatch91);
  const [X_ESTACIONADO, X_LUMIAR] = [xEstacionado(hatch91), xEstacionado(lumiar4)];
  const [baliza, , ladeira] = missoes.map((m) => m.vaga) as [Missao['vaga'], Missao['vaga'], Missao['vaga']];
  carro(-X_ESTACIONADO, baliza.z0 - frente, 0, '#b79a63');
  carro(-X_ESTACIONADO - 0.03, baliza.z1 - traseira, 0, '#e4e1d8');
  carro(-X_ESTACIONADO + 0.04, baliza.z1 - traseira + 5.1, 0, '#23466b');
  carro(X_ESTACIONADO, 8.4, Math.PI, '#4d5a4a');
  carro(X_LUMIAR, -4.8, Math.PI, '#b4b8ba', lumiar4);
  carro(-X_ESTACIONADO, ladeira.z0 - frente - 0.4, 0, '#8a8f94');
  carro(X_ESTACIONADO, 47, Math.PI, '#94302a');
  // vizinho de vaga na garagem
  carro(-14.95, GARAGEM.z - 3.05, Math.PI / 2, '#2e5d57');
  return saida;
}

/** Tudo em que se pode bater. A ordem é a identidade do objeto. */
export const criarObstaculos = (missoes: readonly Missao[]): Objeto[] => [...estacionados(missoes), ...FIXOS];
