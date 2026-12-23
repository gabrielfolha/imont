import type { FichaCarro } from '../carros';
import { contorno } from '../fisica/forma';
import type { Marcha } from '../fisica/trem';
import { type Arredores, dentroDe } from './arredores';
import type { Ponto } from './via';

export type Setor = 'frenteEsquerda' | 'frente' | 'frenteDireita' | 'trasEsquerda' | 'tras' | 'trasDireita';
export const SETORES: readonly Setor[] = ['frenteEsquerda', 'frente', 'frenteDireita', 'trasEsquerda', 'tras', 'trasDireita'];

/** Até onde (m) enxerga o sensor do meio do para-choque e o da quina. */
const ALCANCE = { meio: 1.5, quina: 0.8 };
/** Partes do alcance em que a cor muda. */
const AMARELO = 0.55;
const VERMELHO = 0.26;
/** Daqui para dentro o bipe não para mais. */
const CONTINUO = 0.15;
/** Segundos entre um bipe e outro, no limite do alcance e quase encostando. */
const INTERVALO = { longe: 0.62, perto: 0.13 };
/** Acima disto (m/s) o sensor se desliga; volta um pouco abaixo, para não piscar. */
const DESLIGA = 3.4;
const LIGA = 2.8;
/** Parado há este tempo, o bipe se cala: a distância não muda mais. */
const CALAR = 1.5;

/** 0 verde, 1 amarelo, 2 vermelho; nulo é nada por perto. */
export type Nivel = 0 | 1 | 2 | null;

export interface LeituraSensor {
  visivel: boolean;
  niveis: Record<Setor, Nivel>;
  bipe: { onde: 'frente' | 'tras'; /** Segundos entre bipes; 0 é som contínuo. */ intervalo: number } | null;
}

interface Olho {
  setor: Setor;
  onde: Ponto;
  /** Para onde aponta, em radianos a partir da frente, positivo para a esquerda. */
  rumo: number;
  /** Metade da abertura. */
  abre: number;
  alcance: number;
}

const direcao = (a: number): Ponto => [Math.sin(a), Math.cos(a)];

/** Distância do olho até o lado ab de um obstáculo, contando só o que está dentro do cone. */
function ateLado(o: Olho, a: Ponto, b: Ponto): number {
  const [sx, sz] = o.onde;
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const noCone = (x: number, z: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(x, z) - o.rumo), Math.cos(Math.atan2(x, z) - o.rumo))) <= o.abre;
  let menor = Infinity;
  const t = Math.min(1, Math.max(0, ((sx - a[0]) * dx + (sz - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  for (const k of [t, 0, 1]) {
    const [x, z] = [a[0] + dx * k - sx, a[1] + dz * k - sz];
    if (noCone(x, z)) menor = Math.min(menor, Math.hypot(x, z));
  }
  // o ponto mais perto pode estar fora do cone: vale onde a beira dele corta o lado
  for (const s of [-1, 1]) {
    const [rx, rz] = direcao(o.rumo + s * o.abre);
    const det = rx * dz - rz * dx;
    if (Math.abs(det) < 1e-9) continue;
    const longe = ((a[0] - sx) * dz - (a[1] - sz) * dx) / det;
    const k = ((a[0] - sx) * rz - (a[1] - sz) * rx) / det;
    if (longe > 0 && k >= 0 && k <= 1) menor = Math.min(menor, longe);
  }
  return menor;
}

/** Na pele do para-choque da frente (`s` 1) ou de trás (-1), a `x` do meio do carro. */
function naPonta(corpo: readonly Ponto[], x: number, s: 1 | -1): Ponto {
  let z = -Infinity;
  corpo.forEach((a, i) => {
    const b = corpo[(i + 1) % corpo.length]!;
    if (Math.min(a[0], b[0]) <= x && Math.max(a[0], b[0]) >= x && a[0] !== b[0]) z = Math.max(z, s * (a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])));
  });
  return [x, s * z];
}

/** O que mais avança para esse rumo, três dedos para dentro: a quina que encosta lê zero. */
function naQuina(corpo: readonly Ponto[], rumo: number): Ponto {
  const [dx, dz] = direcao(rumo);
  const [x, z] = corpo.reduce((m, p) => (p[0] * dx + p[1] * dz > m[0] * dx + m[1] * dz ? p : m));
  return [x - dx * 0.04, z - dz * 0.04];
}

/** Sensor de estacionamento: oito olhos nos para-choques, seis setores no painel e um bipe. Só enxerga o que tem altura; guia, não. */
export class SensorEstacionamento {
  private readonly olhos: Olho[];
  private ligado = true;
  private parado = 0;

  constructor(f: FichaCarro) {
    const corpo = contorno(f);
    const G = Math.PI / 180;
    this.olhos = [];
    for (const [nome, giro, s] of [['frente', 0, 1], ['tras', Math.PI, -1]] as const) {
      for (const lado of [1, -1] as const) {
        const quina = `${nome}${lado > 0 ? 'Esquerda' : 'Direita'}` as Setor;
        const rumo = giro + lado * s * 52 * G;
        this.olhos.push(
          { setor: nome, onde: naPonta(corpo, lado * f.largura * 0.22, s), rumo: giro, abre: 42 * G, alcance: ALCANCE.meio },
          { setor: quina, onde: naQuina(corpo, rumo), rumo, abre: 44 * G, alcance: ALCANCE.quina },
        );
      }
    }
  }

  /** Quão perto está o obstáculo de cada setor: 1 no limite do alcance, 0 encostado; nulo sem nada. */
  medir({ objetos }: Pick<Arredores, 'objetos'>): Record<Setor, number | null> {
    const saida = Object.fromEntries(SETORES.map((s) => [s, null])) as Record<Setor, number | null>;
    for (const o of this.olhos) {
      let menor = Infinity;
      for (const { pontos } of objetos) {
        if (dentroDe(o.onde, pontos)) menor = 0;
        for (let i = 0; i < pontos.length; i++) menor = Math.min(menor, ateLado(o, pontos[i]!, pontos[(i + 1) % pontos.length]!));
      }
      const parte = menor / o.alcance;
      if (parte < 1 && parte < (saida[o.setor] ?? 1)) saida[o.setor] = parte;
    }
    return saida;
  }

  atualizar(a: Arredores, velocidade: number, marcha: Marcha, freioMao: boolean, dt: number): LeituraSensor {
    const v = Math.abs(velocidade);
    this.ligado = v < (this.ligado ? DESLIGA : LIGA);
    this.parado = v < 0.03 ? this.parado + dt : 0;
    const partes = this.medir(a);
    const niveis = Object.fromEntries(SETORES.map((s) => {
      const p = partes[s];
      return [s, p === null ? null : p < VERMELHO ? 2 : p < AMARELO ? 1 : 0];
    })) as LeituraSensor['niveis'];
    // o automático entra em P sozinho a cada parada da manobra: ali o desenho fica, só o bipe se cala
    const visivel = this.ligado && !freioMao && SETORES.some((s) => partes[s] !== null);
    return { visivel, niveis, bipe: visivel && marcha !== 'P' && this.parado < CALAR ? this.bipar(partes, marcha === 'R' || velocidade < -0.1) : null };
  }

  /** Para a frente só a frente avisa. Na ré avisam a traseira e as quinas da frente, que varrem para o lado. */
  private bipar(partes: Record<Setor, number | null>, re: boolean): LeituraSensor['bipe'] {
    const ouvidos = SETORES.filter((s) => s.startsWith('frente') !== re || (re && s !== 'frente' && s.startsWith('frente')));
    let [onde, menor]: [Setor | null, number] = [null, 1];
    for (const s of ouvidos) {
      const p = partes[s];
      if (p !== null && p < menor) [onde, menor] = [s, p];
    }
    if (!onde) return null;
    const k = (menor - CONTINUO) / (1 - CONTINUO);
    return { onde: onde.startsWith('frente') ? 'frente' : 'tras', intervalo: k <= 0 ? 0 : INTERVALO.perto + (INTERVALO.longe - INTERVALO.perto) * k };
  }
}
