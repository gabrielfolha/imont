import { BoxGeometry, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Fatia, Peca } from '../cenario/malha';
import { emVolta } from '../fisica/matematica';
import { type NomeObjeto, type Objeto, SEM_GIRO } from '../mapa/objetos';
import { FIRME } from '../quebra/reacoes';
import type { Servico } from '../vida/servicos';
import type { RedeViaria, Via } from './rede';

/** Abrigo: comprimento ao longo da rua, fundo, altura; e quanto fica atrás da frente do ônibus e longe da guia. */
const ABRIGO = { comprimento: 3.6, fundo: 1.15, alto: 2.45, atras: 4.1, guia: 1.72 };
/** Em calçada mais estreita que isto só cabe a placa. */
const CABE_ABRIGO = 2.55;
const FERRO = '#3a4144';
const FAIXA = '#1f7f73';

function pintada(g: BufferGeometry, cor: string): BufferGeometry {
  const c = new Color(cor);
  const n = g.attributes.position!.count;
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  return g;
}

/** A placa do poste e o cartaz do abrigo, num desenho só: placa na metade de cima. */
function cartazes(): CanvasTexture {
  const c = document.createElement('canvas');
  [c.width, c.height] = [256, 512];
  const g = c.getContext('2d')!;
  g.fillStyle = FAIXA;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(68, 34, 120, 104, 16);
  g.fill();
  g.fillStyle = FAIXA;
  g.beginPath();
  g.roundRect(80, 50, 96, 44, 6);
  g.fill();
  g.fillStyle = '#fff';
  for (const x of [82, 150]) g.fillRect(x, 138, 24, 14);
  g.fillStyle = FAIXA;
  for (const x of [92, 164]) {
    g.beginPath();
    g.arc(x, 114, 8, 0, 7);
    g.fill();
  }
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = '800 46px "Arial Narrow", Arial, sans-serif';
  g.fillText('ÔNIBUS', 128, 204);
  g.font = '600 25px "Arial Narrow", Arial, sans-serif';
  g.fillText('404-X  LOGO ALI', 128, 238);
  // o cartaz
  const ceu = g.createLinearGradient(0, 256, 0, 512);
  ceu.addColorStop(0, '#f6b24a');
  ceu.addColorStop(1, '#e4573d');
  g.fillStyle = ceu;
  g.fillRect(0, 256, 256, 256);
  g.fillStyle = '#7a3b1d';
  g.beginPath();
  g.ellipse(128, 446, 78, 22, 0, 0, 7);
  g.fill();
  g.fillStyle = '#f3c766';
  g.beginPath();
  g.moveTo(66, 440);
  g.lineTo(82, 384);
  g.quadraticCurveTo(128, 366, 174, 384);
  g.lineTo(190, 440);
  g.quadraticCurveTo(128, 462, 66, 440);
  g.fill();
  g.fillStyle = '#5a2412';
  g.beginPath();
  g.ellipse(128, 382, 46, 12, 0, 0, 7);
  g.fill();
  g.fillStyle = '#fff';
  g.font = '800 38px Georgia, serif';
  g.fillText('Quarta é dia', 128, 304);
  g.fillText('de pudim', 128, 344);
  g.font = '600 18px Arial, sans-serif';
  g.fillText('(e quinta também)', 128, 494);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Um retângulo com a metade de cima (0) ou de baixo (1) dos cartazes. */
function cartaz(l: number, a: number, qual: 0 | 1): BufferGeometry {
  const g = new PlaneGeometry(l, a);
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 2 + (qual ? 0 : 0.5));
  return g;
}

/** Lugar perto do ponto: metros atrás de onde para a frente do ônibus, e metros da guia para dentro da calçada. */
type Lugar = (atras: number, dentro: number) => { x: number; y: number; z: number; rumo: number; m: Matrix4 };

/** Uma caixa que segura quem bate nela: tamanho para a rua, para cima e ao longo dela, com o pé a `chao` metros do chão. */
const caixa = (nome: NomeObjeto, { x, y, z, rumo }: ReturnType<Lugar>, [l, a, c]: readonly [number, number, number], chao = 0): Objeto => ({
  nome, forma: { tipo: 'caixa', meia: [l / 2, a / 2, c / 2] }, pos: [x, y + chao + a / 2, z], rot: emVolta([0, 1, 0], rumo),
});

/** As peças de um ponto, juntas por material. */
class Pecas {
  readonly ferros: BufferGeometry[] = [];
  readonly vidros: BufferGeometry[] = [];
  readonly papeis: BufferGeometry[] = [];

  constructor(readonly m: Matrix4) {}

  ferro(g: BufferGeometry, cor = FERRO): void {
    this.ferros.push(pintada(g, cor).applyMatrix4(this.m));
  }

  viga(x: number, y: number, z: number, lx: number, ly: number, lz: number, cor = FERRO): void {
    this.ferro(new BoxGeometry(lx, ly, lz).translate(x, y, z), cor);
  }

  /** O mesmo cartaz dos dois lados de uma chapa. */
  cartazes(l: number, a: number, qual: 0 | 1, [x, y, z]: readonly [number, number, number], folga: number): void {
    for (const v of [1, -1]) this.papeis.push(cartaz(l, a, qual).rotateY(v > 0 ? 0 : Math.PI).translate(x, y, z + v * folga).applyMatrix4(this.m));
  }
}

function placa(no: Lugar): { p: Pecas; objeto: Objeto } {
  const l = no(-0.35, 0.42);
  const p = new Pecas(l.m);
  p.ferro(new CylinderGeometry(0.035, 0.04, 2.75, 10).translate(0, 1.375, 0));
  p.viga(-0.02, 2.42, 0, 0.56, 0.58, 0.03);
  p.cartazes(0.52, 0.54, 0, [-0.02, 2.42, 0], 0.018);
  return { p, objeto: { nome: 'placa', forma: { tipo: 'cilindro', raio: 0.05, altura: 2.75 }, pos: [l.x, l.y + 1.375, l.z], rot: SEM_GIRO } };
}

/** Y para cima, X para a rua e Z contra o sentido dela. */
function abrigo(no: Lugar, firmes: Objeto[]): Pecas {
  const { comprimento: L, fundo: F, alto: A } = ABRIGO;
  const l = no(ABRIGO.atras, ABRIGO.guia);
  const p = new Pecas(l.m);
  // no espaço da via a rua fica do lado positivo de X
  const atras = -F / 2;
  for (const z of [-L / 2 + 0.12, L / 2 - 0.12]) {
    p.viga(atras + 0.05, A / 2, z, 0.09, A, 0.09);
    p.viga(atras + F / 2, A - 0.05, z, F * 0.96, 0.07, 0.07);
  }
  // os dois pés e o vidro entre eles
  firmes.push(caixa('ponto', no(ABRIGO.atras, ABRIGO.guia + F / 2 - 0.05), [0.12, A, L - 0.12]));
  p.viga(0.02, A + 0.02, 0, F + 0.16, 0.07, L + 0.2, '#e3e1da');
  p.viga(F / 2 + 0.09, A + 0.02, 0, 0.03, 0.13, L + 0.22, FAIXA);
  for (const y of [0.28, 2.18]) p.viga(atras + 0.05, y, 0, 0.04, 0.05, L - 0.3);
  p.vidros.push(new BoxGeometry(0.012, 1.86, L - 0.36).translate(atras + 0.05, 1.23, 0).applyMatrix4(p.m));
  // banco de ripas
  for (const x of [-0.12, 0, 0.12]) p.viga(atras + 0.34 + x, 0.46, -0.35, 0.09, 0.035, 2.2, '#8a5a34');
  for (const z of [-1.3, 0.6]) p.viga(atras + 0.34, 0.22, z, 0.28, 0.44, 0.05);
  firmes.push({ ...caixa('banco', no(ABRIGO.atras + 0.35, ABRIGO.guia + F / 2 - 0.34), [0.4, 0.48, 2.2]), reacao: FIRME });
  // a caixa do cartaz fecha a ponta de trás
  p.viga(0.0, 1.25, -L / 2 + 0.06, 0.98, 1.72, 0.1);
  p.cartazes(0.84, 1.5, 1, [0, 1.25, -L / 2 + 0.06], 0.056);
  firmes.push({ ...caixa('propaganda', no(ABRIGO.atras + L / 2 - 0.06, ABRIGO.guia), [0.98, 1.72, 0.1], 0.39), reacao: FIRME });
  return p;
}

/** O que um carro derruba, com o corpo e o trecho das malhas dele. */
export interface Derrubavel {
  objeto: Objeto;
  peca: Peca;
}

/** Quem cuida do que se derruba: fica sabendo do que entra na rua e do que sai, pelo nome do lugar. */
export interface Canteiro {
  plantar(nome: string, prontas: readonly Derrubavel[]): void;
  saiu(nome: string): void;
}

interface Ponto {
  malhas: Mesh[];
  firmes: Objeto[];
  placa: Derrubavel;
}

/** As placas dos pontos de ônibus em volta de quem joga, e um abrigo onde a calçada deixa. */
export class PontosNaRua {
  readonly grupo = new Group();
  private readonly todos = new Map<string, Ponto>();
  private readonly materiais = {
    ferros: new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }),
    papeis: new MeshStandardMaterial({ map: cartazes(), roughness: 0.6 }),
    vidros: new MeshStandardMaterial({ color: '#9fb7b4', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28 }),
  };

  private canteiro: Canteiro | null = null;

  constructor(private readonly altura: (x: number, z: number) => number) {}

  /** A placa cai: quem lhe dá corpo é `canteiro`, avisado das que já estão de pé e das que entrarem e saírem. */
  usarCanteiro(canteiro: Canteiro): void {
    this.canteiro = canteiro;
    for (const [nome, { placa }] of this.todos) canteiro.plantar(`ponto ${nome}`, [placa]);
  }

  /** Ergue os que faltam e tira os que não são desta rede, um de cada vez. */
  *trocar(rede: RedeViaria): Servico {
    const ficam = new Set<string>();
    for (const [id, s] of rede.pontos ?? []) {
      const via = rede.vias.get(id)!;
      const { x, z } = via.linha.em(s);
      const nome = `${x.toFixed(0)},${z.toFixed(0)}`;
      ficam.add(nome);
      if (this.todos.has(nome)) continue;
      const ponto = this.erguer(via, s);
      this.todos.set(nome, ponto);
      this.grupo.add(...ponto.malhas);
      this.canteiro?.plantar(`ponto ${nome}`, [ponto.placa]);
      yield;
    }
    for (const [nome, { malhas }] of this.todos) {
      if (ficam.has(nome)) continue;
      this.todos.delete(nome);
      this.canteiro?.saiu(`ponto ${nome}`);
      this.grupo.remove(...malhas);
      for (const m of malhas) m.geometry.dispose();
    }
  }

  /** O que segura um carro: o abrigo. */
  get firmes(): Objeto[] {
    return [...this.todos.values()].flatMap((p) => p.firmes);
  }

  /** O que ele derruba, e de que quem anda também desvia. */
  get placas(): Objeto[] {
    return [...this.todos.values()].map((p) => p.placa.objeto);
  }

  private erguer(via: Via, s: number): Ponto {
    const firmes: Objeto[] = [];
    const no: Lugar = (atras, dentro) => {
      const p = via.linha.em(s - atras, -via.guia - dentro);
      const y = this.altura(p.x, p.z);
      return { ...p, y, m: new Matrix4().makeRotationY(p.rumo).setPosition(p.x, y, p.z) };
    };
    const { p: daPlaca, objeto } = placa(no);
    const partes = [daPlaca, ...(via.calcada >= CABE_ABRIGO ? [abrigo(no, firmes)] : [])];
    const fatias: Fatia[] = [];
    // cada ponto é um conjunto: o que está fora do quadro nem se desenha
    const malhas = (['ferros', 'papeis', 'vidros'] as const).flatMap((k) => {
      const l = partes.flatMap((p) => p[k]);
      if (!l.length) return [];
      const malha = new Mesh(mergeGeometries(l), this.materiais[k]);
      malha.castShadow = k === 'ferros';
      malha.receiveShadow = true;
      // a placa vem primeiro em cada malha
      const total = daPlaca[k].reduce((soma, g) => soma + g.index!.count, 0);
      if (total > 0) fatias.push({ malha, inicio: 0, total });
      return [malha];
    });
    return { malhas, firmes, placa: { objeto, peca: { nome: 'placa', x: objeto.pos[0], z: objeto.pos[2], dx: 1, dz: 0, fatias } } };
  }
}
