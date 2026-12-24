import { type Quat, type V3, sub, tamanho, vezes } from '../src/fisica/matematica';
import type { Caminhante } from '../src/fisica/caminhante';
import { Andante, type ComandoAPe } from '../src/pessoas/andante';
import { diferenca } from '../src/junto/corpo-do-amigo';
import { Animador, type Corpo, girarV } from '../src/pessoas/anim/animador';
import type { Jeito } from '../src/pessoas/anim/jeitos';
import { UNIFORMES } from '../src/pessoas/aparencia';
import { criarEsqueleto } from '../src/pessoas/esqueleto';

/** Mede o andar do personagem em Node, sem física nem tela: quem manda é a tecla, o chão é uma conta. */

const DT = 1 / 60;
const GRAU = 180 / Math.PI;
const LADOS = ['E', 'D'] as const;

export interface Pe {
  noChao: boolean;
  /** Joelho dobrado, em graus. */
  joelho: number;
  /** Ponta para baixo, em graus. */
  inclina: number;
  /** Do calcanhar e da bola do pé ao piso debaixo deles, em metros. */
  calcanhar: number;
  bola: number;
}

export interface Quadro {
  t: number;
  v: number;
  /** Altura do quadril acima do piso. */
  quadril: number;
  /** Tronco para a frente, em graus. */
  tronco: number;
  /** Aceleração do quadril, em m/s²: um tranco passa de 200. */
  tranco: number;
  /** A maior mudança de giro de um osso, de um quadro para o outro, em rad/s: um membro que pula de lugar passa de 40. */
  estalo: number;
  pes: Record<'E' | 'D', Pe>;
}

export interface Medida {
  quadros: Quadro[];
  /** Quanto o pé andou no chão em cada apoio, em metros. */
  escorregou: number[];
  andou: number;
}

interface Antes {
  pes: Record<'E' | 'D', { calcanhar: V3; bola: V3; noChao: boolean }>;
  quadril: V3;
  v: V3 | null;
  ossos: Quat[];
  giros: V3[] | null;
}

const OSSOS = ['quadril', 'peito', 'cabeca', 'coxaE', 'canelaE', 'peE', 'coxaD', 'canelaD', 'peD', 'bracoE', 'antebracoE', 'bracoD', 'antebracoD'] as const;

const inclinacao = (q: Quat): number => Math.asin(-girarV(q, [0, 0, 1])[1]) * GRAU;
const angulo = (a: V3, b: V3, c: V3): number => {
  const [u, v] = [[0, 1, 2].map((i) => b[i]! - a[i]!), [0, 1, 2].map((i) => c[i]! - b[i]!)];
  return Math.acos(Math.min(1, u.reduce((s, x, i) => s + x * v[i]!, 0) / Math.hypot(...u) / Math.hypot(...v))) * GRAU;
};

/** Faz o que `roteiro` manda por estes segundos. `ritmo` é a tecla apertada pela metade: 1 é o passo inteiro. `pela` troca o corpo que anda pelo que chega à tela do amigo. */
export function andar(roteiro: (t: number) => Partial<ComandoAPe>, segundos: number, piso: (z: number) => number = () => 0, pela: (c: Corpo, t: number) => Corpo = (c) => c, jeito?: Jeito): Medida {
  const aparencia = UNIFORMES.manobrista;
  const e = criarEsqueleto(aparencia);
  const { tornozelo, k } = e.medidas;
  const animador = new Animador(e, aparencia, 41, (_x, z) => piso(z), jeito);
  const pos: [number, number, number] = [0, piso(0), 0];
  const corpo = {
    pos, quer: { vx: 0, vz: 0 }, anda: { vx: 0, vz: 0 },
    avancar(dt: number) {
      this.anda = { ...this.quer };
      pos[0] += this.quer.vx * dt;
      pos[2] += this.quer.vz * dt;
      pos[1] = Math.max(piso(pos[2] - 0.12), piso(pos[2]), piso(pos[2] + 0.12));
    },
  };
  const andante = new Andante(corpo as unknown as Caminhante);
  animador.colocar(andante.corpo);
  const r: Medida = { quadros: [], escorregou: [], andou: 0 };
  const apoio = { E: 0, D: 0 };
  let antes: Antes | null = null;
  for (let t = 0; t < segundos; t += DT) {
    andante.mandar(DT, { frente: 0, lado: 0, correr: false, ...roteiro(t) }, 0, []);
    animador.atualizar(DT, pela(andante.corpo, t));
    r.andou += andante.rapidez * DT;
    const { armacao: a, passos } = animador;
    const agora = {} as Antes['pes'];
    const pes = {} as Quadro['pes'];
    LADOS.forEach((l, i) => {
      const [p, q] = [a.onde(`pe${l}`), a.virado(`pe${l}`)];
      const sola = (frente: number): V3 => girarV(q, [0, -tornozelo, frente * k]).map((x, j) => x + p[j]!) as unknown as V3;
      const s = (agora[l] = { calcanhar: sola(-0.07), bola: sola(0.118), noChao: !passos.pes[i]!.noAr });
      pes[l] = {
        noChao: s.noChao, joelho: angulo(a.onde(`coxa${l}`), a.onde(`canela${l}`), p), inclina: inclinacao(q),
        calcanhar: s.calcanhar[1] - piso(s.calcanhar[2]), bola: s.bola[1] - piso(s.bola[2]),
      };
      if (antes?.pes[l].noChao && s.noChao) {
        const parte = pes[l].bola < pes[l].calcanhar + 0.002 ? 'bola' : 'calcanhar';
        apoio[l] += Math.hypot(s[parte][0] - antes.pes[l][parte][0], s[parte][2] - antes.pes[l][parte][2]);
      } else if (antes?.pes[l].noChao) {
        r.escorregou.push(apoio[l]);
        apoio[l] = 0;
      }
    });
    const q = a.onde('quadril');
    const v: V3 | null = antes && ([0, 1, 2].map((j) => (q[j]! - antes!.quadril[j]!) / DT) as unknown as V3);
    const tranco = v && antes?.v ? Math.hypot(...[0, 1, 2].map((j) => v[j]! - antes!.v![j]!)) / DT : 0;
    const ossos = OSSOS.map((o) => [...a.virado(o)] as unknown as Quat);
    const giros: V3[] | null = antes && ossos.map((o, i) => vezes(diferenca(antes!.ossos[i]!, o), 1 / DT));
    const estalo = giros && antes?.giros ? Math.max(...giros.map((w, i) => tamanho(sub(w, antes!.giros![i]!)))) : 0;
    r.quadros.push({ t, v: andante.rapidez, quadril: q[1] - pos[1], tronco: Math.atan2(girarV(a.virado('peito'), [0, 1, 0])[2], girarV(a.virado('peito'), [0, 1, 0])[1]) * GRAU, tranco, estalo, pes });
    antes = { pes: agora, quadril: q, v, ossos, giros };
  }
  return r;
}
