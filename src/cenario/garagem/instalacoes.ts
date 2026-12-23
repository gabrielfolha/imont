import { MeshStandardMaterial } from 'three';
import { ABRIGOS, BARRA, BATE_RODAS, CABINE, CANCELAS, EXTINTORES, TUBOS } from '../../lugares/restaurante/moveis';
import { ANDAR, DEPOSITO, LOTE, PORTA_DO_PATIO, RAMPA, SALAO } from '../../lugares/restaurante/medidas';
import { type Acabamento, acabamento } from '../camadas';
import type { P3 } from '../malha';
import type { Materiais } from '../materiais';
import type { Montador } from '../montador';
import { olhar, trocar } from '../superficie';
import { TETO, claridade } from './claridade';
import { type Decalques, direitaDe } from './decalques';
import { type Sinal, proporcao } from './sinais';

type P2 = readonly [x: number, z: number];

const ENFEITE = { solido: false } as const;
const ACESA = { solido: false, sombra: false } as const;
const ferro = (cor: string, aspereza = 0.6): Acabamento => acabamento('liso', cor, { aspereza });
const VERMELHO = ferro('#a8231b', 0.55);
const ZINCO = acabamento('liso', '#a4a8aa', { aspereza: 0.6, metal: true });
const BRANCO = ferro('#e6e4dc', 0.75);
const PRETO = ferro('#17181a', 0.8);
const AMARELO = ferro('#dba423', 0.7);
const PVC = ferro('#cfccc0', 0.7);
const FUNDO = LOTE.z1 - LOTE.parede;
const LESTE = LOTE.x1 - LOTE.parede;
const OESTE = LOTE.x0 + LOTE.parede;

/** O tubo que está para queimar: aceso quase sempre, e de repente engasga. */
let engasga: MeshStandardMaterial | null = null;
export function tuboRuim(): MeshStandardMaterial {
  if (engasga) return engasga;
  const m = new MeshStandardMaterial({ color: '#d8d8d2', emissive: '#f4f0e2', emissiveIntensity: 4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tempo = olhar.tempo;
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': '#include <common>\nuniform float tempo;',
      '#include <emissivemap_fragment>': `#include <emissivemap_fragment>
      float ciclo = fract(tempo / 6.1);
      totalEmissiveRadiance *= ciclo < 0.66 ? 1.0 : 0.05 + 0.95 * step(0.52, fract(sin(floor(tempo * 14.0) * 12.9898) * 43758.5453));`,
    });
  };
  m.customProgramCacheKey = () => 'tubo-ruim';
  return (engasga = m);
}

/** Desenha com a luz que chega naquele ponto do estacionamento. */
const naLuz = ({ malha }: Montador, x: number, z: number, desenhar: () => void, y = 1.4): void => malha.com({ luz: claridade(x, y, z) }, desenhar);

/** Luminária de duas lâmpadas, presa no forro por dois arames para passar por baixo das vigas. */
function luminarias(b: Montador, m: Materiais): void {
  const { malha } = b;
  for (const { x, z, deLado, pisca } of TUBOS) {
    const caixa = (l: number, c: number, y0: number, y1: number, desvio: number, mat: Parameters<Montador['caixa']>[0], op: Parameters<Montador['caixa']>[8]) => {
      const [dx, dz] = deLado ? [l, c] : [c, l];
      const [px, pz] = deLado ? [x, z + desvio] : [x + desvio, z];
      b.caixa(mat, px - dx, px + dx, y0, y1, pz - dz, pz + dz, 1, op);
    };
    malha.com({ luz: 0.6 }, () => {
      caixa(0.64, 0.085, 2.3, 2.335, 0, BRANCO, ENFEITE);
      for (const s of [-0.5, 0.5]) {
        const [px, pz] = deLado ? [x + s, z] : [x, z + s];
        malha.calado(() => malha.com({ classe: 'miudo' }, () => malha.tubo([px, 2.33, pz], [px, TETO, pz], 0.006, ZINCO, 3)));
      }
    });
    for (const s of [-0.042, 0.042]) caixa(0.6, 0.014, 2.27, 2.298, s, pisca ? tuboRuim() : m.lampada, ACESA);
  }
}

/** Rede de incêndio, bandeja de cabos e o esgoto do salão, tudo à mostra como em toda garagem. */
function canos(b: Montador): void {
  const { malha } = b;
  const trecho = (a: P3, c: P3, raio: number, tinta: Acabamento, lados = 7) => {
    // em pedaços curtos, para a luz mudar ao longo do cano
    const l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = Math.max(1, Math.round(l / 2.4));
    const em = (t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
    for (let i = 0; i < n; i++) {
      const [p, q] = [em(i / n), em((i + 1) / n)];
      naLuz(b, (p[0] + q[0]) / 2, Math.max(ANDAR.z0 + 0.01, (p[2] + q[2]) / 2), () => malha.tubo(p, q, raio, tinta, lados));
    }
  };
  malha.calado(() => malha.com({ classe: 'miudo' }, () => {
    const ALTO = 2.275;
    const [x0, z0, z1] = [8.15, ANDAR.z0 + 0.2, FUNDO - 0.06];
    trecho([x0, ALTO, z0], [x0, ALTO, z1], 0.036, VERMELHO, 8);
    // desce até cada armário de mangueira
    trecho([x0, ALTO, z1], [16.2, ALTO, z1], 0.03, VERMELHO);
    trecho([16.2, ALTO, z1], [16.2, 1.6, z1], 0.03, VERMELHO);
    trecho([-11.1, ALTO, 14.7], [-11.1, ALTO, DEPOSITO.z - 0.06], 0.026, VERMELHO);
    trecho([-11.1, ALTO, DEPOSITO.z - 0.06], [-11.1, 1.6, DEPOSITO.z - 0.06], 0.026, VERMELHO);
    for (const [xa, xb, z] of [[OESTE, LESTE, 14.7], [DEPOSITO.x1, LESTE, 19.7], [DEPOSITO.x1, LESTE, 24.1]] as const) {
      trecho([xa + 0.02, ALTO, z], [xb - 0.02, ALTO, z], 0.024, VERMELHO, 6);
      for (let x = xa + 1.5; x < xb - 0.8; x += 3) naLuz(b, x, z, () => {
        malha.tubo([x, ALTO, z], [x, ALTO - 0.065, z], 0.013, ZINCO, 5);
        malha.tubo([x, ALTO - 0.062, z], [x, ALTO - 0.068, z], 0.034, ZINCO, 8, 0.034, true);
      });
    }
    // braçadeiras
    for (let z = z0 + 1.2; z < z1; z += 3) naLuz(b, x0, z, () => malha.caixa(x0 - 0.012, x0 + 0.012, ALTO, TETO, z - 0.02, z + 0.02, ZINCO, 'ftedb'));
    // eletrocalha e um fio que alguém puxou depois
    for (let z = z0; z < z1 - 0.1; z += 2.4) naLuz(b, 11.1, z + 1.2, () => {
      const fim = Math.min(z1, z + 2.4);
      malha.caixa(11, 11.2, 2.27, 2.275, z, fim, ZINCO, 'cb');
      for (const x of [11, 11.196]) malha.caixa(x, x + 0.004, 2.27, 2.33, z, fim, ZINCO, 'ed');
      malha.caixa(11.03, 11.15, 2.275, 2.3, z, fim, PRETO, 'cfted');
    });
    trecho([11.02, 2.3, 17.3], [9.6, 2.34, 17.3], 0.008, PRETO, 4);
    trecho([SALAO.x0 + 0.4, 2.2, SALAO.z1 + 0.12], [SALAO.x1 - 0.5, 2.27, SALAO.z1 + 0.12], 0.055, PVC, 8);
  }));
}

/** Placa pendurada no forro, com as duas faces escritas ou só a da frente. */
function pendurada(b: Montador, d: Decalques, s: Sinal, x: number, z: number, n: P2, largura: number, base = 2.2, verso: Sinal | null = null): void {
  const { malha } = b;
  const alto = largura / proporcao(s);
  const e = direitaDe(n);
  const [mx, mz] = [Math.abs(e[0]) * (largura / 2) + Math.abs(n[0]) * 0.012, Math.abs(e[2]) * (largura / 2) + Math.abs(n[1]) * 0.012];
  naLuz(b, x, z, () => {
    malha.calado(() => malha.com({ classe: 'miudo' }, () => {
      malha.caixa(x - mx, x + mx, base, base + alto, z - mz, z + mz, ferro('#2a2d30'));
      for (const k of [-0.4, 0.4]) if (base + alto < TETO - 0.03) malha.tubo([x + e[0] * largura * k, base + alto, z + e[2] * largura * k], [x + e[0] * largura * k, TETO, z + e[2] * largura * k], 0.005, ZINCO, 3);
    }));
  });
  // clara o bastante para ler: quem põe placa põe onde tem luz
  const luz = Math.max(0.45, claridade(x + n[0], 1.6, z + n[1]));
  d.naParede(s, x + n[0] * 0.012, base + alto / 2, z + n[1] * 0.012, n, largura, alto, { luz });
  if (verso) d.naParede(verso, x - n[0] * 0.012, base + alto / 2, z - n[1] * 0.012, [-n[0], -n[1]], largura, alto, { luz });
}

/** Espelho convexo numa haste, virado para `mira`. */
function espelho(b: Montador, d: Decalques, meio: P3, mira: P3, raio: number): void {
  const [dx, dy, dz] = [mira[0] - meio[0], mira[1] - meio[1], mira[2] - meio[2]];
  const l = Math.hypot(dx, dy, dz);
  const n: P3 = [dx / l, dy / l, dz / l];
  const h = Math.hypot(n[0], n[2]);
  const direita: P3 = [n[2] / h, 0, -n[0] / h];
  const cima: P3 = [n[1] * direita[2] - n[2] * direita[1], n[2] * direita[0] - n[0] * direita[2], n[0] * direita[1] - n[1] * direita[0]];
  const atras: P3 = [meio[0] - n[0] * 0.05, meio[1] - n[1] * 0.05, meio[2] - n[2] * 0.05];
  naLuz(b, meio[0], meio[2], () => b.malha.calado(() => b.malha.tubo(atras, meio, raio * 0.72, PRETO, 16, raio * 0.99, true)));
  d.noPlano('espelho', [meio[0] + n[0] * 0.006, meio[1] + n[1] * 0.006, meio[2] + n[2] * 0.006], direita, cima, raio * 2, raio * 2, { luz: Math.max(0.6, claridade(...meio)) });
}

/** Bate-rodas: de concreto no térreo, de borracha em cima. É a mesma forma em que o pneu encosta. */
function bateRodas({ malha }: Montador): void {
  const concreto = acabamento('concreto', '#d9b24a', { aspereza: 0.9, baixo: 'concreto', falha: 0.3 });
  const { grossura: g, comprimento: c, alto: h, face: f } = BARRA;
  const PARTES = 6;
  malha.calado(() => malha.com({ classe: 'miudo' }, () => {
    for (const { x, z, y, rumo } of BATE_RODAS) {
      const [nx, nz] = [Math.sin(rumo), Math.cos(rumo)];
      malha.com({ luz: claridade(x + nx, y, z + nz) }, () => malha.em({ x, y, z, dx: nz, dz: -nx }, () => {
        const parte = (a: number, b: number, tinta: Acabamento) => {
          const [ta, tb] = [Math.max(a, f - c), Math.min(b, c - f)];
          malha.face([[a, 0, g], [b, 0, g], [tb, h, g - f], [ta, h, g - f]], tinta);
          malha.face([[b, 0, -g], [a, 0, -g], [ta, h, f - g], [tb, h, f - g]], tinta);
          malha.piso(ta, tb, h, f - g, g - f, tinta);
        };
        if (!y) parte(-c, c, concreto);
        else for (let i = 0; i < PARTES; i++) parte(-c + (i * 2 * c) / PARTES, -c + ((i + 1) * 2 * c) / PARTES, i % 2 ? AMARELO : PRETO);
        for (const s of [-1, 1]) malha.face(([[0, c, g], [h, c - f, g - f], [h, c - f, f - g], [0, c, -g]] as const).map(([py, px, pz]): P3 => [s * px, py, s * pz]), !y ? concreto : s > 0 ? AMARELO : PRETO);
      }));
    }
  }));
}

function incendio(b: Montador, d: Decalques): void {
  const { malha } = b;
  for (const c of ABRIGOS) {
    malha.marcar('mangueira');
    const x = (c.x0 + c.x1) / 2;
    naLuz(b, x, c.z0 - 0.3, () => malha.peca('extintor', x, (c.z0 + c.z1) / 2, () => {
      malha.caixa(c.x0, c.x1, c.base, c.topo, c.z0, c.z1, VERMELHO);
      malha.calado(() => {
        malha.caixa(c.x0 + 0.06, c.x1 - 0.06, c.base + 0.3, c.topo - 0.07, c.z0 - 0.004, c.z0, PRETO, 't');
        malha.tubo([c.x1 - 0.1, c.base + 0.16, c.z0], [c.x1 - 0.1, c.base + 0.16, c.z0 - 0.025], 0.022, ZINCO, 8, 0.022, true);
      });
    }));
    d.naParede('hidrante', x, 1.98, c.z1 - 0.006, [0, -1], 0.42);
  }
  for (const c of EXTINTORES) {
    malha.marcar('extintor');
    const [x, z, raio] = [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, 0.075];
    naLuz(b, x, z - 0.2, () => malha.peca('extintor', x, z, () => {
      malha.tubo([x, c.base, z], [x, c.topo - 0.18, z], raio, VERMELHO, 12);
      malha.tubo([x, c.topo - 0.18, z], [x, c.topo - 0.1, z], raio, VERMELHO, 12, 0.025, true);
      malha.tubo([x, c.topo - 0.1, z], [x, c.topo, z], 0.022, PRETO, 6, 0.03, true);
      malha.calado(() => malha.com({ classe: 'miudo' }, () => malha.tubo([x + 0.03, c.topo - 0.05, z], [x + raio, c.base + 0.12, z], 0.012, PRETO, 5)));
    }));
    const lateral = c.x0 === SALAO.x1;
    d.naParede('extintor', lateral ? c.x0 + 0.006 : x, 1.62, lateral ? z : c.z1 - 0.006, lateral ? [1, 0] : [0, -1], 0.26);
  }
  malha.marcar('resto');
}

/** Cabine de quem abre a cancela, com a cancela aberta. */
function guarita(b: Montador, m: Materiais, d: Decalques): void {
  const { malha } = b;
  const { x0, x1, z0, z1, topo } = CABINE;
  const parede = acabamento('reboco', '#e6e3d8', { baixo: 'concreto', falha: 0.12 });
  b.caixa(parede, x0, x1, -0.1, 0.98, z0, z1);
  b.caixa(ferro('#3b7d4f', 0.7), x0 - 0.004, x1 + 0.004, 0.1, 0.62, z0 - 0.004, z1 + 0.004, 1, ENFEITE);
  b.caixa(m.vidro, x0 + 0.03, x1 - 0.03, 0.98, 2.04, z0 + 0.03, z1 - 0.03, 1, ENFEITE);
  for (const x of [x0, x1 - 0.06]) for (const z of [z0, (z0 + z1) / 2 - 0.03, z1 - 0.06]) b.caixa(BRANCO, x, x + 0.06, 0.98, 2.04, z, z + 0.06, 1, ENFEITE);
  b.caixa(BRANCO, x0 - 0.03, x1 + 0.03, 0.96, 1.01, z0 - 0.03, z1 + 0.03, 1, ENFEITE);
  b.caixa(parede, x0, x1, 2.04, 2.2, z0, z1, 3, ENFEITE);
  b.caixa(ferro('#4c5052', 0.9), x0 - 0.16, x1, 2.2, topo, z0 - 0.1, z1 + 0.16, 1, ENFEITE);
  d.naParede('volto', x0 + 0.03, 1.62, z0 + 0.5, [-1, 0], 0.36);
  d.naParede('bilhete2', x0 + 0.03, 1.55, z1 - 0.42, [-1, 0], 0.34);
  for (const c of CANCELAS) {
    const [x, z] = [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2];
    malha.marcar('cancela');
    // tudo na malha, até as listras: ela cai inteira quando um carro bate
    malha.peca('cancela', x, z, () => {
      malha.caixa(c.x0, c.x1, -0.1, 1, c.z0, c.z1, AMARELO);
      malha.caixa(c.x0 - 0.01, c.x1 + 0.01, 1, 1.04, c.z0 - 0.01, c.z1 + 0.01, PRETO);
      for (const [px, a, e] of [[c.x0 - 0.002, c.z0, c.z1], [c.x1 + 0.002, c.z1, c.z0]] as const) {
        for (let y = 0.06; y < 0.6; y += 0.24) malha.face([[px, y, a], [px, y + 0.2, e], [px, y + 0.32, e], [px, y + 0.12, a]], PRETO);
      }
      // braço em pé, um tico tombado
      const em = (t: number): P3 => [x + t * 0.05, 0.9 + t * 0.29, z];
      for (let i = 0; i < 10; i++) malha.tubo(em(i), em(i + 1), 0.036, i % 2 ? VERMELHO : BRANCO, 6, 0.036, i === 9);
    });
  }
  malha.marcar('resto');
}

/** Tudo que orienta quem chega pela primeira vez, e um pouco de desabafo de quem trabalha ali. */
function placas(b: Montador, m: Materiais, d: Decalques): void {
  // na testa da laje, para ler ainda do portão
  d.naParede('entrada', 9.95, 3.12, ANDAR.z0, [0, -1], 3, undefined, { luz: 0.9 });
  d.naParede('piso1', 13.6, 3.28, ANDAR.z0, [0, -1], 1.7, undefined, { luz: 0.9 });
  d.naParede('piso2', 13.6, 2.74, ANDAR.z0, [0, -1], 1.7, undefined, { luz: 0.9 });
  // a barra que avisa antes de a laje avisar
  pendurada(b, d, 'altura', 9.95, ANDAR.z0 - 0.06, [0, -1], 2.94, 2.2);
  pendurada(b, d, 'altura', RAMPA.boca + 0.2, (RAMPA.z0 + FUNDO) / 2, [1, 0], 2.7, 2.2);
  pendurada(b, d, 'saida', 8.7, 15.2, [0, -1], 0.92, 2.2, 'farol');
  pendurada(b, d, 'piso2', 9.9, 23.9, [0, -1], 0.86, 2.18);
  pendurada(b, d, 'saidaReto', 1.6, 13.1, [1, 0], 0.92);
  pendurada(b, d, 'saida', -9.2, 13.1, [1, 0], 0.92);
  pendurada(b, d, 'saidaReto', -12.75, ANDAR.z0 + 0.4, [0, 1], 0.92);
  d.naParede('piso2', 8.1, 1.72, FUNDO - 0.006, [0, -1], 1.7);
  d.naParede('saida', OESTE + 0.006, 1.75, 14.6, [1, 0], 1.9);
  d.naParede('dez', SALAO.x1 + 0.006, 1.95, 1.4, [1, 0], 0.55);
  d.naParede('farol', SALAO.x1 + 0.006, 2.95, 5.2, [1, 0], 1.1);
  d.naParede('objetos', SALAO.x1 + 0.006, 1.86, 5.2, [1, 0], 1.05);
  d.naParede('objetos', -2.6, 1.68, RAMPA.z0 - 0.206, [0, -1], 0.9);
  d.naParede('dez', -8.5, ANDAR.y + 0.47, ANDAR.z0 + 0.156, [0, 1], 0.5);
  // em cima, a rampa de volta fica à direita de quem chega na parede do fundo do corredor
  d.naParede('saida', OESTE + 0.006, ANDAR.y + 0.47, 22.6, [1, 0], 1.9);
  d.naParede('bilhete1', DEPOSITO.x1 + 0.006, 1.62, 19.9, [1, 0], 0.42);
  // porta do salão para o pátio
  const [za, zb, x] = [PORTA_DO_PATIO.z - PORTA_DO_PATIO.largura / 2, PORTA_DO_PATIO.z + PORTA_DO_PATIO.largura / 2, SALAO.x1];
  b.caixa(m.liso('#3b2416', 0.6), x, x + 0.03, 0, 2.16, za - 0.08, zb + 0.08, 1, ENFEITE);
  b.caixa(m.madeira, x + 0.01, x + 0.045, 0.02, 2.08, za, zb, 1, ENFEITE);
  b.caixa(m.vidro, x + 0.02, x + 0.05, 0.98, 1.92, za + 0.16, zb - 0.16, 1, ENFEITE);
  b.caixa(m.metalClaro, x + 0.045, x + 0.056, 0.9, 1.2, zb - 0.11, zb - 0.085, 1, ENFEITE);
  d.naParede('cliente', x + 0.006, 2.42, (za + zb) / 2, [1, 0], 1.25);
  // na quina de baixo da rampa um não vê o outro
  espelho(b, d, [6.6, 2.02, FUNDO - 0.22], [8.6, 1.3, 22], 0.3);
  espelho(b, d, [OESTE + 0.22, 2.02, 10.9], [-10, 1.3, 13.4], 0.3);
  d.naParede('zebra', RAMPA.boca, 0.6, RAMPA.z0 - 0.1, [1, 0], 0.2, 1.2, { recorte: [0, 0.66, 0, 1] });
}

export function criarInstalacoes(b: Montador, m: Materiais, d: Decalques): void {
  luminarias(b, m);
  canos(b);
  bateRodas(b);
  incendio(b, d);
  guarita(b, m, d);
  placas(b, m, d);
}
