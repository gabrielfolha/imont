import { BoxGeometry, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Forma2 } from '../pessoas/mente/plano';
import type { RedeViaria } from './rede';

/** Abrigo: comprimento ao longo da rua, fundo, altura; e quanto fica atrás da frente do ônibus e longe da guia. */
const ABRIGO = { comprimento: 3.6, fundo: 1.15, alto: 2.45, atras: 4.1, guia: 1.72 };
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

/** Os abrigos e placas de todos os pontos de ônibus. Y para cima, X para a rua e Z contra o sentido dela, em cada abrigo. */
export function pontosNaRua(rede: RedeViaria, altura: (x: number, z: number) => number): { grupo: Group; estorvos: Forma2[] } {
  const grupo = new Group();
  const estorvos: Forma2[] = [];
  const [ferros, vidros, papeis]: BufferGeometry[][] = [[], [], []];
  for (const [id, s] of rede.pontos ?? []) {
    const via = rede.vias.get(id)!;
    const no = (atras: number, dentro: number) => {
      const p = via.linha.em(s - atras, -via.largura / 2 - dentro);
      return { ...p, m: new Matrix4().makeRotationY(p.rumo).setPosition(p.x, altura(p.x, p.z), p.z) };
    };
    const { comprimento: L, fundo: F, alto: A } = ABRIGO;
    const abrigo = no(ABRIGO.atras, ABRIGO.guia);
    const por = (lista: BufferGeometry[], g: BufferGeometry, cor: string | null, m = abrigo.m) => lista.push((cor ? pintada(g, cor) : g).applyMatrix4(m));
    const viga = (x: number, y: number, z: number, lx: number, ly: number, lz: number, cor = FERRO) => por(ferros!, new BoxGeometry(lx, ly, lz).translate(x, y, z), cor);
    // no espaço da via a rua fica do lado positivo de X
    const atras = -F / 2;
    for (const z of [-L / 2 + 0.12, L / 2 - 0.12]) {
      viga(atras + 0.05, A / 2, z, 0.09, A, 0.09);
      viga(atras + F / 2, A - 0.05, z, F * 0.96, 0.07, 0.07);
      const p = no(ABRIGO.atras - z, ABRIGO.guia + F / 2 - 0.05);
      estorvos.push({ tipo: 'circulo', x: p.x, z: p.z, r: 0.08 });
    }
    viga(0.02, A + 0.02, 0, F + 0.16, 0.07, L + 0.2, '#e3e1da');
    viga(F / 2 + 0.09, A + 0.02, 0, 0.03, 0.13, L + 0.22, FAIXA);
    for (const y of [0.28, 2.18]) viga(atras + 0.05, y, 0, 0.04, 0.05, L - 0.3);
    por(vidros!, new BoxGeometry(0.012, 1.86, L - 0.36).translate(atras + 0.05, 1.23, 0), null);
    // banco de ripas
    for (const x of [-0.12, 0, 0.12]) viga(atras + 0.34 + x, 0.46, -0.35, 0.09, 0.035, 2.2, '#8a5a34');
    for (const z of [-1.3, 0.6]) viga(atras + 0.34, 0.22, z, 0.28, 0.44, 0.05);
    estorvos.push({ tipo: 'caixa', x: no(ABRIGO.atras + 0.35, 0).x, z: no(ABRIGO.atras + 0.35, 0).z, rumo: abrigo.rumo, hx: 0.2, hz: 1.1 });
    const b = no(ABRIGO.atras + 0.35, ABRIGO.guia + F / 2 - 0.34);
    Object.assign(estorvos.at(-1)!, { x: b.x, z: b.z });
    // a caixa do cartaz fecha a ponta de trás
    viga(0.0, 1.25, -L / 2 + 0.06, 0.98, 1.72, 0.1);
    for (const v of [1, -1]) por(papeis!, cartaz(0.84, 1.5, 1).rotateY(v > 0 ? 0 : Math.PI).translate(0, 1.25, -L / 2 + 0.06 + v * 0.056), null);
    // a placa do ponto, na frente
    const placa = no(-0.35, 0.42);
    por(ferros!, new CylinderGeometry(0.035, 0.04, 2.75, 10).translate(0, 1.375, 0), FERRO, placa.m);
    por(ferros!, new BoxGeometry(0.56, 0.58, 0.03).translate(-0.02, 2.42, 0), FERRO, placa.m);
    for (const v of [1, -1]) por(papeis!, cartaz(0.52, 0.54, 0).rotateY(v > 0 ? 0 : Math.PI).translate(-0.02, 2.42, v * 0.018), null, placa.m);
    estorvos.push({ tipo: 'circulo', x: placa.x, z: placa.z, r: 0.06 });
  }
  const por = (l: BufferGeometry[], m: MeshStandardMaterial, sombra: boolean) => {
    if (!l.length) return;
    const malha = new Mesh(mergeGeometries(l), m);
    malha.castShadow = sombra;
    malha.receiveShadow = true;
    grupo.add(malha);
  };
  por(ferros!, new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), true);
  por(papeis!, new MeshStandardMaterial({ map: cartazes(), roughness: 0.6 }), false);
  por(vidros!, new MeshStandardMaterial({ color: '#9fb7b4', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28 }), false);
  return { grupo, estorvos };
}
