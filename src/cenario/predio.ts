import { PointLight } from 'three';
import { PILARES, PREDIO } from '../mapa/obstaculos';
import { GARAGEM } from '../mapa/rua';
import { alturaChao } from '../mapa/terreno';
import { acabamento } from './camadas';
import { janela } from './construcao/aberturas';
import { type Canteiro, cinta, levantar, sortearJanelas, vaoJanela } from './construcao/corpo';
import { antena, arCondicionado, caixaDagua, medidor } from './construcao/miudezas';
import { CONCRETO, FIBROCIMENTO, sortearPaleta } from './construcao/paleta';
import { type Vao, parede, retangulo, volume } from './construcao/paredes';
import { FORRO, cobertura, platibanda } from './construcao/telhados';
import type { Malha } from './malha';
import { sorteio } from './ruido';

/** A luz do céu quase não entra na garagem. */
const LUZ_DENTRO = 0.26;

/** Prédio baixo sobre a garagem da missão. O `alto` some na câmera de cima, para enxergar o carro lá dentro. */
export function criarPredio(terreo: Malha, alto: Malha): PointLight {
  const p = PREDIO;
  const y = alturaChao(-10, GARAGEM.z);
  const teto = y + p.andar;
  const vao = GARAGEM.abertura / 2;
  const L = p.z1 - p.z0;
  const F = p.x1 - p.x0;
  const e = p.parede;
  const r = sorteio(4242);
  const paleta = { ...sortearPaleta(r, 0.45), esquadria: acabamento('liso', '#b4b8ba', { aspereza: 0.5, metal: true }) };
  const creme = acabamento('reboco', '#d3cab4', { sujeira: 0.5, baixo: 'mofo', falha: 0.16 });
  const pastilha = acabamento('pastilha', '#93a69f', { sujeira: 0.55, aspereza: 1.1 });
  const dentro = acabamento('reboco', '#cfcbbf', { sujeira: 0.45, baixo: 'concreto', falha: 0.22 });
  const barrado = acabamento('liso', '#8b8f8c', { sujeira: 0.5, baixo: 'concreto', falha: 0.25 });
  const ferro = acabamento('liso', '#2d3133', { aspereza: 0.65 });
  // x da frente que cai no meio do portão
  const g = p.z1 - GARAGEM.z;
  const frente = [[p.x1, p.z1], [p.x1, p.z0]] as const;

  terreo.com({ solo: y, semente: 0.37 }, () => terreo.entre(...frente, () => {
    const m = terreo;
    const boca: Vao = { x0: g - vao, x1: g + vao, y0: y - 0.3, y1: y + GARAGEM.altura, recuo: e };
    m.marcar('fachada');
    parede(m, 0, L, y - 0.3, teto, [boca], pastilha, teto + 0.4);
    m.com({ luz: LUZ_DENTRO }, () => {
      const pano = (a: readonly [number, number], b: readonly [number, number], vaos: Vao[] = []) => m.entre(a, b, (l) => {
        m.marcar('parede');
        parede(m, 0, l, y + 1.1, teto, vaos.map((v) => ({ ...v, y0: y + 1.1 })), dentro);
        parede(m, 0, l, y - 0.1, y + 1.1, vaos.map((v) => ({ ...v, y1: y + 1.1 })), barrado);
      });
      pano([L - e, -e], [e, -e], [{ x0: L - e - g - vao, x1: L - e - g + vao, y0: y, y1: y + GARAGEM.altura, recuo: 0 }]);
      pano([e, -e], [e, e - F]);
      pano([e, e - F], [L - e, e - F]);
      pano([L - e, e - F], [L - e, -e]);
      const amarelo = acabamento('liso', '#c4952c', { sujeira: 0.5, baixo: 'concreto', falha: 0.35 });
      const preto = acabamento('liso', '#2a2a29', { baixo: 'concreto', falha: 0.35 });
      const q = PILARES.meia;
      for (const [px, pz] of PILARES.pontos) {
        const [x, z] = [p.z1 - pz, px - p.x1];
        m.marcar('pilar');
        m.caixa(x - q, x + q, y - 0.1, teto, z - q, z + q, dentro, 'fted');
        // faixas de aviso no pilar, na altura do para-choque
        for (let i = 0; i < 5; i++) m.caixa(x - q - 0.004, x + q + 0.004, y + 0.25 + i * 0.16, y + 0.41 + i * 0.16, z - q - 0.004, z + q + 0.004, i % 2 ? preto : amarelo, 'fted');
      }
      m.marcar('teto');
      // vigas e canos no teto
      for (const x of [L * 0.33, L * 0.66]) m.caixa(x - 0.1, x + 0.1, teto - 0.3, teto, e - F, -e, dentro, 'edb');
      m.com({ classe: 'miudo' }, () => { for (const x of [1.1, 1.3]) m.tubo([x, teto - 0.2, e - F], [x, teto - 0.2, -e], 0.05, acabamento('liso', '#c9c5b8'), 7); });
      // portão basculante recolhido
      m.caixa(g - vao + 0.1, g + vao - 0.1, y + GARAGEM.altura + 0.05, y + GARAGEM.altura + 0.1, -2.6, -0.3, acabamento('enrolar', '#8f9592', { sujeira: 0.4 }), 'ftedb');
    });
    m.marcar('batente');
    for (const s of [-1, 1]) m.caixa(g + s * (vao + 0.03) - 0.04, g + s * (vao + 0.03) + 0.04, y, y + GARAGEM.altura, -e - 0.02, 0.02, ferro, 'fted');
    medidor(m, 1.2, y, 0, teto - 0.2);
  }));

  // andares de cima, com a frente avançada sobre a calçada
  const balanco = 0.4;
  const c: Canteiro = { m: alto, r, p: { ...paleta, parede: creme }, idade: 0.45, largura: L, quintal: y, chao: () => y };
  const est = { ...sortearJanelas(r), tipo: 'correr' as const, grade: false, l: 1.9, a: 1.3 };
  alto.com({ solo: y, semente: 0.71 }, () => alto.entre(...frente, () => {
    const m = alto;
    const contorno = retangulo(0, L, -F, balanco);
    m.marcar('andares');
    m.com({ luz: LUZ_DENTRO }, () => m.piso(e, L - e, teto, e - F, -e, FORRO, true));
    m.com({ luz: 0.6 }, () => m.piso(0, L, teto, 0, balanco, creme, true));
    const topo = levantar(c, {
      contorno, piso: teto + 0.3, andares: p.andares, pe: p.andar, base: 0.3,
      vaos: (lado, { comprimento: l, piso }) => {
        if (lado === 2) return [];
        const n = lado === 0 ? 4 : 3;
        return Array.from({ length: n }, (_, i) => lado !== 0 && i === 1
          ? { ...vaoJanela(c, est, (l * (i + 0.5)) / n, piso, { l: 0.75, a: 0.65, peitoril: 1.5 }), desenhar: janela(c.p, r, 'basculante') }
          : vaoJanela(c, est, (l * (i + 0.5)) / n, piso, { l: lado === 0 ? 1.9 : 1.4, peitoril: 0.98 }));
      },
    });
    for (let k = 0; k <= p.andares; k++) cinta(m, contorno, teto + 0.3 + k * p.andar - 0.26, teto + 0.3 + k * p.andar, 0.03, CONCRETO, [0, 1, 3]);
    // faixa de pastilha debaixo das janelas da frente
    m.entre(contorno[0]!, contorno[1]!, (l) => { for (let k = 0; k < p.andares; k++) m.caixa(0, l, teto + 0.32 + k * p.andar, teto + 1.2 + k * p.andar, 0, 0.02, pastilha, 'fc', { topo: teto + 1.24 + k * p.andar }); });
    for (const [k, x] of [[0, 3.0], [1, 9.4], [2, 6.1]] as const) arCondicionado(m, x, teto + 0.55 + k * p.andar, balanco);
    volume(m, contorno, topo, topo + 0.7, creme, () => [], topo + 0.7);
    platibanda(m, contorno, topo, 0.7, creme, CONCRETO);
    cobertura(m, contorno, topo + 0.08, FIBROCIMENTO, 0.04);
    caixaDagua(m, 4, topo + 0.5, -7, r);
    caixaDagua(m, 5.8, topo + 0.5, -7.2, r);
    antena(m, 9, topo + 0.4, -5, r);
  }));

  const luz = new PointLight('#ffe9c4', 26, 13, 1.7);
  luz.position.set(-13.2, teto - 0.4, GARAGEM.z - 0.6);
  return luz;
}
