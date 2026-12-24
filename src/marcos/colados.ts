import { BufferAttribute, BufferGeometry, Group, type Material, Mesh } from 'three';
import type { Malha, P3 } from '../cenario/malha';
import type { Cor } from '../cenario/camadas';
import { SEMPRE } from '../noite/horarios';
import type { Recorte } from './letras';

export interface MateriaisColados {
  letras: Material;
  vitrine: Material;
  folha: Material;
  janelas: Material;
}

/** Lado do pedaço de cidade que vira uma malha só. */
const TRECHO = 100;
const TRECHO_LONGE = 240;

class Monte {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  cor: number[] = [];
  dados: number[] = [];
  idx: number[] = [];
}

/** O que não cabe no material único: letreiros, vitrines e folhagem. Usa a base em que a `Malha` está desenhando. */
export class Colados {
  /** Minuto do dia em que apagam as vitrines e os letreiros que entram daqui em diante. */
  apaga = SEMPRE;
  private readonly montes = { letras: new Map<string, Monte>(), vitrine: new Map<string, Monte>(), folha: new Map<string, Monte>(), janelas: new Map<string, Monte>() };

  /** O que `f` desenhar apaga neste minuto: a loja de um prédio tem a hora dela, e não a do prédio. */
  aberto<T>(ate: number, f: () => T): T {
    const antes = this.apaga;
    this.apaga = ate;
    const feito = f();
    this.apaga = antes;
    return feito;
  }

  private quadro(qual: keyof MateriaisColados, m: Malha, pontos: readonly [P3, P3, P3, P3], uvs: readonly (readonly [number, number])[], cor: Cor, dados: readonly number[], normal?: P3): void {
    const no = pontos.map((p): P3 => {
      const [x, z] = m.noMapa(p[0], p[2]);
      return [x, p[1], z];
    });
    const [a, b, , d] = no as [P3, P3, P3, P3];
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n: P3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (normal) {
      const [[ox, oz], [nx, nz]] = [m.noMapa(0, 0), m.noMapa(normal[0], normal[2])];
      n = [nx - ox, normal[1], nz - oz];
    }
    const t = Math.hypot(...n);
    if (t < 1e-9) return;
    const lado = m.simples ? TRECHO_LONGE : TRECHO;
    const chave = `${Math.floor(a[0] / lado)}|${Math.floor(a[2] / lado)}`;
    let k = this.montes[qual].get(chave);
    if (!k) this.montes[qual].set(chave, (k = new Monte()));
    const base = k.pos.length / 3;
    no.forEach((p, i) => {
      k.pos.push(...p);
      k.nor.push(n[0] / t, n[1] / t, n[2] / t);
      k.uv.push(...uvs[i]!);
      k.cor.push(...cor);
      k.dados.push(...dados);
    });
    k.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Recorte da folha de letreiros esticado entre quatro pontos: embaixo à esquerda, embaixo à direita, em cima à direita, em cima à esquerda. */
  letraEm(m: Malha, r: Recorte, pontos: readonly [P3, P3, P3, P3], cor: Cor, brilho = 0): void {
    this.quadro('letras', m, pontos, [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]], cor, [brilho, this.apaga, 0, 0]);
  }

  letra(m: Malha, r: Recorte, x0: number, x1: number, y0: number, y1: number, z: number, cor: Cor, brilho = 0): void {
    this.letraEm(m, r, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], cor, brilho);
  }

  /** Vidro com a loja atrás. `sala` são as paredes laterais do interior e `piso` o chão dele. `aberto` tira o vidro: vão de oficina. */
  vitrine(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, interior: number, piso: number, sala: readonly [number, number], luz = 1, aberto = false): void {
    this.quadro('vitrine', m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[x0, y0 - piso], [x1, y0 - piso], [x1, y1 - piso], [x0, y1 - piso]], [luz, aberto ? 0 : 1, this.apaga], [interior, sala[0], sala[1], Math.abs(m.semente * 7) % 6]);
  }

  /**
   * Janelas de uma parede inteira num retângulo só: `colunas` por `andares`, tudo desenhado pelo material, com cortina, moldura, peitoril e,
   * de noite, umas acesas e outras não. `feitio`: 0 iguais, 1 com janela de banheiro no meio, 2 basculantes altas de fundo de loja. `friso` risca as lajes.
   */
  janelas(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, colunas: number, andares: number, feitio: 0 | 1 | 2, moldura: Cor, semente: number, friso = false): void {
    if (m.raioX) {
      // as mesmas medidas que o material usa ao pintar cada janela
      const [w, h] = [(x1 - x0) / colunas, (y1 - y0) / andares];
      for (let i = 0; i < colunas; i++) for (let k = 0; k < andares; k++) {
        const [l, a, base] = feitio === 2 ? [1.1, 0.7, 1.75] : feitio === 1 && (i + (Math.floor(semente * 977) % 511)) % 3 === 0 ? [0.7, 0.65, 1.6] : [1.5, 1.2, 1.05];
        const [meio, meia] = [x0 + w * (i + 0.5), Math.min(l, w - 0.5) / 2];
        if (meia > 0.2) m.abertura('chapada', meio - meia, meio + meia, y0 + k * h + base, y0 + k * h + base + a, 0);
      }
      return;
    }
    this.quadro('janelas', m, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 0], [colunas, 0], [colunas, andares], [0, andares]], moldura, [(x1 - x0) / colunas, (y1 - y0) / andares, feitio + (friso ? 4 : 0), Math.floor(semente * 977) % 511]);
  }

  /** Tufo de folhas: um dos quatro quadros da folha de plantas, com a luz de quem está na casca da copa. */
  tufo(m: Malha, pontos: readonly [P3, P3, P3, P3], quadro: 0 | 1 | 2 | 3, cor: Cor, normal: P3, /** Só o miolo do quadro, que não tem falha: lado e altura de 0 a 1. */ miolo: readonly [number, number] = [1, 1]): void {
    const [u, v] = [(quadro % 2) * 0.5 + 0.25, (quadro < 2 ? 0.5 : 0) + 0.25];
    const [a, b] = [miolo[0] / 4, miolo[1] / 4];
    this.quadro('folha', m, pontos, [[u - a, v - b], [u + a, v - b], [u + a, v + b], [u - a, v + b]], cor, [0, 0, 0, 0], normal);
  }

  montar(materiais: MateriaisColados): Group {
    const grupo = new Group();
    for (const qual of ['folha', 'janelas', 'vitrine', 'letras'] as const) {
      for (const k of this.montes[qual].values()) {
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(k.pos), 3));
        g.setAttribute('normal', new BufferAttribute(new Float32Array(k.nor), 3));
        g.setAttribute('uv', new BufferAttribute(new Float32Array(k.uv), 2));
        g.setAttribute('color', new BufferAttribute(new Float32Array(k.cor), 3));
        g.setAttribute('dados', new BufferAttribute(new Float32Array(k.dados), 4));
        g.setIndex(k.idx);
        const malha = new Mesh(g, materiais[qual]);
        malha.name = qual;
        malha.receiveShadow = true;
        malha.matrixAutoUpdate = false;
        malha.castShadow = qual === 'folha';
        if (qual === 'letras') malha.renderOrder = 2;
        if (qual === 'janelas') malha.renderOrder = 1;
        grupo.add(malha);
      }
      this.montes[qual].clear();
    }
    return grupo;
  }
}
