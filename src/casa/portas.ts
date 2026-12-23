import type { Objeto } from '../mapa/objetos';
import { FOLHA, type Folha, aoLongo } from './obra';

/** Quanto uma folha gira ao abrir, em radianos, e quanto leva para abrir de todo, em segundos. */
const [GIRO, LEVA] = [1.52, 0.55];
/** De quão perto se alcança o puxador, em metros, contados do meio da folha. */
export const ALCANCE_DA_PORTA = 1.45;
/** Folga (m) para uma folha aberta não contar como encostada na parede em que se prende. */
const RENTE = 0.09;

const suave = (t: number) => t * t * (3 - 2 * t);

/** Uma folha que abre e fecha com a mão, nas coordenadas do lote. A de madeira gira, e a de vidro corre. */
export class Porta {
  /** De 0, fechada, a 1. */
  a = 0;
  quer: 0 | 1 = 0;
  /** Fechada, ela segura quem anda; aberta ou em movimento, dá passagem. */
  readonly corpo: Objeto;
  /** De que lado fica a dobradiça: 0 é o começo da folha. */
  readonly presa: 0 | 1;
  /** Para onde ela gira agora: 1 é para o outro eixo crescente. */
  private vai: 1 | -1 = 1;
  /** Para que lados ela abre sem bater em parede nem em móvel. */
  private readonly cabe: { mais: boolean; menos: boolean };

  constructor(readonly folha: Folha, corpos: readonly Objeto[]) {
    const { emX, s0, s1, y, alto, meio, tipo } = folha;
    this.corpo = aoLongo(tipo === 'portinha' ? 'grade' : 'parede', emX, s0, s1, y, y + alto, meio - FOLHA / 2, meio + FOLHA / 2, true);
    const l = s1 - s0;
    const livre = (presa: 0 | 1, lado: 1 | -1): boolean => {
      const s = presa ? s1 : s0;
      const dentro = presa ? -1 : 1;
      const [a0, a1] = [s + dentro * RENTE, s + dentro * (RENTE + 0.05)].sort((a, b) => a - b) as [number, number];
      const [b0, b1] = lado > 0 ? [meio + 0.16, meio + l - 0.04] : [meio - l + 0.04, meio - 0.16];
      return !corpos.some(({ forma, pos }) => {
        if (forma.tipo !== 'caixa') return false;
        const [mx, my, mz] = forma.meia;
        if (Math.abs(pos[1] - y - alto / 2) > my + alto / 2 - 0.1) return false;
        const [p, q, mp, mq] = emX ? [pos[0], pos[2], mx, mz] : [pos[2], pos[0], mz, mx];
        return p + mp > a0 && p - mp < a1 && q + mq > b0 && q - mq < b1;
      });
    };
    const lados = ([0, 1] as const).map((presa) => ({ presa, mais: livre(presa, 1), menos: livre(presa, -1) }));
    // a dobradiça fica do lado em que a folha aberta sai do caminho
    const [p, q] = lados as [(typeof lados)[0], (typeof lados)[0]];
    const melhor = Number(q.mais) + Number(q.menos) > Number(p.mais) + Number(p.menos) ? q : p;
    this.presa = tipo === 'correr' ? 0 : melhor.presa;
    this.cabe = melhor;
  }

  /** O meio do vão. */
  get meio(): [x: number, y: number, z: number] {
    const { emX, s0, s1, y, meio } = this.folha;
    const s = (s0 + s1) / 2;
    return emX ? [s, y, meio] : [meio, y, s];
  }

  get aberta(): boolean {
    return this.quer === 1;
  }

  /** Quem está em (x, z) mexe no puxador: ela abre para longe dele, se couber. */
  mexer(x: number, z: number): void {
    this.quer = this.quer ? 0 : 1;
    if (!this.quer || this.a > 0) return;
    const { emX, meio } = this.folha;
    const longe: 1 | -1 = (emX ? z : x) > meio ? -1 : 1;
    const { mais, menos } = this.cabe;
    this.vai = (longe > 0 ? mais : menos) || !(longe > 0 ? menos : mais) ? longe : ((-longe) as 1 | -1);
  }

  /** Devolve se ela acabou de encostar no batente. `gente` é quem está no vão, e então ela não fecha. */
  passo(dt: number, gente: boolean): boolean {
    if (this.a === this.quer) return false;
    if (!this.quer && gente) {
      this.quer = 1;
      return false;
    }
    this.a = this.quer ? Math.min(1, this.a + dt / LEVA) : Math.max(0, this.a - dt / LEVA);
    return this.a === 0;
  }

  fechar(): void {
    this.a = this.quer = 0;
  }

  /** Onde fica a dobradiça (ou a ponta da folha que corre) e o giro em torno dela, no lote. */
  get pose(): { x: number; y: number; z: number; giro: number } {
    const { tipo, emX, s0, s1, y, meio } = this.folha;
    const t = suave(this.a);
    // com o x da folha para x ou para z crescente; presa do outro lado, vira ao contrário
    const reta = (emX ? 0 : -Math.PI / 2) + (this.presa ? Math.PI : 0);
    const s = this.presa ? s1 : s0;
    if (tipo === 'correr') return { ...(emX ? { x: s - t * (s1 - s0 - 0.05), z: meio } : { x: meio, z: s - t * (s1 - s0 - 0.05) }), y, giro: reta };
    // girar para a esquerda leva a ponta para o outro eixo decrescente quando a folha corre para x crescente
    const paraMenos = (emX ? 1 : -1) * (this.presa ? -1 : 1);
    return { ...(emX ? { x: s, z: meio } : { x: meio, z: s }), y, giro: reta - this.vai * paraMenos * t * GIRO };
  }

  /** Está no vão, ou onde a folha vai passar ao fechar. */
  noVao(x: number, z: number, y: number, raio = 0.3): boolean {
    const f = this.folha;
    if (Math.abs(y - f.y) > 1) return false;
    const [s, t] = f.emX ? [x, z] : [z, x];
    return s > f.s0 - raio && s < f.s1 + raio && Math.abs(t - f.meio) < raio + 0.1;
  }
}

/** A porta em que se põe a mão: a mais perto que esteja na frente dos olhos, neste andar. `olha` é o rumo do olhar, no lote. */
export function portaPerto(portas: readonly Porta[], x: number, y: number, z: number, olha: number): { porta: Porta; longe: number } | null {
  let melhor: { porta: Porta; longe: number; nota: number } | null = null;
  const [ox, oz] = [Math.sin(olha), Math.cos(olha)];
  for (const porta of portas) {
    const [px, py, pz] = porta.meio;
    if (Math.abs(py - y) > 0.9) continue;
    const longe = Math.hypot(px - x, pz - z);
    if (longe > ALCANCE_DA_PORTA) continue;
    const frente = longe > 0.3 ? ((px - x) * ox + (pz - z) * oz) / longe : 1;
    if (frente < 0.25) continue;
    const nota = longe - frente * 0.5;
    if (!melhor || nota < melhor.nota) melhor = { porta, longe, nota };
  }
  return melhor;
}
