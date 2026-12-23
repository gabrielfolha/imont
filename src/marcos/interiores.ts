import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { sorteio } from '../cenario/ruido';

/*
 * O que se vê pela vitrine. Cada interior tem duas chapas de 6 m por 3 m: a parede do fundo e, mais perto do vidro,
 * a exposição recortada. O vidro (materiais.ts) põe as duas nas distâncias certas.
 */
export const INTERIORES = [
  'mercado', 'padaria', 'farmacia', 'restaurante', 'lanchonete', 'banco', 'oficina', 'borracharia',
  'roupa', 'moveis', 'concessionaria', 'conveniencia', 'recepcao', 'escritorio', 'papelaria', 'salao',
  'celulares', 'otica', 'loterica', 'bar', 'petshop', 'agropecuaria', 'materiais', 'academia',
] as const;
export type Interior = (typeof INTERIORES)[number];
export const COLUNAS = 4;
export const LINHAS = 12;

const L = 512;
const A = 256;
const M = L / 6;

type Sorte = () => number;

/** Pincel em metros: x da esquerda para a direita, y do chão para cima. */
class Pincel {
  constructor(readonly g: CanvasRenderingContext2D, readonly r: Sorte) {}
  um<T>(l: readonly T[]): T {
    return l[Math.floor(this.r() * l.length)]!;
  }
  entre(a: number, b: number): number {
    return a + (b - a) * this.r();
  }
  ret(x: number, y: number, l: number, a: number, cor: string): void {
    this.g.fillStyle = cor;
    this.g.fillRect(x * M, A - (y + a) * M, l * M, a * M);
  }
  /** Claro em cima e escuro embaixo, para dar corpo. */
  corpo(x: number, y: number, l: number, a: number, cor: string): void {
    this.ret(x, y, l, a, cor);
    const d = this.g.createLinearGradient(0, A - (y + a) * M, 0, A - y * M);
    d.addColorStop(0, 'rgba(255,255,255,.22)');
    d.addColorStop(0.25, 'rgba(255,255,255,0)');
    d.addColorStop(1, 'rgba(0,0,0,.35)');
    this.g.fillStyle = d;
    this.g.fillRect(x * M, A - (y + a) * M, l * M, a * M);
  }
  bola(x: number, y: number, rx: number, ry: number, cor: string): void {
    this.g.fillStyle = cor;
    this.g.beginPath();
    this.g.ellipse(x * M, A - y * M, rx * M, ry * M, 0, 0, Math.PI * 2);
    this.g.fill();
  }
  forma(p: readonly (readonly [number, number])[], cor: string): void {
    this.g.fillStyle = cor;
    this.g.beginPath();
    p.forEach(([x, y], i) => (i ? this.g.lineTo(x * M, A - y * M) : this.g.moveTo(x * M, A - y * M)));
    this.g.fill();
  }
  risco(p: readonly (readonly [number, number])[], e: number, cor: string): void {
    Object.assign(this.g, { strokeStyle: cor, lineWidth: e * M, lineCap: 'round', lineJoin: 'round' });
    this.g.beginPath();
    p.forEach(([x, y], i) => (i ? this.g.lineTo(x * M, A - y * M) : this.g.moveTo(x * M, A - y * M)));
    this.g.stroke();
  }
  /** Estante cheia: cada fileira com caixinhas de alturas e cores variadas. */
  estante(x: number, y: number, l: number, a: number, fileiras: number, cores: readonly string[], o: { fundo?: string; tabua?: string; miudo?: number; cheia?: number } = {}): void {
    const { fundo = '#4a4540', tabua = '#d9d6cf', miudo = 0.11, cheia = 0.93 } = o;
    this.ret(x, y, l, a, fundo);
    const h = a / fileiras;
    for (let i = 0; i < fileiras; i++) {
      const y0 = y + i * h + 0.03;
      for (let q = x + 0.02; q < x + l - 0.05; ) {
        const cor = this.um(cores);
        const [lb, ab, n] = [this.entre(0.6, 1.4) * miudo, this.entre(0.5, 0.82) * (h - 0.05), 1 + Math.floor(this.r() * 4)];
        if (q + lb >= x + l - 0.02) break;
        for (let k = 0; k < n && q + lb < x + l - 0.02; k++, q += lb + 0.008) {
          if (this.r() > cheia) continue;
          this.corpo(q, y0, lb, ab, cor);
          this.ret(q + lb * 0.18, y0 + ab * 0.35, lb * 0.64, ab * 0.24, 'rgba(255,255,255,.55)');
        }
      }
      this.ret(x, y0 - 0.03, l, 0.03, tabua);
    }
  }
  parede(cor: string, barra?: string): void {
    this.ret(0, 0, 6, 3, cor);
    if (barra) this.ret(0, 0, 6, 1, barra);
    const d = this.g.createLinearGradient(0, 0, 0, A);
    d.addColorStop(0, 'rgba(255,250,235,.25)');
    d.addColorStop(0.5, 'rgba(0,0,0,0)');
    d.addColorStop(1, 'rgba(0,0,0,.28)');
    this.g.fillStyle = d;
    this.g.fillRect(0, 0, L, A);
  }
  mesa(x: number, tampo: string, toalha = false): void {
    if (toalha) this.forma([[x - 0.5, 0.76], [x + 0.5, 0.76], [x + 0.53, 0.38], [x - 0.53, 0.38]], tampo);
    else this.corpo(x - 0.45, 0.72, 0.9, 0.05, tampo);
    for (const d of [-0.36, 0.32]) this.ret(x + d, 0, 0.05, toalha ? 0.38 : 0.72, '#3b332c');
    for (const s of [-1, 1]) {
      this.ret(x + s * 0.68 - 0.18, 0.44, 0.36, 0.05, '#6d4a30');
      this.ret(x + s * 0.84 - 0.03, 0.44, 0.06, 0.48, '#6d4a30');
      for (const d of [-0.16, 0.12]) this.ret(x + s * 0.68 + d, 0, 0.04, 0.44, '#54381f');
    }
  }
  /** Manequim vestido, sem cabeça. */
  manequim(x: number, roupa: string, calca: string, saia: boolean): void {
    const pele = '#d9d2c6';
    this.ret(x - 0.12, 0, 0.24, 0.03, '#8d8d8d');
    for (const s of [-1, 1]) this.forma([[x + s * 0.02, 0.95], [x + s * 0.17, 0.95], [x + s * 0.12, 0.05], [x + s * 0.03, 0.05]], saia ? pele : calca);
    if (saia) this.forma([[x - 0.16, 1.1], [x + 0.16, 1.1], [x + 0.28, 0.55], [x - 0.28, 0.55]], roupa);
    this.forma([[x - 0.2, 1.52], [x + 0.2, 1.52], [x + 0.15, 1.15], [x + 0.18, 0.92], [x - 0.18, 0.92], [x - 0.15, 1.15]], roupa);
    for (const s of [-1, 1]) this.risco([[x + s * 0.21, 1.47], [x + s * 0.28, 1.2], [x + s * 0.22, 0.95]], 0.075, saia ? pele : roupa);
    this.risco([[x, 1.52], [x, 1.62]], 0.09, pele);
  }
  roda(x: number, y: number, r: number): void {
    this.bola(x, y, r, r, '#1c1c1d');
    this.bola(x, y, r * 0.62, r * 0.62, '#4a4b4d');
    this.bola(x, y, r * 0.5, r * 0.5, '#26272a');
  }
  carro(x: number, cor: string, k = 1): void {
    this.forma([[x - 2 * k, 0.35], [x - 2 * k, 0.8], [x - 1.25 * k, 0.92], [x - 0.75 * k, 1.4], [x + 0.55 * k, 1.42], [x + 1.2 * k, 0.95], [x + 1.95 * k, 0.85], [x + 2.02 * k, 0.35]], cor);
    this.forma([[x - 1.1 * k, 0.93], [x - 0.68 * k, 1.32], [x - 0.08 * k, 1.34], [x - 0.08 * k, 0.93]], '#26313a');
    this.forma([[x + 0.02 * k, 0.93], [x + 0.02 * k, 1.34], [x + 0.5 * k, 1.34], [x + 1.02 * k, 0.94]], '#26313a');
    this.ret(x - 2 * k, 0.8, 4 * k, 0.025, 'rgba(255,255,255,.45)');
    for (const d of [-1.25, 1.3]) this.roda(x + d * k, 0.32, 0.32);
  }
  folhagem(x: number, a: number): void {
    this.forma([[x - 0.15, 0], [x + 0.15, 0], [x + 0.2, 0.35], [x - 0.2, 0.35]], '#b9b2a6');
    for (let i = 0; i < 16; i++) {
      const t = this.entre(0.15, Math.PI - 0.15);
      const l = this.entre(0.5, 1) * (a - 0.35);
      this.risco([[x, 0.35], [x + Math.cos(t) * l * 0.35, 0.35 + Math.sin(t) * l * 0.7], [x + Math.cos(t) * l * 0.6, 0.35 + Math.sin(t) * l]], 0.05, this.um(['#2f5a2b', '#3f7336', '#548a41', '#264a26']));
    }
  }
}

const VIVAS = ['#c8372d', '#e0a52c', '#2f6db0', '#3c8a4a', '#e8e4da', '#d96a2b', '#7a3b8a', '#f0d65a', '#2a9aa0', '#b5342f'] as const;
const FARMA = ['#f2f2ee', '#d9e8f2', '#5aa0c8', '#e06a6a', '#7cc08a', '#f0c860', '#ffffff', '#b8a0d0'] as const;
const PAES = ['#b9793a', '#cf9550', '#a4632a', '#dcae6c', '#8d5325'] as const;
const PANOS = ['#8c2f39', '#e4ded2', '#2f3e57', '#c9a13f', '#4f6a56', '#d98c8c', '#222428', '#7d9bb5', '#b65f35'] as const;

type Desenho = (p: Pincel) => void;

const DESENHOS: Record<Interior, readonly [fundo: Desenho, frente: Desenho]> = {
  mercado: [
    (p) => {
      p.parede('#ddd9cd');
      p.estante(0, 0.05, 6, 2.05, 5, VIVAS, { miudo: 0.1 });
      p.ret(0, 2.35, 6, 0.5, '#c23a2e');
      for (let i = 0; i < 3; i++) p.ret(0.5 + i * 2, 2.5, 1.1, 0.2, '#f4efe2');
    },
    (p) => {
      for (const x of [0.4, 3.4]) {
        p.corpo(x, 0, 1.9, 0.75, '#dfe1e0');
        p.ret(x, 0.72, 1.9, 0.07, '#30343a');
        p.corpo(x + 1.45, 0.78, 0.35, 0.32, '#23272c');
        for (let i = 0; i < 5; i++) p.corpo(x + 0.1 + i * 0.24, 0.79, 0.15, p.entre(0.12, 0.24), p.um(VIVAS));
      }
      p.ret(2.62, 0, 0.5, 0.5, '#d07a2b');
      for (let i = 0; i < 9; i++) p.bola(2.68 + (i % 3) * 0.18, 0.55 + Math.floor(i / 3) * 0.1, 0.09, 0.09, p.um(['#e08a2a', '#d64b30', '#e8b23a']));
    },
  ],
  padaria: [
    (p) => {
      p.parede('#e6d3b0', '#a4744a');
      for (const x of [0.15, 2.15, 4.15]) {
        p.ret(x, 1.05, 1.7, 1.5, '#5b3a22');
        for (let f = 0; f < 3; f++) {
          p.ret(x, 1.08 + f * 0.5, 1.7, 0.04, '#d8b98a');
          for (let i = 0; i < 9; i++) p.bola(x + 0.12 + i * 0.18, 1.2 + f * 0.5, 0.1, p.entre(0.07, 0.13), p.um(PAES));
        }
      }
      p.ret(0, 2.62, 6, 0.3, '#6b3f22');
    },
    (p) => {
      p.corpo(0.2, 0, 3.6, 0.55, '#7a4b2b');
      p.ret(0.2, 0.55, 3.6, 0.62, '#f3e6c8');
      for (let f = 0; f < 2; f++) {
        for (let i = 0; i < 14; i++) p.bola(0.36 + i * 0.25, 0.66 + f * 0.3, 0.1, 0.08, p.um([...PAES, '#f2ece0', '#c0392b', '#5b2f1c']));
        p.ret(0.2, 0.55 + f * 0.3, 3.6, 0.02, '#a8a196');
      }
      p.ret(0.2, 1.15, 3.6, 0.05, '#3b2a1d');
      p.corpo(3.2, 1.2, 0.4, 0.42, '#2a2d30');
      p.mesa(5, '#d8c7a8');
    },
  ],
  farmacia: [
    (p) => {
      p.parede('#f1f3f1');
      p.estante(0, 0.05, 6, 2.2, 7, FARMA, { fundo: '#cdd6d8', tabua: '#ffffff', miudo: 0.08 });
      p.ret(0, 2.4, 6, 0.42, '#1f8a5b');
      for (const x of [0.6, 2.6, 4.6]) p.ret(x, 2.52, 0.9, 0.16, '#ffffff');
    },
    (p) => {
      p.estante(0.3, 0, 1.5, 1.35, 4, FARMA, { fundo: '#dfe6e6', tabua: '#ffffff', miudo: 0.09 });
      p.estante(4.1, 0, 1.5, 1.35, 4, FARMA, { fundo: '#dfe6e6', tabua: '#ffffff', miudo: 0.09 });
      p.corpo(2.35, 0, 0.36, 0.12, '#b9bec0');
      p.ret(2.5, 0.12, 0.06, 1.25, '#c9ced0');
      p.corpo(2.4, 1.3, 0.26, 0.2, '#e6e9ea');
    },
  ],
  restaurante: [
    (p) => {
      p.parede('#d9b98a', '#6c4128');
      p.ret(1.8, 1.0, 2.4, 1.1, '#2b2420');
      p.corpo(1.6, 0, 2.8, 1.0, '#8a5a36');
      for (let i = 0; i < 6; i++) p.corpo(1.75 + i * 0.44, 1.0, 0.36, 0.08, '#c9cdcf');
      for (const x of [0.5, 4.9]) {
        p.ret(x, 1.35, 0.7, 0.9, '#4a2d1b');
        p.ret(x + 0.07, 1.42, 0.56, 0.76, p.um(['#a9b58a', '#c98f5a', '#8fa9b5']));
      }
    },
    (p) => {
      p.mesa(1.4, '#a63a30', true);
      p.mesa(4.5, '#e9e2d2', true);
      for (const x of [1.3, 4.5]) p.corpo(x, 0.77, 0.09, 0.24, '#3f6a3c');
      for (const x of [1.6, 4.75]) p.corpo(x, 0.77, 0.07, 0.11, '#dfe6e8');
    },
  ],
  lanchonete: [
    (p) => {
      p.parede('#f0d9a0', '#b5342f');
      for (let i = 0; i < 4; i++) {
        p.ret(0.3 + i * 1.4, 1.85, 1.2, 0.85, '#2a2523');
        for (let k = 0; k < 5; k++) p.ret(0.38 + i * 1.4, 1.95 + k * 0.14, p.entre(0.5, 0.95), 0.05, k === 4 ? '#f0b83a' : '#e6e0d4');
      }
      p.corpo(0, 0, 6, 1.02, '#d9542b');
      p.ret(0, 1.0, 6, 0.06, '#e8e4da');
      for (const x of [0.8, 2.2, 4.6]) p.corpo(x, 1.06, 0.45, 0.5, '#aeb4b6');
    },
    (p) => {
      p.mesa(1.6, '#e8c33a');
      p.mesa(4.5, '#e8c33a');
      for (const x of [1.45, 4.35]) {
        p.corpo(x, 0.77, 0.07, 0.2, '#c0342b');
        p.corpo(x + 0.1, 0.77, 0.07, 0.2, '#e3b42c');
      }
    },
  ],
  banco: [
    (p) => {
      p.parede('#e4e7ea', '#2d5f8f');
      for (let i = 0; i < 5; i++) {
        p.corpo(0.25 + i * 1.18, 0, 0.8, 1.75, '#c9cfd4');
        p.ret(0.33 + i * 1.18, 0.95, 0.64, 0.52, '#1b2a3c');
        p.ret(0.38 + i * 1.18, 1.05, 0.4, 0.34, '#5fa6d8');
        p.ret(0.33 + i * 1.18, 0.78, 0.64, 0.1, '#8d959c');
        p.ret(0.25 + i * 1.18, 1.75, 0.8, 0.26, '#2d5f8f');
      }
    },
    (p) => {
      for (const x of [0.6, 1.5, 4.4, 5.3]) {
        p.ret(x, 0, 0.05, 1.0, '#8d9094');
        p.ret(x - 0.1, 0, 0.25, 0.04, '#6b6e72');
      }
      p.risco([[0.62, 0.9], [1.05, 0.8], [1.52, 0.9]], 0.05, '#24507c');
      p.risco([[4.42, 0.9], [4.85, 0.8], [5.32, 0.9]], 0.05, '#24507c');
      p.folhagem(3, 1.5);
    },
  ],
  oficina: [
    (p) => {
      p.parede('#b9b3a4', '#5d6266');
      p.estante(3.4, 1.0, 2.3, 1.4, 3, ['#c0392b', '#2c3e50', '#e0a52c', '#7f8c8d', '#1f1f1f'], { fundo: '#5a5d5f', tabua: '#8d8f90', cheia: 0.7 });
      p.ret(0.4, 1.2, 2.4, 1.2, '#7a5a3a');
      for (let i = 0; i < 12; i++) p.risco([[0.6 + i * 0.18, 1.45 + (i % 3) * 0.1], [0.6 + i * 0.18, 2.2]], 0.035, '#c4c8ca');
      p.corpo(0.3, 0, 2.6, 0.9, '#a3322a');
      for (let i = 0; i < 4; i++) p.ret(0.4, 0.15 + i * 0.18, 2.4, 0.02, '#4a1512');
    },
    (p) => p.carro(2.9, '#7c8790'),
  ],
  borracharia: [
    (p) => {
      p.parede('#c9bfa6', '#3f5f7a');
      for (let f = 0; f < 3; f++) for (let i = 0; i < 8; i++) p.roda(0.4 + i * 0.75, 0.42 + f * 0.8, 0.35);
    },
    (p) => {
      for (let i = 0; i < 6; i++) p.corpo(0.3, i * 0.2, 0.72, 0.19, i % 2 ? '#262627' : '#1b1b1c');
      for (let i = 0; i < 4; i++) p.corpo(1.15, i * 0.2, 0.72, 0.19, i % 2 ? '#262627' : '#1b1b1c');
      p.corpo(4.1, 0, 1.0, 0.95, '#c2392e');
      p.corpo(4.45, 0.95, 0.2, 0.7, '#8d9295');
      p.bola(4.55, 1.65, 0.33, 0.1, '#2b2c2e');
      p.corpo(5.3, 0, 0.4, 0.75, '#2f6db0');
    },
  ],
  roupa: [
    (p) => {
      p.parede('#e7e0d4');
      for (const y of [0.55, 1.65]) {
        p.ret(0.2, y + 0.9, 5.6, 0.03, '#77736c');
        for (let x = 0.28; x < 5.7; x += 0.085) p.corpo(x, y + p.entre(0, 0.2), 0.075, 0.88 - 0.1, p.um(PANOS));
      }
    },
    (p) => {
      p.manequim(0.9, p.um(PANOS), '#2f3e57', false);
      p.manequim(1.9, '#8c2f39', '#222428', true);
      p.manequim(4.1, '#c9a13f', '#e4ded2', false);
      p.manequim(5.1, '#4f6a56', '#222428', true);
      p.corpo(2.7, 0, 0.7, 0.45, '#efece6');
      for (let i = 0; i < 4; i++) p.corpo(2.75, 0.45 + i * 0.06, 0.6, 0.055, p.um(PANOS));
    },
  ],
  moveis: [
    (p) => {
      p.parede('#d8cbb4');
      p.corpo(0.3, 0, 2.0, 2.2, '#8a5f3c');
      p.ret(1.28, 0.1, 0.03, 2.0, '#4a3220');
      p.corpo(3.0, 0, 2.6, 0.5, '#5d3f29');
      p.corpo(3.5, 0.85, 1.6, 0.95, '#1a1c1f');
      for (const x of [2.6, 5.75]) p.ret(x, 0, 0.03, 1.7, '#3b3b3b');
      for (const x of [2.61, 5.76]) p.forma([[x - 0.12, 1.95], [x + 0.12, 1.95], [x + 0.2, 1.65], [x - 0.2, 1.65]], '#f3e2b4');
    },
    (p) => {
      p.corpo(0.3, 0.12, 2.3, 0.35, '#5f7488');
      p.corpo(0.3, 0.45, 2.3, 0.45, '#6d8398');
      for (const x of [0.3, 2.38]) p.corpo(x, 0.12, 0.24, 0.56, '#556a7d');
      for (const x of [0.75, 1.65]) p.corpo(x, 0.5, 0.42, 0.34, '#d9a441');
      p.corpo(3.5, 0, 2.0, 0.32, '#e8e2d6');
      p.corpo(3.5, 0.32, 2.0, 0.22, '#f6f3ec');
      p.corpo(3.42, 0, 0.1, 1.05, '#6b4428');
    },
  ],
  concessionaria: [
    (p) => {
      p.parede('#e9ebec');
      p.ret(0, 2.2, 6, 0.3, '#24456b');
      p.carro(1.7, '#b9bdc0', 0.75);
      p.carro(4.6, '#7b2a26', 0.75);
    },
    (p) => p.carro(2.6, '#2b4a74'),
  ],
  conveniencia: [
    (p) => {
      p.parede('#e5e2da');
      for (let i = 0; i < 4; i++) {
        p.ret(0.1 + i * 0.98, 0.1, 0.9, 2.1, '#22303a');
        p.estante(0.15 + i * 0.98, 0.2, 0.8, 1.9, 5, VIVAS, { fundo: '#b9cdd6', tabua: '#e8eef0', miudo: 0.075 });
      }
      p.estante(4.2, 0.6, 1.7, 1.6, 5, VIVAS, { miudo: 0.07 });
      p.ret(0, 2.35, 6, 0.35, '#c23a2e');
    },
    (p) => {
      p.corpo(3.6, 0, 1.9, 0.95, '#c23a2e');
      p.ret(3.6, 0.93, 1.9, 0.05, '#ececec');
      p.corpo(4.7, 0.98, 0.38, 0.32, '#23272c');
      p.estante(0.5, 0, 1.4, 1.25, 4, VIVAS, { miudo: 0.08 });
    },
  ],
  recepcao: [
    (p) => {
      p.parede('#e8e4da', '#b8a98c');
      p.corpo(1.6, 0, 2.8, 1.08, '#8a6a4a');
      p.ret(1.55, 1.06, 2.9, 0.05, '#efece4');
      p.ret(2.0, 1.55, 2.0, 0.7, '#6b8a98');
      p.corpo(3.4, 1.1, 0.42, 0.34, '#23272c');
      p.ret(4.9, 0, 0.85, 2.1, '#a9adb0');
      p.ret(5.31, 0, 0.02, 2.1, '#55585b');
    },
    (p) => {
      p.folhagem(0.6, 1.7);
      p.corpo(4.2, 0.2, 1.4, 0.25, '#4d5a66');
      p.corpo(4.2, 0.45, 1.4, 0.4, '#5a6876');
    },
  ],
  escritorio: [
    (p) => {
      p.parede('#e2e3e0');
      p.estante(0.2, 0.05, 1.6, 2.1, 5, ['#3a5a80', '#8a2f2a', '#e6e2d8', '#3f6f4f', '#222'], { miudo: 0.07 });
      p.ret(2.4, 1.2, 1.5, 0.95, '#b7cbd8');
      p.corpo(4.4, 0, 1.3, 1.3, '#a9adaf');
    },
    (p) => {
      p.corpo(1.6, 0.68, 2.2, 0.06, '#b08a5c');
      for (const x of [1.65, 3.7]) p.ret(x, 0, 0.05, 0.68, '#444');
      p.corpo(2.3, 0.78, 0.6, 0.38, '#1f2327');
      p.corpo(2.9, 0.2, 0.5, 0.85, '#30343a');
    },
  ],
  papelaria: [
    (p) => {
      p.parede('#e9e3d2');
      p.estante(0, 0.05, 6, 2.4, 6, VIVAS, { fundo: '#6d5a44', tabua: '#c9a878', miudo: 0.05 });
    },
    (p) => {
      p.estante(0.3, 0, 2.2, 1.1, 3, VIVAS, { fundo: '#cbb48a', tabua: '#e6d2a8', miudo: 0.12 });
      for (let i = 0; i < 4; i++) p.bola(3.5 + i * 0.5, 0.35 + (i % 2) * 0.1, 0.22, 0.3, p.um(VIVAS));
    },
  ],
  salao: [
    (p) => {
      p.parede('#ead9dc');
      for (let i = 0; i < 3; i++) {
        p.ret(0.5 + i * 1.9, 0.95, 1.1, 1.3, '#f5f1e6');
        p.ret(0.6 + i * 1.9, 1.05, 0.9, 1.1, '#9fb4bf');
        p.corpo(0.45 + i * 1.9, 0.75, 1.2, 0.1, '#7a4b56');
      }
    },
    (p) => {
      for (const x of [1.2, 3.1, 5]) {
        p.corpo(x - 0.3, 0.45, 0.6, 0.18, '#2a2426');
        p.corpo(x - 0.26, 0.6, 0.52, 0.6, '#3a3234');
        p.ret(x - 0.04, 0.05, 0.08, 0.42, '#b9bcbf');
        p.ret(x - 0.25, 0, 0.5, 0.05, '#8d9092');
      }
    },
  ],
  celulares: [
    (p) => {
      p.parede('#e6eaee', '#22364a');
      p.ret(0.2, 1.15, 5.6, 1.35, '#f7f7f5');
      for (let f = 0; f < 3; f++) for (let i = 0; i < 26; i++) if (p.r() > 0.08) p.corpo(0.3 + i * 0.21, 1.2 + f * 0.43, 0.13, 0.32, p.um([...VIVAS, '#1c1f24', '#2a2f36']));
      p.ret(0, 2.6, 6, 0.24, '#e8702a');
    },
    (p) => {
      for (const x of [0.3, 3.5]) {
        p.corpo(x, 0, 2.2, 0.55, '#22364a');
        p.ret(x, 0.55, 2.2, 0.42, '#d6e4ec');
        for (let i = 0; i < 11; i++) p.corpo(x + 0.1 + i * 0.19, 0.6, 0.11, 0.22, p.um(['#15181c', '#30363e', '#c9ccd0', '#1f3f6a']));
        p.ret(x, 0.95, 2.2, 0.04, '#aab2b8');
      }
      p.corpo(4.9, 1.0, 0.45, 0.3, '#1f2327');
    },
  ],
  otica: [
    (p) => {
      p.parede('#efece4');
      for (let c = 0; c < 4; c++) {
        p.ret(0.25 + c * 1.42, 0.7, 1.2, 1.75, '#fbfaf6');
        for (let f = 0; f < 6; f++) for (let i = 0; i < 3; i++) {
          const [x, y] = [0.42 + c * 1.42 + i * 0.36, 0.86 + f * 0.28];
          const cor = p.um(['#1b1b1d', '#5a3422', '#7a2f2a', '#28456b', '#8a7a4a']);
          for (const d of [0, 0.12]) p.bola(x + d, y, 0.052, 0.042, cor);
          p.ret(x + 0.03, y, 0.07, 0.015, cor);
        }
      }
      p.corpo(0, 0, 6, 0.6, '#b9966a');
    },
    (p) => {
      p.corpo(0.5, 0, 2.0, 0.78, '#e9e5da');
      p.ret(0.45, 0.78, 2.1, 0.05, '#8f7550');
      p.ret(1.0, 0.83, 0.55, 0.62, '#8d6a43');
      p.ret(1.05, 0.88, 0.45, 0.52, '#a9bcc6');
      for (const x of [3.7, 5.0]) {
        p.corpo(x, 0.42, 0.55, 0.12, '#2f5a66');
        p.corpo(x, 0.54, 0.1, 0.5, '#2f5a66');
        for (const d of [0.05, 0.45]) p.ret(x + d, 0, 0.04, 0.42, '#444');
      }
    },
  ],
  loterica: [
    (p) => {
      p.parede('#e9ecef', '#245a8f');
      p.corpo(0, 0, 6, 1.05, '#e8702a');
      p.ret(0, 1.05, 6, 1.2, '#c5d6e0');
      for (let i = 0; i < 4; i++) {
        p.ret(0.2 + i * 1.5, 1.05, 0.05, 1.3, '#f1f1ee');
        p.corpo(0.5 + i * 1.5, 1.08, 0.5, 0.4, '#1f2429');
        // quem atende, cada um de um jeito; um guichê sempre fechado
        if (i === 2) p.ret(0.98 + i * 1.5, 1.2, 0.42, 0.2, '#f1f1ee');
        else {
          p.bola(1.16 + i * 1.5, 1.5, 0.15, 0.17, ['#2b1d16', '#6d4a2c', '', '#8d8d8d'][i]!);
          p.bola(1.16 + i * 1.5, 1.45, 0.12, 0.15, ['#a97b5c', '#e0b392', '', '#c99872'][i]!);
          p.corpo(0.95 + i * 1.5, 1.05, 0.42, 0.26, '#24477a');
        }
        p.ret(0.45 + i * 1.5, 2.4, 0.75, 0.32, '#245a8f');
      }
    },
    (p) => {
      p.corpo(0.3, 0.75, 1.9, 0.06, '#d8d4c8');
      for (const x of [0.35, 2.1]) p.ret(x, 0, 0.05, 0.75, '#555');
      for (let i = 0; i < 6; i++) p.ret(0.4 + i * 0.3, 1.25, 0.24, 0.4, p.um(['#e7d95a', '#e98ab0', '#8ac3e0', '#9ad08a']));
      for (const x of [3.6, 4.5, 5.4]) p.ret(x, 0, 0.05, 1, '#8d9094');
      p.risco([[3.62, 0.9], [4.05, 0.8], [4.52, 0.9], [5, 0.8], [5.42, 0.9]], 0.05, '#b5342f');
    },
  ],
  bar: [
    (p) => {
      p.parede('#c98a4a', '#3f2a1c');
      p.ret(0.2, 1.25, 3.4, 1.25, '#2c1d14');
      for (let f = 0; f < 2; f++) {
        for (let i = 0; i < 22; i++) {
          const cor = p.um(['#3f6a3c', '#7a3a1a', '#c9a13f', '#dfe6e0', '#4a2f5a', '#a3322a']);
          p.corpo(0.28 + i * 0.15, 1.3 + f * 0.62, 0.09, 0.3, cor);
          p.ret(0.305 + i * 0.15, 1.6 + f * 0.62, 0.04, 0.14, cor);
        }
        p.ret(0.2, 1.27 + f * 0.62, 3.4, 0.035, '#8a5f3c');
      }
      p.corpo(3.9, 0, 0.85, 1.95, '#c2392e');
      p.ret(3.98, 0.3, 0.69, 1.35, '#dfe9ee');
      for (let f = 0; f < 4; f++) for (let i = 0; i < 7; i++) p.corpo(4.0 + i * 0.095, 0.33 + f * 0.33, 0.07, 0.24, '#6b4a1f');
      p.corpo(0, 0, 3.7, 1.05, '#6d4427');
      p.ret(0, 1.03, 3.7, 0.06, '#b9b4a8');
      for (let i = 0; i < 3; i++) p.ret(5.0, 1.2 + i * 0.4, 0.8, 0.3, p.um(['#e0a52c', '#b5342f', '#2f6db0']));
    },
    (p) => {
      // mesa de sinuca
      p.corpo(0.5, 0.62, 2.5, 0.28, '#5a3420');
      p.ret(0.6, 0.86, 2.3, 0.05, '#2f7a4a');
      for (const x of [0.65, 2.65]) p.corpo(x, 0, 0.18, 0.62, '#4a2a18');
      p.mesa(4.7, '#d9b52c');
      for (const x of [4.5, 4.85]) p.corpo(x, 0.77, 0.08, 0.27, '#6b4a1f');
    },
  ],
  petshop: [
    (p) => {
      p.parede('#dcebe6', '#3f8f86');
      p.estante(0.1, 0.1, 3.6, 2.1, 4, ['#c0392b', '#e0a52c', '#2f6db0', '#3c8a4a', '#7a3b8a', '#d96a2b'], { fundo: '#7f8d8a', tabua: '#eef1ef', miudo: 0.26 });
      for (let f = 0; f < 2; f++) for (let i = 0; i < 2; i++) {
        const [x, y] = [3.95 + i * 1.0, 0.3 + f * 0.95];
        p.ret(x, y, 0.9, 0.82, '#5b6a6a');
        p.bola(x + 0.45, y + 0.25, 0.22, 0.2, p.um(['#8a5f3c', '#e4ddcf', '#3a3432']));
        p.bola(x + 0.6, y + 0.45, 0.13, 0.12, p.um(['#8a5f3c', '#e4ddcf', '#3a3432']));
        for (let k = 0; k < 9; k++) p.ret(x + k * 0.108, y, 0.015, 0.82, '#c9cfcf');
      }
      p.ret(0, 2.4, 6, 0.3, '#f0b52c');
    },
    (p) => {
      for (let i = 0; i < 4; i++) p.corpo(0.3 + i * 0.05, i * 0.17, 0.95, 0.165, p.um(['#c0392b', '#2f6db0', '#e0a52c', '#3c8a4a']));
      p.corpo(3.9, 0, 1.7, 0.95, '#f3f2ec');
      p.ret(3.9, 0.95, 1.7, 0.05, '#3f8f86');
      p.bola(2.3, 0.17, 0.42, 0.17, '#a05a4a');
      p.bola(2.3, 0.22, 0.3, 0.1, '#d9b9a4');
    },
  ],
  agropecuaria: [
    (p) => {
      p.parede('#d9cba6', '#5a6b3a');
      p.estante(3.1, 0.1, 2.8, 2.1, 4, ['#3c8a4a', '#e0a52c', '#c0392b', '#e8e4da', '#2f6db0'], { fundo: '#6b5a40', tabua: '#a9855a', miudo: 0.14 });
      for (let i = 0; i < 5; i++) {
        // chapéu e corda no prego
        const palha = p.um(['#c9a870', '#6d4a2c', '#e2d3a8', '#2f2a26']);
        p.bola(0.45 + i * 0.52, 2.15, 0.23, 0.05, palha);
        p.bola(0.45 + i * 0.52, 2.2, 0.12, 0.1, palha);
      }
      for (let i = 0; i < 6; i++) p.risco([[0.4 + i * 0.44, 1.15], [0.4 + i * 0.44, 1.85]], 0.05, '#7a5a3a');
      p.corpo(0.1, 0, 2.8, 0.95, '#8a6238');
    },
    (p) => {
      for (const [x, n] of [[0.3, 5], [1.35, 3], [4.6, 4]] as const) for (let i = 0; i < n; i++) p.corpo(x + (i % 2) * 0.05, i * 0.18, 0.95, 0.175, p.um(['#e6dfc8', '#d9b55a', '#c9d2b0', '#d8876a']));
      for (let i = 0; i < 3; i++) {
        p.corpo(2.7 + i * 0.6, 0, 0.5, 0.5, '#8a6a3f');
        p.bola(2.95 + i * 0.6, 0.52, 0.24, 0.09, p.um(['#d9a441', '#a8762f', '#e9dcb0']));
      }
    },
  ],
  materiais: [
    (p) => {
      p.parede('#d3cfc4', '#a3322a');
      p.estante(0.1, 0.1, 3.7, 2.2, 5, ['#e8e4da', '#c0392b', '#2f6db0', '#e0a52c', '#3c8a4a', '#8d9295'], { fundo: '#5f5d58', tabua: '#c9c6bd', miudo: 0.18 });
      p.ret(4.0, 0.9, 1.8, 1.5, '#8a6a46');
      for (let i = 0; i < 7; i++) {
        p.risco([[4.15 + i * 0.25, 1.05], [4.15 + i * 0.25, 1.85]], 0.045, '#b98a54');
        p.corpo(4.06 + i * 0.25, 1.85, 0.18, 0.2, p.um(['#5b6064', '#a3322a', '#30343a']));
      }
      p.corpo(4.0, 0, 1.8, 0.85, '#6d7276');
    },
    (p) => {
      // latas de tinta em pirâmide e tubos em pé
      for (let f = 0; f < 4; f++) for (let i = 0; i < 6 - f; i++) {
        p.corpo(0.4 + f * 0.17 + i * 0.34, f * 0.33, 0.31, 0.31, '#d9dcdc');
        p.ret(0.4 + f * 0.17 + i * 0.34, f * 0.33 + 0.07, 0.31, 0.16, p.um(VIVAS));
      }
      for (let i = 0; i < 9; i++) p.corpo(4.3 + i * 0.13, 0, 0.1, p.entre(1.5, 2.1), p.um(['#e9e6dc', '#a8683f', '#d9d6cd']));
    },
  ],
  academia: [
    (p) => {
      p.parede('#3a3f45');
      p.ret(0, 0.7, 6, 1.7, '#8fa3ad');
      p.ret(0, 0.7, 6, 0.04, '#d9dcdc');
      p.ret(0, 2.6, 6, 0.16, '#e8b02c');
      for (let f = 0; f < 2; f++) {
        for (let i = 0; i < 13; i++) {
          p.bola(0.3 + i * 0.45, 0.24 + f * 0.36, 0.11, 0.11, '#17181a');
          p.bola(0.47 + i * 0.45, 0.24 + f * 0.36, 0.11, 0.11, '#26282b');
        }
        p.ret(0.1, 0.08 + f * 0.36, 5.8, 0.045, '#8d9295');
      }
    },
    (p) => {
      for (const x of [0.4, 2.1]) {
        // esteira
        p.forma([[x, 0.1], [x + 1.3, 0.16], [x + 1.3, 0.3], [x, 0.22]], '#1f2124');
        p.risco([[x + 1.2, 0.25], [x + 1.05, 1.25]], 0.07, '#8d9295');
        p.corpo(x + 0.78, 1.2, 0.42, 0.24, '#26282b');
        p.risco([[x + 1.08, 1.0], [x + 0.55, 0.98]], 0.05, '#8d9295');
      }
      p.corpo(4.1, 0.38, 1.4, 0.12, '#b5342f');
      for (const x of [4.25, 5.25]) p.ret(x, 0, 0.07, 0.95, '#6b7074');
      p.ret(3.75, 0.98, 2.1, 0.04, '#c4c8ca');
      for (const x of [3.82, 5.7]) p.corpo(x, 0.72, 0.1, 0.56, '#17181a');
    },
  ],
};

export function pintarInteriores(): CanvasTexture {
  const tela = document.createElement('canvas');
  tela.width = COLUNAS * L;
  tela.height = LINHAS * A;
  const g = tela.getContext('2d')!;
  INTERIORES.forEach((nome, i) => {
    DESENHOS[nome].forEach((desenhar, k) => {
      const qual = i * 2 + k;
      g.save();
      g.translate((qual % COLUNAS) * L, Math.floor(qual / COLUNAS) * A);
      g.beginPath();
      g.rect(0, 0, L, A);
      g.clip();
      desenhar(new Pincel(g, sorteio(1000 + qual)));
      g.restore();
    });
  });
  const t = new CanvasTexture(tela);
  t.colorSpace = NoColorSpace;
  t.premultiplyAlpha = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  return t;
}
