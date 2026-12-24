import type { Pe } from '../cenario/rua/postes';
import { type PontoDaRua, pontoDaRua } from '../transito/ponto-da-rua';
import type { Bloco, PecaVia } from './formato';
import { ALTURA_CALCADA, RAMPA_REBAIXO, type Quadro, altoDe, foraDe } from './perfil';
import { Pista } from './vias';

/** Distância entre postes. */
export const VAO = 32;
/** Rua de bairro ou de centro, com vida na calçada. */
const TEM_CALCADA = (via: PecaVia) => via.tipo !== 'servico' && via.tipo !== 'rodovia';

export function semente(...ns: number[]): number {
  let h = 2166136261;
  for (const n of ns) h = Math.imul(h ^ (Math.round(n) + 0x9e37), 16777619) ^ (h >>> 15);
  return h >>> 0;
}
/** Número que é o mesmo na rua inteira. */
export const daRua = (via: PecaVia): number => (via.nome ? [...via.nome].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) : semente(via.trecho));

/** Altura da calçada acima do eixo, a `fora` metros dele, longe de guia rebaixada. */
function altoDaCalcada(g: number, calcada: number, fora: number): number {
  const [xs, ys] = [foraDe(g, calcada), altoDe(g, calcada, 0)];
  let i = 4;
  while (i < 6 && xs[i + 1]! < fora) i++;
  return ys[i]! + ((ys[i + 1]! - ys[i]!) * (fora - xs[i]!)) / (xs[i + 1]! - xs[i]!);
}

interface Pedaco {
  trecho: number;
  g: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  l2: number;
}

/** O asfalto de todas as ruas em volta, em pedaços retos. */
class Asfalto {
  private readonly pedacos: Pedaco[] = [];

  constructor(vias: readonly PecaVia[]) {
    for (const v of vias) for (let i = 1; i < v.estacoes.length; i++) {
      const [a, b] = [v.estacoes[i - 1]!, v.estacoes[i]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      this.pedacos.push({ trecho: v.trecho, g: v.g, x: a.x, y: a.y, z: a.z, dx, dy: b.y - a.y, dz, l2: dx * dx + dz * dz || 1 });
    }
  }

  /** A rua mais perto deste ponto, fora a `trecho`: quanto falta até a guia dela (na avenida de duas pistas a calçada de uma cai na outra), a altura do eixo ali e quanto ela corre de través, de 0 (paralela à frente das casas) a 1. */
  ate({ x, z, dx, dz }: Pe, trecho: number): { falta: number; trecho: number; y: number; traves: number } {
    let perto = { falta: Infinity, trecho: -1, y: 0, traves: 1 };
    for (const p of this.pedacos) {
      if (p.trecho === trecho) continue;
      const f = Math.min(1, Math.max(0, ((x - p.x) * p.dx + (z - p.z) * p.dz) / p.l2));
      const falta = Math.sqrt((x - p.x - p.dx * f) ** 2 + (z - p.z - p.dz * f) ** 2) - p.g;
      if (falta < perto.falta) perto = { falta, trecho: p.trecho, y: p.y + p.dy * f, traves: Math.abs(p.dx * dx + p.dz * dz) / Math.sqrt(p.l2) };
    }
    return perto;
  }
}

/** Uma peça com a frente de um lote reservado, em que quem põe portão, muro e calçada é a construção dele. */
type ComReserva = PecaVia & { livres?: readonly { s0: number; s1: number; lado: 1 | -1 }[] };

/** Um trecho de rua, de cruzamento a cruzamento, com as peças dele que se conhecem daqui. */
export class Trecho {
  readonly pecas: { pista: Pista; bloco: Bloco }[] = [];
  private lista: { s: number; pe: Pe; ordem: number }[] | null = null;
  private paradas: PontoDaRua[] | null = null;

  constructor(readonly id: number, private readonly asfalto: Asfalto) {}

  juntar(via: PecaVia, bloco: Bloco): void {
    this.pecas.push({ pista: new Pista(via), bloco });
    this.pecas.sort((a, b) => a.pista.s0 - b.pista.s0);
    this.paradas = null;
  }

  /** A peça em que `s` cai: a última que já começou. */
  peca(s: number): { pista: Pista; bloco: Bloco } | null {
    let p = this.pecas[0]!;
    for (const q of this.pecas) if (q.pista.s0 <= s) p = q;
    return s > p.pista.s0 - 0.1 && s < p.pista.s1 + 0.1 ? p : null;
  }

  calcada(s: number, lado: 1 | -1): number {
    return this.peca(s)?.pista.via.calcada[lado > 0 ? 0 : 1] ?? 0;
  }

  /** As frentes de lote reservado deste lado. */
  reservas(lado: 1 | -1): { s0: number; s1: number }[] {
    return this.pecas.flatMap(({ pista }) => ((pista.via as ComReserva).livres ?? []).filter((q) => q.lado === lado));
  }

  /** Onde o ônibus encosta: o trânsito põe ali a placa e o abrigo, e a guia fica livre. */
  private pontos(): readonly PontoDaRua[] {
    return (this.paradas ??= this.pecas.flatMap(({ pista }) => pontoDaRua(pista.via) ?? []));
  }

  /** Longe `folga` da rampa de qualquer guia rebaixada, `esquina` do cruzamento fora das frentes reservadas e do ponto de ônibus. */
  livre(s: number, lado: 1 | -1, folga: number, esquina: number): boolean {
    if (!this.peca(s) || this.reservas(lado).some((q) => s > q.s0 - folga - 0.5 && s < q.s1 + folga + 0.5)) return false;
    const [a, b] = [this.pecas[0]!.pista, this.pecas.at(-1)!.pista];
    if (s < a.s0 + (a.via.pontas[0].cruzamento ? esquina : 0) || s > b.s1 - (b.via.pontas[1].cruzamento ? esquina : 0)) return false;
    if (lado < 0 && this.pontos().some((q) => s > q.de - folga && s < q.ate + folga)) return false;
    return this.pecas.every(({ pista }) => pista.via.rebaixos.every((r) => r.lado !== lado || Math.abs(s - r.s) > r.largura / 2 + RAMPA_REBAIXO + folga));
  }

  /** Se cabe alguém ali sem invadir a pista de outra rua. */
  solto(pe: Pe): boolean {
    return this.asfalto.ate(pe, this.id).falta > 0.55;
  }

  /** O canteiro entre esta pista e a outra da mesma avenida: a largura de guia a guia e a altura da beirada de lá. Só a de número menor responde, para não contar duas vezes. `torto` é até quanto uma pista pode abrir da outra. */
  canteiroCentral(s: number, lado: 1 | -1, torto = 0.2): { largura: number; y: number; traves: number } | null {
    const calcada = this.calcada(s, lado);
    if (calcada < 0.3 || calcada > 1.2) return null;
    const { falta, trecho, y, traves } = this.asfalto.ate(this.pe(s, lado, calcada), this.id);
    return falta > 0 && falta < 4 && traves < torto && this.id < trecho ? { largura: calcada + falta, y: y + ALTURA_CALCADA, traves } : null;
  }

  /** O pé de alguma coisa a `dentro` metros da guia, com (dx, dz) para as casas. */
  pe(s: number, lado: 1 | -1, dentro: number): Pe {
    const { pista } = this.peca(s)!;
    const q = pista.quadro(s);
    const l = Math.hypot(q.nx, q.nz) * lado;
    const fora = pista.via.g + dentro;
    return { x: q.x + q.nx * lado * fora, y: q.y + altoDaCalcada(pista.via.g, this.calcada(s, lado), fora), z: q.z + q.nz * lado * fora, dx: q.nx / l, dz: q.nz / l };
  }

  /** De que lado vai a fiação: a rua inteira o mesmo, em relação ao mapa, para a linha não atravessar a cada quadra. */
  ladoDaFiacao(s: number): 1 | -1 {
    const { pista } = this.peca(s)!;
    const q: Quadro = pista.quadro(s);
    const lado = (q.nx * 0.26 - q.nz * 0.97 > 0) === (daRua(pista.via) % 2 === 0) ? 1 : -1;
    return this.calcada(s, lado) >= 1 ? lado : (-lado as 1 | -1);
  }

  /** Os postes conhecidos, em ordem. Perto de entrada de garagem ou de frente reservada, o poste anda até sair dela. */
  postes(): readonly { s: number; pe: Pe; ordem: number }[] {
    if (this.lista) return this.lista;
    const lista: { s: number; pe: Pe; ordem: number }[] = [];
    const [ini, fim] = [this.pecas[0]!.pista.s0, this.pecas.at(-1)!.pista.s1];
    const por = (meio: number, ordem: number) => {
      for (let k = 0; k < 25; k++) {
        const d = Math.ceil(k / 2) * (k % 2 ? -1.5 : 1.5);
        const s = meio + d;
        // só anda muito para fugir de uma frente larga, e nunca encosta no poste de trás
        if (!this.peca(s) || (Math.abs(d) > 6 && s - (lista.at(-1)?.s ?? -Infinity) < 12)) continue;
        const lado = this.ladoDaFiacao(s);
        if (this.calcada(s, lado) < 1 || !this.livre(s, lado, 0.3, 3.5)) continue;
        const pe = this.pe(s, lado, 0.4);
        if (!this.solto(pe)) continue;
        lista.push({ s, pe, ordem });
        return;
      }
    };
    let i = Math.max(0, Math.ceil((ini - 13) / VAO));
    for (; 13 + i * VAO < fim - 3.5; i++) por(13 + i * VAO, i);
    // sobrou quadra depois do último: mais um na esquina
    if (this.pecas.at(-1)!.pista.via.pontas[1].cruzamento && fim - 4 - (lista.at(-1)?.s ?? ini) > 15) por(fim - 4, i);
    return (this.lista = lista);
  }
}

/** Os trechos com calçada que aparecem nestes blocos. */
export function trechosDe(blocos: readonly Bloco[]): Map<number, Trecho> {
  const trechos = new Map<number, Trecho>();
  const asfalto = new Asfalto(blocos.flatMap((b) => b.vias));
  for (const b of blocos) for (const via of b.vias) {
    if (!TEM_CALCADA(via)) continue;
    let t = trechos.get(via.trecho);
    if (!t) trechos.set(via.trecho, (t = new Trecho(via.trecho, asfalto)));
    t.juntar(via, b);
  }
  return trechos;
}
