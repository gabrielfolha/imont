import { type BufferAttribute, CylinderGeometry, Euler, type Material, Matrix4, PlaneGeometry, Vector3 } from 'three';
import { medidasDaArvore, raioDoTronco } from '../mapa/arvores';
import type { PedacoRua } from '../mapa/pedacoRua';
import type { Materiais } from './materiais';
import type { Montador } from './montador';
import { sorteio } from './ruido';

const FOLHA = { solido: false } as const;

/** Tufo de folhas: um quadrado recortado com a luz de uma bola, para a copa parecer cheia. */
function tufo(b: Montador, mat: Material, p: Vector3, centro: Vector3, lado: number, r: () => number): void {
  const g = new PlaneGeometry(lado, lado);
  g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(r() * 6.28, r() * 6.28, r() * 6.28)));
  const fora = p.clone().sub(centro).normalize();
  const n = g.attributes.normal as BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, fora.x, fora.y * 0.8 + 0.35, fora.z);
  b.por(mat, g, p.x, p.y, p.z, FOLHA);
}

export function copa(b: Montador, mats: Material[], centro: Vector3, raio: number, n: number, r: () => number): void {
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * r();
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(1 - y * y);
    const d = raio * (0.62 + r() * 0.4);
    const p = new Vector3(Math.cos(a) * s * d, y * d * 0.72, Math.sin(a) * s * d).add(centro);
    tufo(b, mats[Math.floor(r() * mats.length)]!, p, centro, raio * (0.62 + r() * 0.3), r);
  }
}

export function criarArvores(b: Montador, m: Materiais, rua: PedacoRua): void {
  const r = sorteio(99);
  for (const a of rua.config.arvores) b.peca('arvore', a.x, a.z, () => {
    const y = rua.altura(a.x, a.z);
    const e = a.porte;
    const ipe = a.flor === 'amarela';
    const tronco = ipe ? m.troncoIpe : m.tronco;
    const mats = ipe ? [m.folhaIpe] : [m.folhaVerde, m.folhaVerde, m.folhaClara];
    const { raio, tronco: alto, copa: meio, raioCopa } = medidasDaArvore(raioDoTronco(e, a.nova));
    const centro = new Vector3(a.x, y + meio, a.z);
    b.por(tronco, new CylinderGeometry(raio * 0.71, raio * 1.07, alto, a.nova ? 8 : 9), a.x, y + alto / 2, a.z);
    const galhos = a.nova ? 4 : 5;
    for (let k = 0; k < galhos; k++) {
      const ang = (k / galhos) * Math.PI * 2 + r();
      const l = raioCopa * 0.97;
      const g = new CylinderGeometry(raio * 0.21, raio * 0.54, l, 6);
      g.translate(0, l / 2, 0);
      b.por(tronco, g, a.x, y + alto * 0.93, a.z, FOLHA, new Euler(Math.cos(ang) * 0.75, 0, Math.sin(ang) * 0.75));
    }
    if (a.nova) {
      copa(b, mats, centro, raioCopa, 46, r);
      copa(b, mats, centro.clone().add(new Vector3(0, raioCopa * 0.5, 0)), raioCopa * 0.7, 20, r);
      return;
    }
    copa(b, mats, centro, raioCopa, 95, r);
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2 + 0.6;
      copa(b, mats, centro.clone().add(new Vector3(Math.cos(ang) * 1.15 * e, (r() - 0.35) * 0.9, Math.sin(ang) * 1.15 * e)), 1.05 * e, 38, r);
    }
  });
}

/** Primavera ou trepadeira caindo por cima do muro. */
export function cachoPrimavera(b: Montador, m: Materiais, x: number, y: number, z: number, r: () => number, mat: Material): void {
  const centro = new Vector3(x, y, z);
  for (let i = 0; i < 16; i++) {
    const p = centro.clone().add(new Vector3((r() - 0.5) * 0.5, (r() - 0.55) * 0.75, (r() - 0.5) * 1.6));
    tufo(b, i % 4 === 0 ? m.folhaVerde : mat, p, centro.clone().add(new Vector3(0, -0.4, 0)), 0.5 + r() * 0.25, r);
  }
}
