import { MARCOS, acertoDosMarcos } from '../marcos';
import { emPisoDeMarco } from '../marcos/bloco';
import type { Bloco, LoteReservado } from './formato';
import type { Tecelao } from './malha';
import { alturaBorda, raioVia } from './perfil';

/** Um pedaço do eixo de uma rua, com o que ela ocupa de cada lado. */
export interface Eixo {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  /** Do eixo até a borda de fora, à esquerda e à direita de quem vai de a para b. */
  raioE: number;
  raioD: number;
  /** Altura da borda de fora em relação ao eixo. */
  bordaE: number;
  bordaD: number;
}

/** Eixos de todas as ruas e cruzamentos destes blocos. */
export function eixosDe(blocos: readonly Bloco[]): Eixo[] {
  const saida: Eixo[] = [];
  for (const b of blocos) {
    for (const v of b.vias) {
      const [cE, cD] = v.calcada;
      for (let k = 1; k < v.estacoes.length; k++) {
        const [p, q] = [v.estacoes[k - 1]!, v.estacoes[k]!];
        saida.push({ ax: p.x, ay: p.y, az: p.z, bx: q.x, by: q.y, bz: q.z, raioE: raioVia(v.g, cE), raioD: raioVia(v.g, cD), bordaE: alturaBorda(cE), bordaD: alturaBorda(cD) });
      }
    }
    for (const c of b.cruzamentos) {
      if (c.tipo === 2 && c.raio !== undefined) {
        // a praça redonda da rotatória: um anel de eixos a meio raio cobre o disco inteiro, com a calçada em volta
        const calcada = Math.max(...c.bracos.flatMap((q) => q.calcada));
        const [meio, fora] = [c.raio / 2, c.raio / 2 + (calcada > 0 ? calcada : 0.6) + 0.3];
        for (let k = 0; k < 12; k++) {
          const [a0, a1] = [(k / 12) * Math.PI * 2, ((k + 1) / 12) * Math.PI * 2];
          saida.push({ ax: c.x + Math.sin(a0) * meio, ay: c.y, az: c.z + Math.cos(a0) * meio, bx: c.x + Math.sin(a1) * meio, by: c.y, bz: c.z + Math.cos(a1) * meio, raioE: fora, raioD: fora, bordaE: alturaBorda(calcada), bordaD: alturaBorda(calcada) });
        }
      }
      for (const q of c.bracos) {
        // do meio para a estação do braço; a esquerda de quem sai é a esquerda das estações só quando a peça sai
        const [cE, cD] = q.sai ? q.calcada : [q.calcada[1], q.calcada[0]];
        const e = q.estacao;
        saida.push({ ax: c.x, ay: c.y, az: c.z, bx: e.x, by: e.y, bz: e.z, raioE: raioVia(q.g, cE), raioD: raioVia(q.g, cD), bordaE: alturaBorda(cE), bordaD: alturaBorda(cD) });
      }
    }
  }
  return saida;
}

/** Faixa plana em volta da rua, na altura da borda: o terreno só começa a subir ou descer depois dela. */
const BERMA = 3;
/** Em quantos metros o terreno sai da altura da rua e chega à do morro: é o talude. */
const TALUDE = 12;
const CELULA = 16;
/** Quanto o terreno fica abaixo da borda da rua: a saia da calçada cobre. */
const FOLGA = 0.04;

const suave = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** O chão fora das ruas: o morro, puxado para a altura da rua perto dela e sempre por baixo do que a rua ocupa. */
export class Chao {
  private readonly grade = new Map<number, Eixo[]>();

  /** `lotes` são os terrenos reservados: ali o chão fica assentado logo abaixo do piso do lote, que traz o piso dele. */
  constructor(private readonly morro: (x: number, z: number) => number, eixos: readonly Eixo[], private readonly lotes: readonly LoteReservado[] = []) {
    for (const e of eixos) {
      const alcance = Math.max(e.raioE, e.raioD) + BERMA + TALUDE;
      const [i0, i1] = [Math.floor((Math.min(e.ax, e.bx) - alcance) / CELULA), Math.floor((Math.max(e.ax, e.bx) + alcance) / CELULA)];
      const [j0, j1] = [Math.floor((Math.min(e.az, e.bz) - alcance) / CELULA), Math.floor((Math.max(e.az, e.bz) + alcance) / CELULA)];
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const k = i * 65536 + j;
          const l = this.grade.get(k);
          if (l) l.push(e);
          else this.grade.set(k, [e]);
        }
      }
    }
  }

  /** Altura do terreno e a distância até a borda da rua mais perto (negativa dentro dela, infinita longe de qualquer rua). */
  medir(x: number, z: number): { y: number; borda: number } {
    let teto = Infinity;
    let pesos = 0;
    let soma = 0;
    let perto = Infinity;
    for (const e of this.grade.get(Math.floor(x / CELULA) * 65536 + Math.floor(z / CELULA)) ?? []) {
      const [dx, dz] = [e.bx - e.ax, e.bz - e.az];
      const f = Math.min(1, Math.max(0, ((x - e.ax) * dx + (z - e.az) * dz) / (dx * dx + dz * dz || 1)));
      const [px, pz] = [e.ax + dx * f, e.az + dz * f];
      const esquerda = (x - px) * dz - (z - pz) * dx >= 0;
      const borda = Math.hypot(x - px, z - pz) - (esquerda ? e.raioE : e.raioD);
      if (borda >= BERMA + TALUDE) continue;
      const y = e.ay + (e.by - e.ay) * f;
      const topo = y + (esquerda ? e.bordaE : e.bordaD) - FOLGA;
      if (borda <= 0) teto = Math.min(teto, y - 0.3);
      else if (borda < BERMA) teto = Math.min(teto, topo);
      const peso = 1 / (Math.max(borda, 0) ** 2 + 0.25);
      pesos += peso;
      soma += peso * topo;
      perto = Math.min(perto, borda);
    }
    let y = this.morro(x, z);
    if (pesos > 0) {
      const rua = soma / pesos;
      y = rua + (y - rua) * suave((perto - BERMA) / TALUDE);
    }
    for (const l of this.lotes) {
      // no lote: u corre ao longo da frente e v entra nele
      const [sen, cos] = [Math.sin(l.rumo), Math.cos(l.rumo)];
      const u = (x - l.x) * cos - (z - l.z) * sen;
      const v = (x - l.x) * sen + (z - l.z) * cos;
      const fora = Math.hypot(Math.max(Math.abs(u) - l.frente / 2, 0), Math.max(-v, v - l.fundo, 0));
      if (fora > 7) continue;
      // em volta, o terreno chega na altura do lote em poucos metros: o muro dele segura o resto
      const alvo = l.y - 0.15;
      y = alvo + (y - alvo) * suave((fora - 0.6) / 6);
    }
    // campo do estádio e margem de lago acertam o terreno; a rua continua mandando na beira dela
    return { y: Math.min(acertoDosMarcos(x, z, y), teto), borda: perto };
  }

  altura = (x: number, z: number): number => this.medir(x, z).y;
}

/** Ruído suave de valor em 2D, sempre igual para o mesmo ponto. */
export function ruido(x: number, z: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const h = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const [fx, fz] = [suave(x - i), suave(z - j)];
  return (h(i, j) * (1 - fx) + h(i + 1, j) * fx) * (1 - fz) + (h(i, j + 1) * (1 - fx) + h(i + 1, j + 1) * fx) * fz;
}

/** Se algum ponto conhecido encosta neste quadrado. */
const perto = (x0: number, z0: number, lado: number): boolean => MARCOS.some((k) => Math.hypot(x0 + lado / 2 - k.centro[0], z0 + lado / 2 - k.centro[1]) < k.raio + lado);

/** Terreno do bloco numa grade de `passo` metros. O que fica bem por baixo das ruas não vira triângulo. */
export function tecerTerreno(t: Tecelao, chao: Chao, x0: number, z0: number, lado: number, passo: number): void {
  const n = Math.round(lado / passo);
  const ids = new Int32Array((n + 1) * (n + 1));
  const fundo = new Uint8Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const [x, z] = [x0 + i * passo, z0 + j * passo];
      const { y, borda } = chao.medir(x, z);
      // no centro, o que sobra entre a calçada e a fachada é pátio cimentado; no bairro é quintal, e longe da rua é mato
      const mato = Math.hypot(x, z) < 800 ? suave((borda - 6) / 8) : 1;
      const r = ruido(x * 0.07, z * 0.07) * 0.6 + ruido(x * 0.6, z * 0.6) * 0.4;
      const cor: [number, number, number] = [
        0.66 + (0.3 - 0.66) * mato + (r - 0.5) * 0.1,
        0.64 + (0.4 - 0.64) * mato + (r - 0.5) * 0.12,
        0.6 + (0.2 - 0.6) * mato + (r - 0.5) * 0.06,
      ];
      ids[j * (n + 1) + i] = t.ponto('grama', [x, y, z], undefined, cor);
      fundo[j * (n + 1) + i] = borda < -0.6 ? 1 : 0;
    }
  }
  // embaixo do piso de um ponto conhecido o terreno fica só na física
  const noPiso = new Uint8Array(ids.length);
  if (perto(x0, z0, lado)) for (let k = 0; k < noPiso.length; k++) noPiso[k] = emPisoDeMarco(x0 + (k % (n + 1)) * passo, z0 + Math.floor(k / (n + 1)) * passo) ? 1 : 0;
  const tri = (a: number, b: number, c: number) => {
    if (fundo[a]! && fundo[b]! && fundo[c]!) return;
    if (!(noPiso[a]! && noPiso[b]! && noPiso[c]!)) return t.tri('grama', ids[a]!, ids[b]!, ids[c]!);
    const no = (k: number) => {
      const [x, z] = [x0 + (k % (n + 1)) * passo, z0 + Math.floor(k / (n + 1)) * passo];
      return t.ponto('sobMarco', [x, chao.altura(x, z), z]);
    };
    t.tri('sobMarco', no(a), no(b), no(c));
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * (n + 1) + i;
      const [a, b, c, d] = [k, k + 1, k + n + 1, k + n + 2];
      tri(a, c, b);
      tri(b, c, d);
    }
  }
}
