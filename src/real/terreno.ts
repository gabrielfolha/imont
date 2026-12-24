import { alturaNoCruzamento, contornoDeFora } from './cruzamentos';
import { MARCOS, acertoDosMarcos } from '../marcos';
import { emPisoDeMarco } from '../marcos/bloco';
import { cobertura, onda, terraVermelha } from './cobertura';
import type { Bloco, LoteReservado, Predio } from './formato';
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
  /** A ponta `a` (ou `b`) dá num cruzamento: para lá dela quem cobre o chão é o cruzamento, não esta rua. */
  cortaA?: boolean;
  cortaB?: boolean;
  /** Eixo de cruzamento: o contorno de tudo o que o cruzamento desenha. O terreno só some dentro dele. */
  praca?: Praca;
}

/** O contorno de fora de um cruzamento, em (x, z). */
export interface Praca {
  pts: [number, number][];
}

/** Distância de um ponto à beira do contorno: negativa dentro, positiva fora. */
function naPraca(p: Praca, x: number, z: number): number {
  let dentro = false;
  let perto = Infinity;
  const c = p.pts;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [a, b] = [c[i]!, c[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const [ex, ez] = [x - a[0] - dx * f, z - a[1] - dz * f];
    perto = Math.min(perto, ex * ex + ez * ez);
  }
  return Math.sqrt(perto) * (dentro ? -1 : 1);
}

/** Eixos de todas as ruas e cruzamentos destes blocos. */
export function eixosDe(blocos: readonly Bloco[]): Eixo[] {
  const saida: Eixo[] = [];
  for (const b of blocos) {
    for (const v of b.vias) {
      const [cE, cD] = v.calcada;
      for (let k = 1; k < v.estacoes.length; k++) {
        const [p, q] = [v.estacoes[k - 1]!, v.estacoes[k]!];
        saida.push({ ax: p.x, ay: p.y, az: p.z, bx: q.x, by: q.y, bz: q.z, raioE: raioVia(v.g, cE), raioD: raioVia(v.g, cD), bordaE: alturaBorda(cE), bordaD: alturaBorda(cD), cortaA: k === 1 && v.pontas[0].cruzamento, cortaB: k === v.estacoes.length - 1 && v.pontas[1].cruzamento });
      }
    }
    for (const c of b.cruzamentos) {
      const praca: Praca = { pts: contornoDeFora(c) };
      if (c.tipo === 2 && c.raio !== undefined) {
        // a praça redonda da rotatória: um anel de eixos a meio raio cobre o asfalto, e outro, no meio da calçada de
        // fora, dá ao terreno a altura certa da beira (a praça acompanha a ladeira das ruas que chegam)
        const calcada = Math.max(...c.bracos.flatMap((q) => q.calcada));
        const faixa = calcada > 0 ? calcada : 0.6;
        const aneis: [raio: number, meia: number][] = [[c.raio / 2, c.raio / 2 + 0.2], [c.raio + faixa / 2, faixa / 2 + 0.15]];
        for (const [raio, meia] of aneis) {
          const pts = Array.from({ length: 17 }, (_, k): [number, number, number] => {
            const [x, z] = [c.x + Math.sin((k / 16) * Math.PI * 2) * raio, c.z + Math.cos((k / 16) * Math.PI * 2) * raio];
            return [x, alturaNoCruzamento(c, x, z), z];
          });
          for (let k = 0; k < 16; k++) {
            const [p, q] = [pts[k]!, pts[k + 1]!];
            saida.push({ ax: p[0], ay: p[1], az: p[2], bx: q[0], by: q[1], bz: q[2], raioE: meia, raioD: meia, bordaE: alturaBorda(calcada), bordaD: alturaBorda(calcada), praca });
          }
        }
      }
      for (const q of c.bracos) {
        // do meio para a estação do braço; a esquerda de quem sai é a esquerda das estações só quando a peça sai
        const [cE, cD] = q.sai ? q.calcada : [q.calcada[1], q.calcada[0]];
        const e = q.estacao;
        saida.push({ ax: c.x, ay: c.y, az: c.z, bx: e.x, by: e.y, bz: e.z, raioE: raioVia(q.g, cE), raioD: raioVia(q.g, cD), bordaE: alturaBorda(cE), bordaD: alturaBorda(cD), praca });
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

/** Até onde, em metros, o chão em volta de um lote reservado não passa do nível dele: mais que a diagonal da malha do terreno. */
const EM_VOLTA = 3;

/** O chão fora das ruas: o morro, puxado para a altura da rua perto dela e sempre por baixo do que a rua ocupa. */
export class Chao {
  private readonly grade = new Map<number, Eixo[]>();
  private readonly lotes: { l: LoteReservado; sen: number; cos: number; alcance: number }[];

  /** `lotes` são os terrenos reservados: ali o chão fica assentado logo abaixo do piso do lote, que traz o piso dele. */
  constructor(private readonly morro: (x: number, z: number) => number, eixos: readonly Eixo[], lotes: readonly LoteReservado[] = []) {
    this.lotes = lotes.map((l) => ({ l, sen: Math.sin(l.rumo), cos: Math.cos(l.rumo), alcance: (Math.hypot(l.frente / 2, l.fundo) + 7) ** 2 }));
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

  /** Quanto o morro sobe por metro, sem contar o que as ruas mexeram. */
  ladeira(x: number, z: number): number {
    const d = 12;
    return Math.hypot(this.morro(x + d, z) - this.morro(x - d, z), this.morro(x, z + d) - this.morro(x, z - d)) / (2 * d);
  }

  /** Quanto falta deste ponto para o lote reservado mais perto, em metros: 0 dentro dele, infinito sem nenhum. */
  ateLote(x: number, z: number): number {
    return Math.min(...this.lotes.map(({ l, sen, cos }) => {
      const [dx, dz] = [x - l.x, z - l.z];
      const v = dx * sen + dz * cos;
      return Math.hypot(Math.max(Math.abs(dx * cos - dz * sen) - l.frente / 2, 0), Math.max(-v, v - l.fundo, 0));
    }));
  }

  /**
   * Altura do terreno e a distância até a borda da rua mais perto (negativa dentro dela, infinita longe de qualquer rua).
   * `fundo`: o ponto está bem por baixo de uma rua ou de um cruzamento que cobre tudo ali, e não precisa de chão.
   */
  medir(x: number, z: number): { y: number; borda: number; fundo: boolean } {
    let teto = Infinity;
    let fundo = false;
    let praca: Praca | undefined;
    let naBeira = 0;
    let pesos = 0;
    let soma = 0;
    let perto = Infinity;
    for (const e of this.grade.get(Math.floor(x / CELULA) * 65536 + Math.floor(z / CELULA)) ?? []) {
      const [dx, dz] = [e.bx - e.ax, e.bz - e.az];
      const ao = ((x - e.ax) * dx + (z - e.az) * dz) / (dx * dx + dz * dz || 1);
      const f = Math.min(1, Math.max(0, ao));
      const [px, pz] = [e.ax + dx * f, e.az + dz * f];
      const esquerda = (x - px) * dz - (z - pz) * dx >= 0;
      // `Math.hypot` custa várias vezes a raiz, e esta conta roda umas cem mil vezes por bloco
      const borda = Math.sqrt((x - px) ** 2 + (z - pz) ** 2) - (esquerda ? e.raioE : e.raioD);
      if (borda >= BERMA + TALUDE) continue;
      const y = e.ay + (e.by - e.ay) * f;
      // em volta de um cruzamento a altura é só aproximada (a esquina acompanha duas ruas): o terreno fica um palmo
      // mais baixo, escondido pela saia da calçada, para nunca morder a beira dela
      const topo = y + (esquerda ? e.bordaE : e.bordaD) - FOLGA - (e.praca ? 0.14 : 0);
      if (borda <= 0 && e.praca) {
        // no cruzamento o que manda é o contorno do que ele desenha: fora dele fica o chão, um palmo abaixo, para não abrir buraco nem furar o asfalto
        if (e.praca !== praca) [praca, naBeira] = [e.praca, naPraca(e.praca, x, z)];
        teto = Math.min(teto, naBeira < 0 ? y - 0.3 : y - 0.25);
        if (naBeira < -1.1) fundo = true;
      } else if (borda <= 0) {
        teto = Math.min(teto, y - 0.3);
        if (borda < -0.6 && !(e.cortaA && ao < 0) && !(e.cortaB && ao > 1)) fundo = true;
      // junto à rua o terreno fica na altura da beira dela, e dali pode subir até 60% para alcançar a rua vizinha que
      // passa mais alta: sem isto, entre duas ruas coladas em alturas diferentes mandava a mais baixa e a mais alta
      // ficava com a saia da calçada à mostra, como uma barreira
      } else if (borda < BERMA) teto = Math.min(teto, topo + borda * 0.6);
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
    let alvo = Infinity;
    let doLote = Infinity;
    const colados: [y: number, fora: number][] = [];
    for (const { l, sen, cos, alcance } of this.lotes) {
      if ((x - l.x) ** 2 + (z - l.z) ** 2 > alcance) continue;
      // no lote: u corre ao longo da frente e v entra nele
      const u = (x - l.x) * cos - (z - l.z) * sen;
      const v = (x - l.x) * sen + (z - l.z) * cos;
      const fora = Math.hypot(Math.max(Math.abs(u) - l.frente / 2, 0), Math.max(-v, v - l.fundo, 0));
      if (fora > 7) continue;
      colados.push([l.y - 0.15, fora]);
      if (fora < doLote) [alvo, doLote] = [l.y - 0.15, fora];
    }
    if (doLote <= 7) {
      // lotes colados numa ladeira: perto do mais baixo o chão fica no nível dele, por baixo do piso do mais alto. A malha
      // do terreno anda de 2 em 2 metros, e a rampa de um para o outro apareceria no quintal de quem está embaixo
      for (const [ali, fora] of colados) alvo = Math.min(alvo, ali + Math.max(0, fora - EM_VOLTA) * 0.6);
      // em volta, o terreno chega na altura do lote em poucos metros: o muro dele segura o resto
      y = alvo + (y - alvo) * suave((doLote - 0.6) / 6);
    }
    // campo do estádio e margem de lago acertam o terreno; a rua continua mandando na beira dela
    return { y: Math.min(acertoDosMarcos(x, z, y), teto), borda: perto, fundo };
  }

  altura = (x: number, z: number): number => this.medir(x, z).y;

  /** O mesmo `fundo` de `medir`, sem a altura: para na primeira rua que cobre o ponto. */
  coberto(x: number, z: number): boolean {
    for (const e of this.grade.get(Math.floor(x / CELULA) * 65536 + Math.floor(z / CELULA)) ?? []) {
      const [dx, dz] = [e.bx - e.ax, e.bz - e.az];
      const ao = ((x - e.ax) * dx + (z - e.az) * dz) / (dx * dx + dz * dz || 1);
      const f = Math.min(1, Math.max(0, ao));
      const [lx, lz] = [x - e.ax - dx * f, z - e.az - dz * f];
      const raio = lx * dz - lz * dx >= 0 ? e.raioE : e.raioD;
      const longe = lx * lx + lz * lz;
      if (longe > raio * raio) continue;
      if (e.praca) {
        if (naPraca(e.praca, x, z) < -1.1) return true;
      } else if (raio > 0.6 && longe < (raio - 0.6) ** 2 && !(e.cortaA && ao < 0) && !(e.cortaB && ao > 1)) return true;
    }
    return false;
  }
}

/** Se algum ponto conhecido encosta neste quadrado. */
const perto = (x0: number, z0: number, lado: number): boolean => MARCOS.some((k) => Math.hypot(x0 + lado / 2 - k.centro[0], z0 + lado / 2 - k.centro[1]) < k.raio + lado);

/** Lado da malha em que se mede a distância até a casa mais perto. */
const NO = 20;

/**
 * Quanto um ponto do bloco é cidade: 1 entre as casas, 0 de uns 75 m para fora. Fora dela o chão é o do morro.
 * A conta é feita em nós de 20 m, sempre nos mesmos lugares do mapa: emenda de bloco a bloco.
 */
export function urbanoEm(predios: readonly Predio[], x0: number, z0: number, lado: number): (x: number, z: number) => number {
  const n = Math.round(lado / NO);
  const casas = predios.map((p) => p.contorno[p.frente]!).filter(([x, z]) => x > x0 - 90 && x < x0 + lado + 90 && z > z0 - 90 && z < z0 + lado + 90);
  const nos = Float32Array.from({ length: (n + 1) ** 2 }, (_, k) => {
    const [x, z] = [x0 + (k % (n + 1)) * NO, z0 + Math.floor(k / (n + 1)) * NO];
    let d = Infinity;
    for (const c of casas) d = Math.min(d, Math.hypot(c[0] - x, c[1] - z));
    return 1 - suave((d - 35) / 40);
  });
  return (x, z) => {
    const [u, v] = [Math.min(n - 1e-6, Math.max(0, (x - x0) / NO)), Math.min(n - 1e-6, Math.max(0, (z - z0) / NO))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const no = (a: number, b: number) => nos[(j + b) * (n + 1) + i + a]!;
    return (no(0, 0) * (1 - u + i) + no(1, 0) * (u - i)) * (1 - v + j) + (no(0, 1) * (1 - u + i) + no(1, 1) * (u - i)) * (v - j);
  };
}

/** De que é o chão num ponto: viço da grama (-1 sombra de mata, 0 verde, 1 seca), terra vermelha à mostra e cimento, de 0 a 1. */
function soloDe(x: number, z: number, borda: number, urbano: number, subida: number, ladeira: () => number): [vico: number, terra: number, cimento: number] {
  // no centro, o que sobra entre a calçada e a fachada é pátio cimentado; no bairro é quintal
  const cimento = Math.hypot(x, z) < 800 ? 1 - suave((borda - 6) / 8) : 0;
  let [vico, terra] = [0.05 + 0.35 * onda(x / 40, z / 40), terraVermelha(x, z)];
  // na beira da rua se pisa, se encosta o carro e a água leva: a grama falha aos pedaços
  if (borda > -1 && borda < 2.6) terra = Math.max(terra, (1 - Math.max(0, borda) / 2.6) * suave((onda(x / 6 + 90, z / 6 + 90) - 0.42) / 0.3) * 0.8);
  if (urbano < 1) {
    const c = cobertura(x, z, ladeira());
    const [v, b] = c === 'mata' ? [-1, 0.1] : c === 'terra' ? [0.3, 1] : [c === 'pasto' ? 0.42 : c === 'verde' ? 0.08 : 0.95, terra * 0.35];
    [vico, terra] = [v + (vico - v) * urbano, b + (terra - b) * urbano];
  }
  // barranco: em pé demais a grama não segura, e aparece o vermelho
  terra = Math.max(terra, suave((subida - 0.5) / 0.4) * 0.9);
  return [vico, terra * (1 - cimento), cimento];
}

/** Terreno do bloco numa grade de `passo` metros. O que fica bem por baixo das ruas não vira triângulo. `predios` dizem onde acaba a cidade. */
export function tecerTerreno(t: Tecelao, chao: Chao, x0: number, z0: number, lado: number, passo: number, predios: readonly Predio[] = []): void {
  const urbano = urbanoEm(predios, x0, z0, lado);
  const n = Math.round(lado / passo);
  const ids = new Int32Array((n + 1) * (n + 1));
  const fundo = new Uint8Array((n + 1) * (n + 1));
  const linha = new Float32Array(n + 1);
  for (let j = 0; j <= n; j++) {
    let antes = NaN;
    for (let i = 0; i <= n; i++) {
      const [x, z] = [x0 + i * passo, z0 + j * passo];
      const { y, borda, fundo: embaixo } = chao.medir(x, z);
      // quanto o chão sobe por metro, medido até os vizinhos de trás; na divisa eles são do outro bloco
      const subida = Math.hypot(y - (i ? antes : chao.altura(x - passo, z)), y - (j ? linha[i]! : chao.altura(x, z - passo))) / passo;
      linha[i] = antes = y;
      ids[j * (n + 1) + i] = t.ponto('grama', [x, y, z], undefined, soloDe(x, z, borda, urbano(x, z), borda > 0.4 ? subida : 0, () => chao.ladeira(x, z)));
      fundo[j * (n + 1) + i] = embaixo ? 1 : 0;
    }
  }
  // embaixo do piso de um ponto conhecido o terreno fica só na física
  const noPiso = new Uint8Array(ids.length);
  if (perto(x0, z0, lado)) for (let k = 0; k < noPiso.length; k++) noPiso[k] = emPisoDeMarco(x0 + (k % (n + 1)) * passo, z0 + Math.floor(k / (n + 1)) * passo) ? 1 : 0;
  const lugar = (k: number): [number, number] => [x0 + (k % (n + 1)) * passo, z0 + Math.floor(k / (n + 1)) * passo];
  const tri = (a: number, b: number, c: number) => {
    // só some o triângulo inteiro por baixo: os três cantos e o meio dele
    if (fundo[a]! && fundo[b]! && fundo[c]!) {
      const [p, q, r] = [lugar(a), lugar(b), lugar(c)];
      const embaixo = (u: number, v: number) => chao.coberto(p[0] + (q[0] - p[0]) * u + (r[0] - p[0]) * v, p[1] + (q[1] - p[1]) * u + (r[1] - p[1]) * v);
      // o contorno de um cruzamento tem reentrâncias finas (o bico entre duas ruas): ali confere mais pontos
      if (embaixo(1 / 3, 1 / 3) && embaixo(0.5, 0) && embaixo(0, 0.5) && embaixo(0.5, 0.5) && embaixo(0.17, 0.17) && embaixo(0.66, 0.17) && embaixo(0.17, 0.66)) return;
    }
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
