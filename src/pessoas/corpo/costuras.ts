import { degrau, mistura } from './contas';
import { ALTO, type Folha, LARGO, type Peca, TAMANHO } from './pecas';

/** Caneta em metros sobre a peça aberta: x em volta (0 na frente, para os dois lados), y de cima para baixo. */
class Caneta {
  private readonly pu: number;
  private readonly pv: number;
  constructor(p: Peca, private readonly f: Folha) {
    this.pu = LARGO / TAMANHO[p][0];
    this.pv = ALTO / TAMANHO[p][1];
  }

  /** Passa por todo ponto numa caixa, com a posição em metros. */
  em(x0: number, y0: number, x1: number, y1: number, faz: (i: number, x: number, y: number) => void): void {
    for (let b = Math.max(0, Math.floor(y0 * this.pv)); b <= Math.min(ALTO - 1, Math.ceil(y1 * this.pv)); b++) for (let a = Math.floor(x0 * this.pu); a <= Math.ceil(x1 * this.pu); a++) faz(b * LARGO + (((a % LARGO) + LARGO) % LARGO), a / this.pu, b / this.pv);
  }

  /** Risco entre dois pontos: `faz` recebe quanto do traço está ali, de 0 a 1, e os metros andados. */
  risco(l: readonly (readonly [number, number])[], largo: number, faz: (i: number, q: number, s: number) => void): void {
    let andado = 0;
    for (let k = 0; k + 1 < l.length; k++) {
      const [[ax, ay], [bx, by]] = [l[k]!, l[k + 1]!];
      const [dx, dy] = [bx - ax, by - ay];
      const t2 = dx * dx + dy * dy || 1e-9;
      const m = largo + 0.004;
      this.em(Math.min(ax, bx) - m, Math.min(ay, by) - m, Math.max(ax, bx) + m, Math.max(ay, by) + m, (i, x, y) => {
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / t2));
        const d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
        const q = degrau(largo + 0.0012, largo - 0.0004, d);
        if (q > 0) faz(i, q, andado + t * Math.sqrt(t2));
      });
      andado += Math.sqrt(t2);
    }
  }

  /** Costura: um sulco com a sombra da emenda. */
  costura(l: readonly (readonly [number, number])[], forte = 1): void {
    this.risco(l, 0.0009, (i, q) => {
      this.f.h[i]! -= 0.0006 * q * forte;
      this.f.tom[i]! *= 1 - 0.3 * q * forte;
    });
  }

  /** Pesponto: linha tracejada na segunda cor. */
  pesponto(l: readonly (readonly [number, number])[], cor = 0.8): void {
    this.risco(l, 0.0007, (i, q, s) => {
      this.f.h[i]! -= 0.0003 * q;
      this.f.mascara[i] = Math.max(this.f.mascara[i]!, q * cor * (Math.sin(s * 1500) > -0.5 ? 1 : 0.35));
    });
  }

  /** Pano por cima de pano: um degrau macio dentro do contorno. */
  sobrepor(x0: number, y0: number, x1: number, y1: number, alto: number, faz?: (i: number, q: number, x: number, y: number) => void): void {
    this.em(x0 - 0.004, y0 - 0.004, x1 + 0.004, y1 + 0.004, (i, x, y) => {
      const q = degrau(-0.0015, 0.0015, Math.min(x - x0, x1 - x, y - y0, y1 - y));
      this.f.h[i]! += alto * q;
      faz?.(i, q, x, y);
    });
  }

  disco(x: number, y: number, r: number, faz: (i: number, q: number, d: number) => void): void {
    this.em(x - r - 0.003, y - r - 0.003, x + r + 0.003, y + r + 0.003, (i, a, b) => {
      const d = Math.hypot(a - x, b - y);
      const q = degrau(r + 0.001, r - 0.0008, d);
      if (q > 0) faz(i, q, d);
    });
  }

  botao(x: number, y: number): void {
    this.disco(x, y, 0.0052, (i, q, d) => {
      this.f.h[i] = this.f.h[i]! * (1 - q) + 0.0012 * q * (d > 0.0038 ? 1 : 0.6);
      this.f.tom[i] = mistura(this.f.tom[i]!, d < 0.0016 ? 0.55 : 0.9, q);
    });
  }
}

const sorte = (semente: number) => {
  let s = semente;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
};

/** Ruído liso que dá a volta em x. */
function ruido(semente: number, nx: number, ny: number): (x: number, y: number) => number {
  const r = sorte(semente);
  const t = Float32Array.from({ length: nx * (ny + 2) }, r);
  return (u, v) => {
    const [x, y] = [(u - Math.floor(u)) * nx, v * ny];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [degrau(0, 1, x - i), degrau(0, 1, y - j)];
    const q = (c: number, l: number) => t[(j + l) * nx + ((i + c) % nx)]!;
    return mistura(mistura(q(0, 0), q(1, 0), a), mistura(q(0, 1), q(1, 1), a), b);
  };
}

const RESTO: Partial<Record<Peca, (c: Caneta, f: Folha, volta: number, longo: number) => void>> = {
  manga(c, f, w, l) {
    // punho duro, com a abertura do lado de fora
    const y = l * 0.925;
    c.em(0, y - 0.004, w, l, (i, _x, b) => { f.h[i]! *= 1 - 0.9 * degrau(y - 0.003, y + 0.004, b); });
    c.costura([[0, y], [w, y]], 1.3);
    c.costura([[w * 0.62, l * 0.8], [w * 0.62, y]]);
    c.costura([[w * 0.62 + 0.022, l * 0.8], [w * 0.62 + 0.022, y]], 0.6);
    c.costura([[w * 0.75, 0], [w * 0.75, y]], 0.5);
    c.botao(w * 0.62 + 0.011, l * 0.955);
  },
  camisa(c, f, w, l) {
    c.sobrepor(-0.017, 0, 0.017, l, 0.0009, (i, q) => { f.h[i]! *= 1 - 0.3 * q; });
    for (const x of [-0.0145, 0.0145]) c.costura([[x, 0], [x, l]], 0.6);
    for (let y = 0.035; y < l; y += 0.088) c.botao(0, y);
    for (const s of [1, -1]) c.costura([[(s * w) / 4, 0.1], [(s * w) / 4, l]], 0.6);
    // pala das costas e a prega embaixo dela
    c.costura([[w * 0.29, 0.1], [w * 0.4, 0.092], [w * 0.5, 0.09], [w * 0.6, 0.092], [w * 0.71, 0.1]], 1.2);
    for (const s of [1, -1]) c.risco([[w / 2 + s * 0.012, 0.092], [w / 2 + s * 0.014, 0.3]], 0.0012, (i, q, a) => { f.h[i]! -= 0.0011 * q * degrau(0.2, 0.05, a); f.tom[i]! *= 1 - 0.22 * q * degrau(0.2, 0.05, a); });
    const [x, y] = [0.095, 0.155];
    c.sobrepor(x - 0.05, y, x + 0.05, y + 0.115, 0.0008);
    c.costura([[x - 0.05, y + 0.02], [x + 0.05, y + 0.02]], 0.6);
    c.costura([[x - 0.049, y], [x - 0.049, y + 0.1], [x, y + 0.113], [x + 0.049, y + 0.1], [x + 0.049, y]], 0.8);
  },
  camiseta(c, _f, w, l) {
    for (const s of [1, -1]) c.costura([[(s * w) / 4, 0.1], [(s * w) / 4, l]], 0.35);
  },
  moletom(c, f, w, l) {
    for (const s of [1, -1]) c.costura([[(s * w) / 4, 0.1], [(s * w) / 4, l]], 0.5);
    // bolso canguru: um pano por cima, com a boca de cada lado na diagonal
    const [y0, y1, y2] = [0.375, 0.435, 0.512];
    const boca = (y: number) => (y < y1 ? 0.088 + (0.05 * (y - y0)) / (y1 - y0) : 0.138);
    c.em(-0.15, y0 - 0.004, 0.15, y2 + 0.004, (i, x, y) => {
      const q = degrau(-0.0015, 0.0015, Math.min(boca(y) - Math.abs(x), y - y0, y2 - y));
      f.h[i]! += 0.0022 * q;
      f.tom[i]! *= 1 - 0.2 * degrau(0.006, 0, Math.abs(Math.abs(x) - boca(y) - 0.004)) * (y > y0 && y < y1 ? 1 : 0);
    });
    c.costura([[-0.088, y0], [0.088, y0], [0.138, y1], [0.138, y2], [-0.138, y2], [-0.138, y1], [-0.088, y0]], 1.3);
    // punho de malha canelada na barra
    c.costura([[-w / 2, 0.525], [w / 2, 0.525]], 1.4);
    c.em(-w / 2, 0.527, w / 2 - 0.001, l, (i, x) => { f.h[i]! += 0.0007 * Math.sin(x * 900); f.tom[i]! *= 1 + 0.08 * Math.sin(x * 900); });
  },
  calca(c, f, w, l) {
    c.costura([[w * 0.25, 0], [w * 0.25, l]], 0.9);
    c.costura([[w * 0.75, l * 0.2], [w * 0.75, l]], 0.7);
    // vinco de ferro na frente e atrás
    for (const x of [0, w / 2]) c.em(x - 0.02, x ? l * 0.22 : l * 0.1, x + 0.02, l, (i, a, b) => {
      const q = degrau(x ? l * 0.22 : l * 0.1, l * 0.32, b) * degrau(l, l * 0.93, b);
      f.h[i]! += 0.0022 * q * Math.max(0, 1 - Math.abs(a - x) / 0.012);
      f.tom[i]! += 0.13 * q * degrau(0.003, 0.0005, Math.abs(a - x));
    });
    c.costura([[w * 0.135, 0], [w * 0.245, l * 0.17]], 1.4);
    // bolso embutido de trás, com botão
    c.sobrepor(w * 0.44 - 0.062, l * 0.092, w * 0.44 + 0.062, l * 0.092 + 0.011, 0.0008);
    c.costura([[w * 0.44 - 0.06, l * 0.098], [w * 0.44 + 0.06, l * 0.098]], 1.9);
    c.botao(w * 0.44, l * 0.098 + 0.02);
    c.costura([[w * 0.44, 0], [w * 0.44, l * 0.085]], 0.7);
  },
  jeans(c, f, w, l) {
    // desbotado na coxa e no joelho
    c.em(-w / 2, 0, w / 2 - 0.001, l, (i, x, y) => {
      const frente = degrau(w * 0.24, 0, Math.abs(x));
      f.tom[i]! += 0.24 * frente * degrau(0, l * 0.2, y) * degrau(l * 0.8, l * 0.5, y) + 0.1 * degrau(w * 0.36, w * 0.48, Math.abs(x)) * degrau(0, l * 0.1, y) * degrau(l * 0.4, l * 0.2, y);
      // na prega o azul gasta na crista e fica no fundo
      f.tom[i]! += Math.max(-0.08, Math.min(0.08, f.h[i]! * 12));
    });
    for (const [x, y0] of [[w * 0.25, 0], [w * 0.75, l * 0.2]] as const) {
      c.costura([[x, y0], [x, l]], 1.1);
      c.pesponto([[x + 0.004, y0], [x + 0.004, l]], 0.5);
    }
    for (const d of [0, 0.006]) c.pesponto([[w * 0.11, d], [w * 0.135, l * 0.05 + d], [w * 0.19, l * 0.075 + d], [w * 0.25, l * 0.08 + d]]);
    c.costura([[w * 0.25, l * 0.05], [w * 0.62, l * 0.085]], 1);
    c.pesponto([[w * 0.25, l * 0.05 + 0.005], [w * 0.62, l * 0.085 + 0.005]]);
    const [x, y] = [w * 0.44, l * 0.1];
    c.sobrepor(x - 0.066, y, x + 0.066, y + 0.135, 0.0011);
    const bolso = (m: number) => [[x - 0.066 + m, y], [x - 0.06 + m, y + 0.115], [x, y + 0.138 - m], [x + 0.06 - m, y + 0.115], [x + 0.066 - m, y]] as const;
    c.costura(bolso(0), 1.2);
    c.pesponto(bolso(0.004));
    for (const d of [0.012, 0.018]) c.pesponto([[x - 0.064, y + d], [x + 0.064, y + d]]);
    c.pesponto([[x - 0.055, y + 0.06], [x, y + 0.078], [x + 0.055, y + 0.06]], 0.6);
  },
  colete(c, f, w, l) {
    // abertura da frente, um lado por cima do outro
    c.em(-0.03, 0, 0.03, l, (i, x) => { f.h[i]! += 0.0014 * degrau(-0.012, -0.0105, x) * degrau(0.03, 0.006, x); f.tom[i]! *= 1 - 0.4 * degrau(0.004, 0, Math.abs(x + 0.0125)); });
    // botões dourados
    for (const y of [0.282, 0.326, 0.37, 0.414, 0.458]) c.disco(0.002, y, 0.0062, (i, q, d) => {
      f.mascara[i] = Math.max(f.mascara[i]!, q);
      f.h[i]! += 0.0018 * q;
      f.tom[i]! *= mistura(1, d < 0.0015 ? 0.6 : 1.05, q);
    });
    for (const s of [1, -1]) {
      c.costura([[(s * w) / 4, 0.1], [(s * w) / 4, l]], 0.9);
      c.costura([[s * 0.085, 0.24], [s * 0.09, 0.4]], 0.7);
      // bolso da frente
      const [a, b] = [Math.min(s * 0.06, s * 0.155), Math.max(s * 0.06, s * 0.155)];
      c.sobrepor(a, 0.405, b, 0.423, 0.0014);
      c.costura([[a, 0.405], [b, 0.405]], 1.8);
      c.costura([[a, 0.423], [b, 0.423]], 0.8);
      c.costura([[w / 2 + s * 0.095, 0.2], [w / 2 + s * 0.085, 0.42]], 0.6);
    }
    c.sobrepor(0.055, 0.2, 0.135, 0.217, 0.0013);
    c.costura([[0.055, 0.2], [0.135, 0.2]], 1.6);
    c.costura([[w / 2, 0.02], [w / 2, l]], 0.8);
    // martingale: a tira que ajusta atrás, com fivela
    c.sobrepor(w / 2 - 0.15, 0.362, w / 2 + 0.15, 0.386, 0.002, (i, q) => { f.tom[i]! *= 1 + 0.06 * q; });
    for (const y of [0.362, 0.386]) c.costura([[w / 2 - 0.15, y], [w / 2 + 0.15, y]], 1.5);
    c.em(w / 2 - 0.022, 0.352, w / 2 + 0.022, 0.396, (i, x, y) => {
      const d = Math.max(Math.abs(x - w / 2) - 0.015, Math.abs(y - 0.374) - 0.0165);
      const q = degrau(0.0032, 0.0022, Math.abs(d));
      f.mascara[i] = Math.max(f.mascara[i]!, q);
      f.h[i]! += 0.0014 * q;
    });
    panela(c, f, w / 2, 0.175, 0.036);
  },
  pele(_c, f) {
    const [grande, medio, fino] = [ruido(3, 14, 8), ruido(5, 60, 32), ruido(9, 256, 128)];
    const r = sorte(77);
    for (let y = 0, i = 0; y < ALTO; y++) for (let x = 0; x < LARGO; x++, i++) {
      const [u, v] = [x / LARGO, y / ALTO];
      const m = medio(u, v);
      f.tom[i] = 1 + (grande(u, v) - 0.5) * 0.1 + (m - 0.5) * 0.07 + (fino(u, v) - 0.5) * 0.05;
      f.h[i] = m * 0.0004 + fino(u, v) * 0.00018;
      f.mascara[i] = 0.55 * fino(1 - u, v);
    }
    // pontinhos de barba e de cabelo raspado
    for (let k = 0; k < LARGO * ALTO * 0.16; k++) {
      const i = Math.floor(r() * LARGO * (ALTO - 1));
      const q = 0.7 + r() * 0.3;
      f.mascara[i] = q;
      f.mascara[i + LARGO] = Math.max(f.mascara[i + LARGO]!, q * 0.6);
    }
  },
  fios(_c, f) {
    const r = sorte(41);
    // cada mecha ocupa uns poucos pontos, tem seu tom e acaba num lugar diferente
    const [h, tom, fim] = [new Float32Array(LARGO), new Float32Array(LARGO), new Float32Array(LARGO)];
    for (let x = 0; x < LARGO;) {
      const w = Math.min(LARGO - x, 2 + Math.floor(r() * 5));
      const [claro, acaba, alto] = [mistura(0.62, 1.3, r()), r(), 0.0002 + r() * 0.0005];
      for (let k = 0; k < w; k++, x++) {
        const q = Math.sin(((k + 0.5) / w) * Math.PI);
        h[x] = alto * q;
        tom[x] = claro * mistura(0.72, 1.06, q);
        fim[x] = Math.min(1, 0.08 + acaba * 0.9);
      }
    }
    // o fio ondula sem degrau: entre um ponto e outro da textura ele é misturado
    for (let y = 0, i = 0; y < ALTO; y++) for (let x = 0; x < LARGO; x++, i++) {
      const s = x + LARGO + Math.sin(y * 0.045 + Math.sin((x / LARGO) * Math.PI * 6) * 2) * 1.6;
      const [a, q] = [Math.floor(s), s % 1];
      const em = (l: Float32Array) => mistura(l[a % LARGO]!, l[(a + 1) % LARGO]!, q);
      [f.h[i], f.tom[i], f.mascara[i]] = [em(h), em(tom), em(fim)];
    }
  },
  cachos(_c, f) {
    const r = sorte(19);
    f.tom.fill(0.55);
    const fim = ruido(23, 64, 32);
    for (let i = 0; i < f.mascara.length; i++) f.mascara[i] = 0.1 + 0.85 * fim((i % LARGO) / LARGO, Math.floor(i / LARGO) / ALTO);
    // rolinhos de cabelo: anéis altos no meio e escuros em volta
    for (let k = 0; k < 1500; k++) {
      const [cx, cy, raio, dir, tom] = [r() * LARGO, r() * ALTO, 5 + r() * 6, r() * 6.3, 0.85 + r() * 0.4];
      for (let y = Math.max(0, Math.floor(cy - raio)); y <= Math.min(ALTO - 1, cy + raio); y++) for (let x = Math.floor(cx - raio); x <= cx + raio; x++) {
        const d = Math.hypot(x - cx, y - cy) / raio;
        if (d >= 1) continue;
        const i = y * LARGO + ((x + LARGO) % LARGO);
        const espiral = 0.5 + 0.5 * Math.cos(d * 11 + Math.atan2(y - cy, x - cx) + dir);
        const q = degrau(1, 0.7, d);
        f.h[i] = mistura(f.h[i]!, 0.0008 + 0.0011 * espiral * (1 - d * 0.5), q);
        f.tom[i] = mistura(f.tom[i]!, tom * mistura(0.55, 1.15, espiral), q);
      }
    }
  },
};

/** O emblema da casa: uma panela torta, com tampa, cabo e vapor. */
function panela(c: Caneta, f: Folha, x: number, y: number, r: number): void {
  const [sen, cos] = [Math.sin(-0.2), Math.cos(-0.2)];
  const gira = (a: number, b: number) => [x + (a * cos - b * sen) * r, y + (a * sen + b * cos) * r] as const;
  const poe = (i: number, q: number) => {
    f.mascara[i] = Math.max(f.mascara[i]!, q);
    f.h[i]! += 0.0004 * q;
  };
  c.em(x - r * 2, y - r * 1.6, x + r * 2, y + r * 1.4, (i, px, py) => {
    const [a, b] = [((px - x) * cos + (py - y) * sen) / r, (-(px - x) * sen + (py - y) * cos) / r];
    const corpo = Math.max(Math.abs(a) - 0.8 + Math.max(0, b - 0.45) ** 2 * 1.4, -b - 0.12, b - 0.8);
    const tampa = Math.max(Math.hypot(a * 0.62, b + 0.24) - 0.54, b + 0.24);
    const botao = Math.hypot(a, b + 0.86) - 0.12;
    const cabo = Math.max(Math.abs(b - 0.14 + (a - 0.8) * 0.12) - 0.09, 0.78 - a, a - 1.75);
    const alca = Math.abs(Math.hypot((a + 0.88) * 1.1, b - 0.22) - 0.2) - 0.06;
    const d = Math.min(corpo, tampa, botao, cabo, a < -0.75 ? alca : 9);
    poe(i, degrau(0.05, -0.03, d));
  });
  for (const k of [-0.35, 0, 0.35]) c.risco([gira(k, -1.1), gira(k + 0.1, -1.25), gira(k - 0.06, -1.4), gira(k + 0.06, -1.56)], r * 0.035, poe);
}

/** Costura, bolso, botão, pele e fio: tudo que não é prega. */
export function bordar(p: Peca, f: Folha): void {
  RESTO[p]?.(new Caneta(p, f), f, TAMANHO[p][0], TAMANHO[p][1]);
}
