import { CylinderGeometry, Euler, TubeGeometry, CatmullRomCurve3, Vector3, MeshStandardMaterial, PlaneGeometry } from 'three';
import type { TextoPlaca } from '../mapa/configRua';
import { LIXEIRA, type PedacoRua } from '../mapa/pedacoRua';
import type { Materiais } from './materiais';
import type { Montador } from './montador';
import { desenhar } from './pintura';

const ENFEITE = { solido: false } as const;

/** Postes de concreto com cruzeta, transformador e a fiação cheia de sempre. */
export function criarPostes(b: Montador, m: Materiais, rua: PedacoRua): void {
  const pontas: Vector3[][] = [];
  rua.config.postes.forEach((p, i) => {
    const y = rua.altura(p.x, p.z);
    b.por(m.poste, new CylinderGeometry(0.1, 0.15, 7.6, 12), p.x, y + 3.8, p.z);
    b.caixa(m.poste, p.x - 0.9, p.x + 0.9, y + 6.9, y + 7.02, p.z - 0.05, p.z + 0.05, 1, ENFEITE);
    for (const dx of [-0.8, -0.3, 0.3, 0.8]) b.por(m.branco, new CylinderGeometry(0.035, 0.05, 0.16, 8), p.x + dx, y + 7.1, p.z, ENFEITE);
    if (i % 3 === 1) b.por(m.metalClaro, new CylinderGeometry(0.28, 0.28, 0.85, 16), p.x + 0.42, y + 5.7, p.z, ENFEITE);
    // braço de luz virado para a rua
    b.por(m.metalClaro, new CylinderGeometry(0.03, 0.03, 1.7, 6), p.x - 0.8, y + 6.35, p.z, ENFEITE, new Euler(0, 0, 1.35));
    b.caixa(m.metalClaro, p.x - 2.0, p.x - 1.5, y + 6.48, y + 6.58, p.z - 0.1, p.z + 0.1, 1, ENFEITE);
    const linha: Vector3[] = [-0.8, -0.3, 0.3, 0.8].map((dx) => new Vector3(p.x + dx, y + 7.18, p.z));
    // cabos de telefone, mais baixos e embolados
    for (const [dx, h] of [[-0.16, 5.0], [-0.17, 4.82], [-0.14, 4.7]] as const) linha.push(new Vector3(p.x + dx, y + h, p.z));
    pontas.push(linha);
  });
  for (let i = 0; i + 1 < pontas.length; i++) {
    pontas[i]!.forEach((a, k) => {
      const c = pontas[i + 1]![k]!;
      const barriga = k < 4 ? 0.55 : 0.75 + (k % 3) * 0.16;
      const pts = Array.from({ length: 9 }, (_, j) => {
        const t = j / 8;
        return new Vector3().lerpVectors(a, c, t).add(new Vector3(0, -barriga * 4 * t * (1 - t), 0));
      });
      b.por(m.fio, new TubeGeometry(new CatmullRomCurve3(pts), 12, k < 4 ? 0.011 : 0.017, 4), 0, 0, 0, ENFEITE);
    });
  }
}

/** Largura e altura de cada placa, em metros. */
const TAMANHO: Record<TextoPlaca, readonly [number, number]> = { vaga: [0.5, 0.625], rua: [0.95, 0.3], maoUnica: [0.95, 0.38] };
const VERDE = '#1f4f46';
const CLARO = '#f1eee4';

function pintarPlaca(c: CanvasRenderingContext2D, texto: TextoPlaca, nome: string): void {
  const { width: l, height: a } = c.canvas;
  const escrever = (t: string, y: number, fonte: string, cor: string) => {
    c.fillStyle = cor;
    c.font = `${fonte} system-ui, sans-serif`;
    c.fillText(t, l / 2, y, l - 24);
  };
  c.fillStyle = texto === 'rua' ? VERDE : texto === 'maoUnica' ? '#1d1f20' : CLARO;
  c.fillRect(0, 0, l, a);
  c.textAlign = 'center';
  if (texto === 'vaga') {
    c.fillStyle = VERDE;
    c.fillRect(14, 14, l - 28, 190);
    escrever('VAGA', 100, '700 74px', CLARO);
    escrever('ao longo', 150, '600 40px', CLARO);
    escrever('da guia', 188, '600 40px', CLARO);
    escrever('até 2 horas', 270, '600 40px', VERDE);
  } else if (texto === 'rua') {
    escrever(nome.replace('Rua', 'R.'), 80, '700 58px', CLARO);
    escrever('Vila Monte', 130, '500 34px', CLARO);
  } else {
    // seta para a direita de quem olha a placa
    c.fillStyle = CLARO;
    c.beginPath();
    for (const [x, y] of [[40, 62], [360, 62], [360, 28], [474, 86], [360, 144], [360, 110], [40, 110]] as const) c.lineTo(x, y);
    c.closePath();
    c.fill();
    escrever('MÃO ÚNICA', 190, '700 44px', CLARO);
  }
}

const placas = new Map<string, MeshStandardMaterial>();
/** Cada placa é pintada uma vez só, mesmo trocando de mapa. */
function placaDe(texto: TextoPlaca, nome: string): MeshStandardMaterial {
  const chave = texto === 'rua' ? nome : texto;
  let mat = placas.get(chave);
  if (!mat) {
    const [l, a] = ({ vaga: [256, 320], rua: [512, 160], maoUnica: [512, 206] } as const)[texto];
    placas.set(chave, (mat = new MeshStandardMaterial({ map: desenhar(l, a, (c) => pintarPlaca(c, texto, nome)), roughness: 0.55 })));
  }
  return mat;
}

export function criarPlacas(b: Montador, m: Materiais, rua: PedacoRua): void {
  for (const p of rua.config.placas) {
    const y = rua.altura(p.x, p.z);
    b.por(m.metalClaro, new CylinderGeometry(0.028, 0.028, 2.75, 10), p.x, y + 1.375, p.z);
    const [l, a] = TAMANHO[p.texto];
    const g = new PlaneGeometry(l, a);
    // virada para quem sobe a rua
    b.por(placaDe(p.texto, rua.config.nome), g, p.x, y + 2.42, p.z - 0.032, ENFEITE, new Euler(0, Math.PI, 0));
    b.caixa(m.metalClaro, p.x - l / 2, p.x + l / 2, y + 2.42 - a / 2, y + 2.42 + a / 2, p.z - 0.031, p.z - 0.026, 1, ENFEITE);
  }
}

export function criarLixeiras(b: Montador, m: Materiais, rua: PedacoRua): void {
  const { largura, fundo } = LIXEIRA;
  for (const l of rua.config.lixeiras) {
    const y = rua.altura(l.x, l.z);
    const [x0, x1, z0, z1] = [l.x - fundo / 2, l.x + fundo / 2, l.z - largura / 2, l.z + largura / 2];
    for (const z of [z0 + 0.12, z1 - 0.12]) b.caixa(m.metalEscuro, l.x - 0.025, l.x + 0.025, y, y + 0.55, z - 0.025, z + 0.025, 1);
    for (let k = 0; k < 6; k++) {
      const h = y + 0.5 + k * 0.105;
      b.caixa(m.metalEscuro, x0, x0 + 0.02, h, h + 0.03, z0, z1, 1);
      b.caixa(m.metalEscuro, x1 - 0.02, x1, h, h + 0.03, z0, z1, 1);
      b.caixa(m.metalEscuro, x0, x1, h, h + 0.03, z0, z0 + 0.02, 1);
      b.caixa(m.metalEscuro, x0, x1, h, h + 0.03, z1 - 0.02, z1, 1);
    }
    b.caixa(m.metalEscuro, x0, x1, y + 0.5, y + 0.52, z0, z1, 1);
    // saco de lixo dentro
    b.caixa(m.liso('#1c1d1f', 0.35), x0 + 0.05, x1 - 0.05, y + 0.52, y + 0.95, z0 + 0.06, z1 - 0.06, 1);
  }
}
