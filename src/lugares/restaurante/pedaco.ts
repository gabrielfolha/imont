import type { Passeio, PontoDoLugar } from '../../cidade/tipos';
import type { V3 } from '../../fisica/matematica';
import { Corpos } from '../../mapa/corpos';
import { type MalhaFaixa, Tecido, cortar } from '../../mapa/malha';
import { subidaSuave } from '../../mapa/perfilRua';
import { type Area, type TipoArea, retangulo } from '../../mapa/planta';
import { cantos } from '../../mapa/vaga';
import { type Frente, NA_PITANGUEIRA, type Restaurante } from './frente';
import { ANDAR, DEPOSITO, ESCADA, FAIXA, LOTE, PILAR, PILARES, PORTA, PORTOES, POSTES_ALTOS, QUADRO, RAMPA, SALAO } from './medidas';
import { BARRA, BATE_RODAS, MOVEIS, TUBOS, alturaDaBarra, encostaNaBarra } from './moveis';
import { VAGAS } from './vagas';

const rampa = subidaSuave(0, RAMPA.x0 - RAMPA.x1, 0, ANDAR.y, RAMPA.curva);
/** Altura da rampa em x, dentro da faixa dela. */
export const alturaRampa = (x: number): number => rampa.alturaEm(RAMPA.x0 - x);

const naRampa = (x: number, z: number) => z > RAMPA.z0 - 0.2 && x > RAMPA.x1 && x < RAMPA.boca;
const temLaje = (x: number, z: number) => z >= ANDAR.z0 && !naRampa(x, z);
/** Com o pé nesta altura, é no andar de cima que se está. */
const noAlto = (x: number, z: number, y?: number): boolean => y !== undefined && y > ANDAR.y - 0.5 && temLaje(x, z);

function altura(x: number, z: number, y?: number): number {
  const chao = z > RAMPA.z0 - 0.2 ? (x > RAMPA.x1 ? alturaRampa(x) : 0) : 0;
  return noAlto(x, z, y) ? ANDAR.y + alturaDaBarra(x, z, true) : chao + alturaDaBarra(x, z, false);
}

export const degrau = (i: number): { z0: number; z1: number; y: number } => {
  const passo = (ESCADA.z1 - ESCADA.z0) / ESCADA.degraus;
  return { z0: ESCADA.z0 + i * passo, z1: ESCADA.z0 + (i + 1) * passo, y: ((i + 1) * ANDAR.y) / ESCADA.degraus };
};

/** Lajes: retângulos do andar de cima, sem o vão da rampa. */
export const LAJES: readonly (readonly [x0: number, x1: number, z0: number, z1: number])[] = [
  [LOTE.x0, LOTE.x1, ANDAR.z0, RAMPA.z0 - 0.2],
  [RAMPA.boca, LOTE.x1, RAMPA.z0 - 0.2, LOTE.z1],
  [LOTE.x0, RAMPA.x1, RAMPA.z0 - 0.2, LOTE.z1],
];

function corpos({ calcada }: Frente): Corpos {
  const c = new Corpos(() => 0);
  const e = LOTE.parede;
  const topo = ANDAR.y + ANDAR.mureta;
  const { entrada, saida } = PORTOES;
  // muros: baixos na frente, até a mureta do andar de cima atrás
  for (const [x0, x1] of [[LOTE.x0, LOTE.x0 + e], [LOTE.x1 - e, LOTE.x1]] as const) {
    c.caixa('muro', x0, x1, 0, ANDAR.z0, 2.6, -0.3);
    c.caixa('muro', x0, x1, ANDAR.z0, LOTE.z1, topo, -0.3);
  }
  c.caixa('muro', LOTE.x0, LOTE.x1, LOTE.z1 - e, LOTE.z1, topo, -0.3);
  for (const [x0, x1] of [[LOTE.x0, saida.x0], [saida.x1, SALAO.x0], [SALAO.x1, entrada.x0], [entrada.x1, LOTE.x1]] as const) c.caixa('muro', x0, x1, 0, 0.2, 2.6, -0.5);
  c.caixa('parede', SALAO.x0, SALAO.x1, SALAO.z0, SALAO.z1, SALAO.altura, -0.5);
  for (const [x, z] of PILARES) c.caixa('pilar', x - PILAR / 2, x + PILAR / 2, z - PILAR / 2, z + PILAR / 2, ANDAR.y - ANDAR.laje, -0.1);
  // parede da rampa, que em cima vira a mureta do fundo das vagas
  c.caixa('parede', RAMPA.x1, RAMPA.boca, RAMPA.z0 - 0.2, RAMPA.z0, topo, -0.1);
  c.caixa('parede', DEPOSITO.x1, RAMPA.x1, RAMPA.z0 - 0.2, RAMPA.z0, ANDAR.y - ANDAR.laje, -0.1);
  c.caixa('mureta', RAMPA.boca, RAMPA.boca + 0.15, RAMPA.z0 - 0.2, LOTE.z1 - e, topo, ANDAR.y - ANDAR.laje);
  c.caixa('parede', LOTE.x0 + e, DEPOSITO.x1, DEPOSITO.z, DEPOSITO.z + 0.15, ANDAR.y - ANDAR.laje, -0.1);
  c.caixa('parede', DEPOSITO.x1 - 0.15, DEPOSITO.x1, DEPOSITO.z + 0.15, RAMPA.z0 - 0.2, ANDAR.y - ANDAR.laje, -0.1);
  for (const [x0, x1, z0, z1] of LAJES) c.caixa('laje', x0 + e, x1 - (x1 === LOTE.x1 ? e : 0), z0, z1 - (z1 === LOTE.z1 ? e : 0), ANDAR.y - 0.03, ANDAR.y - ANDAR.laje);
  // mureta da frente do andar de cima, com o vão da escada
  for (const [x0, x1] of [[LOTE.x0 + e, ESCADA.x0 - 0.1], [ESCADA.x1, LOTE.x1 - e]] as const) c.caixa('mureta', x0, x1, ANDAR.z0, ANDAR.z0 + 0.15, topo, ANDAR.y - ANDAR.laje);
  for (let i = 0; i < ESCADA.degraus; i++) {
    const d = degrau(i);
    c.caixa('degrau', ESCADA.x0, ESCADA.x1, d.z0, d.z1, d.y, -0.1);
  }
  // corrimão em lances, acompanhando a subida
  for (let i = 0; i < 4; i++) {
    const [a, b] = [degrau(i * 4), degrau(i * 4 + 3)];
    c.caixa('corrimao', ESCADA.x0 - 0.06, ESCADA.x0, a.z0, b.z1, b.y + 0.95, 0);
  }
  // posto do manobrista na calçada
  c.caixa('balcao', QUADRO.x - 0.35, QUADRO.x + 0.35, -1.0, -0.6, calcada(QUADRO.x) + 1.12, calcada(QUADRO.x) - 0.1);
  for (const s of [-1, 1]) {
    const x = PORTA.x + s * 1.65;
    c.caixa('vaso', x - 0.3, x + 0.3, -0.67, -0.07, calcada(x) + 1.5, calcada(x) - 0.1);
  }
  for (const [x, z] of POSTES_ALTOS) c.cilindro('poste', x, z, 0.07, 4.6, ANDAR.y);
  for (const f of MOVEIS) c.caixa(f.nome, f.x0, f.x1, f.z0, f.z1, f.topo, f.base);
  return c;
}

function malhas(): MalhaFaixa[] {
  const t = new Tecido();
  const { x0, x1, z0, z1 } = LOTE;
  const inclinada = RAMPA.x0 - RAMPA.x1;
  t.grade('liso', [x0, x1], [z0, ANDAR.z0], () => 0);
  t.grade('coberto', [x0, RAMPA.x1, RAMPA.x0, x1], [ANDAR.z0, RAMPA.z0 - 0.2], () => 0);
  t.grade('coberto', [RAMPA.x0, x1], [RAMPA.z0 - 0.2, z1], () => 0);
  t.grade('coberto', [x0, RAMPA.x1], [RAMPA.z0 - 0.2, z1], () => 0);
  const xs = [...new Set([...rampa.cortes, ...cortar(0, inclinada, 1)].map((d) => Math.round((RAMPA.x0 - d) * 1000) / 1000))].filter((x) => x >= RAMPA.x1 && x <= RAMPA.x0).sort((a, b) => a - b);
  t.grade('rampa', xs, [RAMPA.z0 - 0.2, z1], (x) => alturaRampa(x));
  for (const [a, b, c, d] of LAJES) t.grade('liso', cortar(a, b, 6), cortar(c, d, 6), () => ANDAR.y);
  // espelho entre a rampa e o piso de cima fica fechado pela própria laje
  const beiras = (meia: number) => [-meia, BARRA.face - meia, meia - BARRA.face, meia];
  for (const { x, z, y, rumo } of BATE_RODAS) {
    const [mx, mz] = Math.abs(Math.sin(rumo)) > 0.7 ? [BARRA.grossura, BARRA.comprimento] : [BARRA.comprimento, BARRA.grossura];
    t.grade('liso', beiras(mx).map((d) => x + d), beiras(mz).map((d) => z + d), (px, pz) => y + alturaDaBarra(px, pz, y > 1));
  }
  return t.malhas;
}

const PLANTA_VAGAS: readonly Area[] = VAGAS.flatMap(({ vaga }) => {
  const [a, b, c, d] = cantos(vaga) as [[number, number], [number, number], [number, number], [number, number]];
  const linha = (p: [number, number], q: [number, number]): Area => {
    const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
    const t = Math.hypot(dx, dz) / 0.05;
    const n: [number, number] = [dz / t, -dx / t];
    return { tipo: 'branca', y: vaga.y, pontos: [[p[0] - n[0], p[1] - n[1]], [p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]]] };
  };
  return [linha(a, d), linha(b, c)];
});

function planta(): Area[] {
  const areas: Area[] = [];
  const por = (tipo: TipoArea, x0: number, x1: number, z0: number, z1: number, y = 0) => areas.push({ tipo, y, pontos: retangulo(x0, x1, z0, z1) });
  por('piso', LOTE.x0, LOTE.x1, LOTE.z0, LOTE.z1);
  por('calcada', LOTE.x0, RAMPA.x1, RAMPA.z0, LOTE.z1);
  por('rua', RAMPA.x1, RAMPA.x0, RAMPA.z0, RAMPA.z1);
  for (const [x0, x1, z0, z1] of LAJES) por('piso', x0, x1, z0, z1, ANDAR.y);
  por('rua', RAMPA.x1, RAMPA.boca, RAMPA.z0, RAMPA.z1, ANDAR.y);
  const { portao: [xa, za], fim: [xb, zb], largura } = FAIXA;
  for (const s of [-1, 1]) {
    const [a, b] = [xa + (s * largura) / 2, xb + (s * largura) / 2];
    areas.push({ tipo: 'amarela', y: 0, pontos: [[a - 0.06, za], [a + 0.06, za], [b + 0.06, zb + 1.9], [b - 0.06, zb + 1.9]] });
  }
  return [...areas, ...PLANTA_VAGAS];
}

const ponto = (id: string, tipo: PontoDoLugar['tipo'], x: number, z: number, rumo: number, y = 0): PontoDoLugar => ({ id: `restaurante:${id}`, tipo, x, y, z, rumo });

/** Caminhos do manobrista: da porta aos dois portões, pelos corredores, e pela escada ao andar de cima. */
function passeios({ calcada }: Frente): Passeio[] {
  const p = (id: string, largura: number, pontos: V3[], ligaInicio: string[], ligaFim: string[]): Passeio => ({
    id: `restaurante:${id}`, largura, pontos, ligaInicio: ligaInicio.map((s) => `restaurante:${s}`), ligaFim: ligaFim.map((s) => `restaurante:${s}`), garagens: [],
  });
  const { entrada, saida } = PORTOES;
  const [xe, xs] = [entrada.x0 + 0.6, saida.x1 - 0.6];
  const xEscada = (ESCADA.x0 + ESCADA.x1) / 2;
  const alto = ANDAR.y;
  return [
    p('frente', 1.1, [[xs, calcada(xs), -0.5], [PORTA.x, calcada(PORTA.x), -1.4], [QUADRO.x, calcada(QUADRO.x), -1.5], [xe, calcada(xe), -0.5]], ['saida'], ['entrada']),
    p('entrada', 1, [[xe, calcada(xe), -0.5], [xe, 0, 1], [xe, 0, 13], [xe, 0, 25]], ['frente'], []),
    p('fundos', 1.2, [[xe, 0, 13], [xs, 0, 13]], ['entrada'], ['saida']),
    p('saida', 1, [[xs, calcada(xs), -0.5], [xs - 0.3, 0, 5], [xs - 0.3, 0, 13]], ['frente'], ['fundos', 'escada']),
    p('escada', 1, [[xEscada, 0, ESCADA.z0 - 0.4], [xEscada, 0, ESCADA.z0], [xEscada, alto, ESCADA.z1], [xEscada, alto, 12]], ['saida'], ['alto']),
    p('alto', 1.4, [[xEscada, alto, 12], [xEscada, alto, 18], [12, alto, 18]], ['escada'], []),
  ];
}

/** O lote inteiro. `frente` é a calçada e a rua que ele tem diante da porta. */
export function criarRestaurante(frente: Frente = NA_PITANGUEIRA): Restaurante {
  const { entrada, saida } = PORTOES;
  const { calcada } = frente;
  return {
    id: 'restaurante',
    frente,
    area: { x0: LOTE.x0, x1: LOTE.x1, z0: LOTE.z0, z1: LOTE.z1 },
    altura,
    rodavel: (x, z, y) => !encostaNaBarra(x, z, noAlto(x, z, y)),
    piso: () => 'concreto',
    malhas,
    fixos: corpos(frente).lista,
    planta: planta(),
    entradas: [
      { id: 'restaurante:entrada', x: (entrada.x0 + entrada.x1) / 2, y: 0, z: 0, rumo: Math.PI, largura: entrada.x1 - entrada.x0 },
      { id: 'restaurante:saida', x: (saida.x0 + saida.x1) / 2, y: 0, z: 0, rumo: Math.PI, largura: saida.x1 - saida.x0 },
    ],
    pontos: [
      ponto('porta', 'porta', PORTA.x, -0.6, Math.PI, calcada(PORTA.x)),
      ponto('embarque', 'embarque', PORTA.x, -1.6, Math.PI, calcada(PORTA.x)),
      ponto('chaves', 'chaves', QUADRO.x, -1.3, 0, calcada(QUADRO.x)),
      ponto('escada', 'escada', (ESCADA.x0 + ESCADA.x1) / 2, ESCADA.z0 - 0.4, 0),
      ponto('escadaAlto', 'escada', (ESCADA.x0 + ESCADA.x1) / 2, 11, 0, ANDAR.y),
    ],
    passeios: passeios(frente),
    lampadas: [
      ...TUBOS.filter((t) => !t.pisca).map(({ x, z }): V3 => [x, 2.25, z]), [-1, 4.9, 27.4],
      [9.9, 3.2, 3.5], [-12.8, 3.2, 3.5], [PORTA.x, 2.6, -1.2],
      ...POSTES_ALTOS.map(([x, z, vira]): V3 => [x, ANDAR.y + 4.4, z + vira * 0.9]),
    ],
  };
}
