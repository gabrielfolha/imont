import type { FichaCarro } from '../carros';
import { contorno, pontas, retrovisoresPadrao } from '../fisica/forma';
import { girar, rumoDe } from '../fisica/matematica';
import type { Objeto } from '../mapa/objetos';
import type { Pose } from '../mapa/vaga';

type P2 = readonly [number, number];

/** Polígono convexo. */
interface Poligono {
  pontos: P2[];
  /** Direções a testar na separação, uma por lado, a do lado mais comprido primeiro: é a que mais separa. */
  eixos: P2[];
  /** De onde até onde ele vai em cada direção dessas. */
  faixas: P2[];
}
/** Sombra de um obstáculo no chão: polígono convexo ou círculo, com as alturas em que ele existe. */
interface Figura extends Poligono {
  raio: number;
  cx: number;
  cz: number;
  /** Raio da bola que envolve a figura. */
  alcance: number;
  base: number;
  topo: number;
}

function poligono(pontos: P2[]): Poligono {
  const lados = pontos.length < 3 ? [] : pontos.map((a, i): [dx: number, dz: number, t: number] => {
    const [dx, dz] = [pontos[(i + 1) % pontos.length]![0] - a[0], pontos[(i + 1) % pontos.length]![1] - a[1]];
    return [dx, dz, Math.hypot(dx, dz)];
  });
  const eixos: P2[] = [];
  for (const [dx, dz, t] of lados.sort((a, b) => b[2] - a[2])) {
    if (t < 1e-6) break;
    const e: P2 = [dz / t, -dx / t];
    if (!eixos.some((v) => Math.abs(v[0] * e[0] + v[1] * e[1]) > 0.99999)) eixos.push(e);
  }
  const faixas = eixos.map(([x, z]): P2 => {
    const d = pontos.map((p) => p[0] * x + p[1] * z);
    return [Math.min(...d), Math.max(...d)];
  });
  return { pontos, eixos, faixas };
}

const figura = (pontos: P2[], base: number, topo: number, raio = 0): Figura => {
  const cx = pontos.reduce((s, p) => s + p[0], 0) / pontos.length;
  const cz = pontos.reduce((s, p) => s + p[1], 0) / pontos.length;
  return { ...poligono(pontos), raio, cx, cz, base, topo, alcance: raio + Math.max(...pontos.map((p) => Math.hypot(p[0] - cx, p[1] - cz))) };
};

const ESPELHO = { x: 0.07, z: 0.045, baixo: 0.9 };

function figurasDe(o: Objeto): Figura[] {
  const [x, y, z] = o.pos;
  if (o.forma.tipo === 'cilindro') return [figura([[x, z]], y - o.forma.altura / 2, y + o.forma.altura / 2, o.forma.raio)];
  if (o.forma.tipo === 'caixa') {
    const [a, h, c] = o.forma.meia;
    const canto = (i: number, j: number): P2 => {
      const p = girar(o.rot, [a * i, 0, c * j]);
      return [x + p[0], z + p[2]];
    };
    return [figura([canto(1, 1), canto(1, -1), canto(-1, -1), canto(-1, 1)], y - h, y + h)];
  }
  const f = o.forma.ficha;
  const r = rumoDe(o.rot);
  const [s, c] = [Math.sin(r), Math.cos(r)];
  const mapa = ([px, pz]: P2): P2 => [x + px * c + pz * s, z - px * s + pz * c];
  const espelhos = retrovisoresPadrao(f).map((e) => figura(caixaEspelho(e[0], e[2]).map(mapa), y + 0.85, y + 1.05));
  return [figura(contorno(f).map(mapa), y + f.vaoLivre, y + f.altura), ...espelhos];
}

const caixaEspelho = (x: number, z: number): P2[] => [[x - ESPELHO.x, z + 0.03 - ESPELHO.z], [x + ESPELHO.x, z + 0.03 - ESPELHO.z], [x + ESPELHO.x, z + 0.03 + ESPELHO.z], [x - ESPELHO.x, z + 0.03 + ESPELHO.z]];

/** O chão visto pelo planejador: alturas e onde o pneu pode pisar sem subir em guia. */
export interface Piso2D {
  altura(x: number, z: number, y?: number): number;
  rodavel(x: number, z: number, y?: number): boolean;
}

const CELULA = 3;
/** Quanto o pneu passa longe da guia, em metros: quem raspa de lado nela não sobe, escorrega ao longo. O da frente, esterçado, põe a quina para fora. */
const LONGE_DA_GUIA = { tras: 0.07, frente: 0.16 };
/** Quanto o eixo da frente pode estar acima do de trás no alto da rampa, sem deixar de ser o mesmo andar. */
const SUBIDA_POR_CARRO = 0.55;

/**
 * Mapa visto de cima, com os mesmos objetos e o mesmo contorno de carro que a física usa.
 * As poses são do meio do eixo traseiro.
 */
export class Colisao {
  private readonly grade = new Map<number, Figura[]>();
  private readonly corpo = new Map<number, Poligono>();
  private readonly espelhos: Poligono[];
  private readonly pneus: P2[];
  private readonly meio: number;
  private readonly alcance: number;
  private readonly centro: number;
  /** Há um piso em cima do outro: cada pose traz a altura dela e só esbarra no que está nesse andar. */
  readonly andares: boolean;

  constructor(readonly ficha: FichaCarro, objetos: readonly Objeto[], readonly piso: Piso2D) {
    const f = ficha;
    this.andares = objetos.some((o) => o.nome === 'laje');
    this.meio = f.entreEixos / 2;
    const { frente, traseira } = pontas(f);
    this.centro = (frente + traseira) / 2 + this.meio;
    this.alcance = Math.hypot(f.comprimento / 2, f.largura / 2 + 0.17);
    this.espelhos = retrovisoresPadrao(f).map((e) => poligono(caixaEspelho(e[0], e[2] + this.meio)));
    const pneu = (bitola: number, longe: number, z: number): P2[] => [1, -1].map((l) => [l * ((bitola + f.larguraPneu) / 2 + longe), z]);
    this.pneus = [...pneu(f.bitolaTraseira, LONGE_DA_GUIA.tras, 0), ...pneu(f.bitolaDianteira, LONGE_DA_GUIA.frente, f.entreEixos)];
    for (const o of objetos) {
      // o carro passa por cima e por baixo da laje: o pé-direito é garantido pelo desenho do lugar
      if (o.nome === 'laje') continue;
      for (const g of figurasDe(o)) {
        const chao = piso.altura(g.cx, g.cz);
        if (this.andares) {
          this.guardar(g);
          continue;
        }
        if (g.topo < chao + f.vaoLivre || g.base > chao + f.altura + 0.1) continue;
        this.guardar(g);
      }
    }
  }

  private guardar(g: Figura): void {
    const xs = g.pontos.map((p) => p[0]);
    const zs = g.pontos.map((p) => p[1]);
    const c = (v: number) => Math.floor(v / CELULA);
    const m = g.raio + this.alcance + 0.6;
    for (let i = c(Math.min(...xs) - m); i <= c(Math.max(...xs) + m); i++) {
      for (let j = c(Math.min(...zs) - m); j <= c(Math.max(...zs) + m); j++) {
        const chave = (i + 500) * 1000 + j + 500;
        const l = this.grade.get(chave);
        if (l) l.push(g);
        else this.grade.set(chave, [g]);
      }
    }
  }

  /** Contorno da ficha com `folga` para fora, no referencial do eixo traseiro. */
  private casco(folga: number): Poligono {
    let c = this.corpo.get(folga);
    if (!c) this.corpo.set(folga, (c = poligono(contorno(this.ficha, folga).map(([x, z]): P2 => [x, z + this.meio]))));
    return c;
  }

  /** O carro cabe nesta pose, com `folga` metros sobrando em volta e os pneus fora da guia? */
  livre(p: Pose, folga: number): boolean {
    const [s, c] = [Math.sin(p.rumo), Math.cos(p.rumo)];
    for (const [x, z] of this.pneus) if (!this.piso.rodavel(p.x + x * c + z * s, p.z - x * s + z * c, p.y)) return false;
    let [baixo, alto, atras, frente] = [-Infinity, Infinity, 0, 0];
    if (this.andares) {
      const e = this.ficha.entreEixos;
      atras = p.y ?? this.piso.altura(p.x, p.z);
      frente = this.piso.altura(p.x + e * s, p.z + e * c, atras + SUBIDA_POR_CARRO);
      [baixo, alto] = [Math.min(atras, frente) + this.ficha.vaoLivre, Math.max(atras, frente) + this.ficha.altura + 0.05];
    }
    const [mx, mz] = [p.x + this.centro * s, p.z + this.centro * c];
    const perto = this.grade.get((Math.floor(mx / CELULA) + 500) * 1000 + Math.floor(mz / CELULA) + 500);
    if (!perto) return true;
    const casco = this.casco(folga);
    for (const g of perto) {
      if (g.topo < baixo || g.base > alto) continue;
      if (Math.hypot(g.cx - mx, g.cz - mz) > g.alcance + this.alcance + folga) continue;
      if (atras !== frente && g.base > alto - Math.abs(frente - atras) && g.base > this.teto(g, p, s, c, atras, frente)) continue;
      if (encosta(casco, p, s, c, g, 0)) return false;
      if (g.topo < (this.andares ? baixo - this.ficha.vaoLivre : this.piso.altura(g.cx, g.cz)) + ESPELHO.baixo) continue;
      // espelho com espelho ou com parede: a folga vai no obstáculo
      for (const e of this.espelhos) if (encosta(e, p, s, c, g, folga * 0.6)) return false;
    }
    return true;
  }

  /** A altura do teto debaixo deste obstáculo: com o bico já no alto da rampa, a traseira ainda passa baixa sob a viga da boca. */
  private teto(g: Figura, p: Pose, s: number, c: number, atras: number, frente: number): number {
    const { altura, entreEixos, comprimento } = this.ficha;
    const [de, ate] = [this.centro - comprimento / 2, this.centro + comprimento / 2];
    const em = g.pontos.map((q) => (q[0] - p.x) * s + (q[1] - p.z) * c);
    const ponta = frente > atras ? Math.max(...em) + g.raio : Math.min(...em) - g.raio;
    return atras + ((frente - atras) * Math.min(ate, Math.max(de, ponta))) / entreEixos + altura + 0.05;
  }

  /** A mesma pose com a altura do piso, vindo de quem estava em `y`. */
  pousar<T extends Pose>(p: T, y: number | undefined): T {
    return this.andares ? { ...p, y: this.piso.altura(p.x, p.z, y) } : p;
  }

  /** Pousa um caminho inteiro, ponto a ponto. */
  pousarTodos<T extends Pose>(de: Pose, poses: readonly T[]): T[] {
    if (!this.andares) return [...poses];
    let y = de.y ?? this.piso.altura(de.x, de.z);
    return poses.map((p) => {
      const q = this.pousar(p, y);
      y = q.y!;
      return q;
    });
  }

  /** Um disco no chão está longe de tudo? Serve de guia grosseiro para a busca. */
  discoLivre(x: number, z: number, raio: number, y?: number): boolean {
    if (!this.piso.rodavel(x, z, y)) return false;
    const chao = this.andares ? (y ?? this.piso.altura(x, z)) : 0;
    const perto = this.grade.get((Math.floor(x / CELULA) + 500) * 1000 + Math.floor(z / CELULA) + 500);
    return !perto?.some((g) => {
      if (this.andares && (g.topo < chao + 0.3 || g.base > chao + 1.2)) return false;
      const [dx, dz] = [x - g.cx, z - g.cz];
      if (Math.hypot(dx, dz) > g.alcance + raio) return false;
      if (g.raio > 0) return true;
      return g.eixos.every((e, i) => {
        const [o, [de, ate]] = [x * e[0] + z * e[1], g.faixas[i]!];
        return de - o < raio && ate - o > -raio;
      });
    });
  }

  /** Menor distância até um obstáculo ao longo das poses, em passos de 5 mm; -1 se encosta. */
  folgaEm(poses: readonly Pose[], ate = 0.6): number {
    const cabe = (f: number) => poses.every((p) => this.livre(p, f));
    if (!cabe(0)) return -1;
    let [a, b] = [0, Math.round(ate / 0.005)];
    while (a < b) {
      const m = Math.ceil((a + b) / 2);
      if (cabe(m * 0.005)) a = m;
      else b = m - 1;
    }
    return a * 0.005;
  }
}

/** Teste do eixo separador entre um polígono do carro (na pose) e um obstáculo do mapa. */
function encosta({ pontos, eixos, faixas }: Poligono, p: Pose, s: number, c: number, g: Figura, inflar: number): boolean {
  const r = g.raio + inflar;
  // eixos do carro: leva o obstáculo para o referencial dele
  for (let i = 0; i < eixos.length; i++) {
    const [[ex, ez], [a0, a1]] = [eixos[i]!, faixas[i]!];
    const [wx, wz] = [ex * c + ez * s, ez * c - ex * s];
    const o = p.x * wx + p.z * wz;
    let [b0, b1] = [Infinity, -Infinity];
    for (const q of g.pontos) {
      const d = q[0] * wx + q[1] * wz - o;
      if (d < b0) b0 = d;
      if (d > b1) b1 = d;
    }
    if (b0 - r >= a1 || b1 + r <= a0) return false;
  }
  /** Nesta direção do mapa, em que o obstáculo vai de `b0` a `b1`, sobra ar entre os dois? */
  const separa = (wx: number, wz: number, b0: number, b1: number): boolean => {
    let [a0, a1] = [Infinity, -Infinity];
    const [lx, lz] = [wx * c - wz * s, wx * s + wz * c];
    const o = p.x * wx + p.z * wz;
    for (const q of pontos) {
      const d = q[0] * lx + q[1] * lz + o;
      if (d < a0) a0 = d;
      if (d > a1) a1 = d;
    }
    return b0 - r >= a1 || b1 + r <= a0;
  };
  for (let i = 0; i < g.eixos.length; i++) if (separa(g.eixos[i]![0], g.eixos[i]![1], g.faixas[i]![0], g.faixas[i]![1])) return false;
  if (g.raio > 0) {
    // círculo: falta a direção até a ponta mais perto do carro
    let [melhor, dx, dz] = [Infinity, 1, 0];
    for (const q of pontos) {
      const [x, z] = [p.x + q[0] * c + q[1] * s - g.cx, p.z - q[0] * s + q[1] * c - g.cz];
      const d = x * x + z * z;
      if (d < melhor) [melhor, dx, dz] = [d, x, z];
    }
    const t = Math.sqrt(melhor) || 1;
    const [x, z] = [dx / t, dz / t];
    // com raio, a figura é o ponto do meio
    if (separa(x, z, g.cx * x + g.cz * z, g.cx * x + g.cz * z)) return false;
  }
  return true;
}
