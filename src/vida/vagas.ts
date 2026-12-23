import { type Quat, rumoDe } from '../fisica/matematica';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import { encostados } from '../pessoas/mente/transito-perto';
import type { PecaVia } from '../real/formato';
import { COLADOS, type Parado, type Vaga, VAGA, naVaga, noPortao, vagasDaRua } from '../real/parados';
import { Pista } from '../real/vias';
import { type NaLinha, type P2, anguloEntre } from '../transito/linha';
import { type Bate, type Caixa, type Plano, caixaNoEixo, planejar } from '../transito/manobra';
import type { Motorista, Veiculo } from '../transito/motorista';
import { type RedeViaria, type Via, ateOnde } from '../transito/rede';

/** Um carro parado numa vaga: o ponto do chão é o do meio do entre-eixos. */
export interface CarroParado {
  ficha: string;
  cor: string;
  x: number;
  y: number;
  z: number;
  rot: Quat;
}

const MUDOU = 25;
/** De que distância de quem joga se guardam as vagas, em metros. */
const RAIO = 170;

/** Metros de rua que se usam, no máximo, do meio da vaga até estar todo na faixa. */
const SAI_EM = 10;

/** O eixo de trás de um carro parado. */
export const eixoDeTras = (c: Pick<CarroParado, 'x' | 'z' | 'rot'>, v: Veiculo): NaLinha => {
  const rumo = rumoDe(c.rot);
  return { x: c.x - (Math.sin(rumo) * v.entreEixos) / 2, z: c.z - (Math.cos(rumo) * v.entreEixos) / 2, rumo };
};

/** Quem cuida dos carros que o mapa deixou parados. */
export interface Parados {
  /** Este carro está mesmo na vaga, do jeito que o mapa o pôs. */
  ha(id: number): boolean;
  /** Ele deixa de ser um parado do mapa: vai para a rua. Devolve falso se não dá. */
  levar(id: number): boolean;
  devolver(id: number): void;
  /** Quem a cidade pôs mesmo nesta vaga: a conta da rua não sabe de quem veio pelo prédio da frente, nem de quem desceu da calçada porque ali há árvore. */
  parado?(id: number): Parado | null;
}

/**
 * Quem está em cada vaga da rua. A conta de partida é a do mapa, a mesma de quem desenha os carros parados; aqui fica
 * só o que a vida mudou: quem foi embora e quem chegou.
 */
export class Vagas {
  lista: readonly Vaga[] = [];
  /** Os carros do mapa que foram embora destas vagas. */
  readonly foram = new Set<number>();
  mapa: Parados = { ha: () => true, levar: () => true, devolver: () => undefined };
  /** O meio de cada vaga da lista. */
  private readonly meio = new Map<number, P2>();
  /** Os carros da rua que estão numa vaga agora, ou entrando nela. */
  readonly ocupantes = new Map<number, Motorista>();
  /** Alguém já vem vindo para ela. */
  readonly reservadas = new Set<number>();
  /** Entradas de lote: ali ninguém para. */
  entradas: readonly { x: number; z: number }[] = [];
  /** Coisas que estão na rua e o mapa não sabe: o carro do jogador, o que alguém empurrou. */
  soltos: () => readonly Forma2[] = () => [];
  private readonly daPeca = new WeakMap<PecaVia, { vagas: Vaga[]; portoes: Parado[] }>();
  /** Os carros parados na frente do próprio portão: não são vaga de ninguém, mas estão no caminho de quem manobra. */
  private portoes: readonly Parado[] = [];
  private olhou: { x: number; z: number; vias: readonly PecaVia[] | null } = { x: Infinity, z: 0, vias: null };
  private readonly porTrecho = new WeakMap<RedeViaria, Map<string, Via[]>>();

  constructor(readonly medidas: (ficha: string) => Veiculo) {}

  /** As vagas em volta de quem joga. */
  olhar(vias: readonly PecaVia[], x: number, z: number): void {
    if (vias === this.olhou.vias && Math.hypot(x - this.olhou.x, z - this.olhou.z) < MUDOU) return;
    this.olhou = { x, z, vias };
    const perto = vias.filter((v) => v.estacoes.some((e, i) => (i % 4 === 0 || i === v.estacoes.length - 1) && Math.hypot(e.x - x, e.z - z) < RAIO));
    this.meio.clear();
    const lista: Vaga[] = [];
    const portoes: Parado[] = [];
    for (const via of perto) {
      let l = this.daPeca.get(via);
      if (!l) this.daPeca.set(via, (l = { vagas: vagasDaRua(via), portoes: noPortao(via).map((q) => q.parado) }));
      portoes.push(...l.portoes);
      for (const v of l.vagas) {
        const p = this.ponto(v, 0, -1);
        if ([...this.meio.values()].some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < COLADOS)) continue;
        this.meio.set(v.id, p);
        lista.push(v);
      }
    }
    this.lista = lista;
    this.portoes = portoes;
  }

  em(v: Vaga): CarroParado | null {
    const daCidade = this.mapa.parado?.(v.id) ?? null;
    if (!v.parado) return daCidade;
    if (this.foram.has(v.id) || !this.mapa.ha(v.id)) return null;
    return daCidade && daCidade.jeito !== v.parado.jeito ? daCidade : v.parado;
  }

  /** Alguém da rua está nela, ou vindo. */
  tomada(id: number): boolean {
    return this.ocupantes.has(id) || this.reservadas.has(id);
  }

  /** O carro do mapa sai da vaga e vira um da rua. Devolve falso se alguém mexeu nele. */
  levar(v: Vaga): boolean {
    if (!this.mapa.levar(v.id)) return false;
    this.foram.add(v.id);
    return true;
  }

  devolver(id: number): void {
    this.foram.delete(id);
    this.mapa.devolver(id);
  }

  /** Um ponto da vaga: `ao` metros para a frente do carro parado nela e `fora` para o lado da calçada, a partir da guia. */
  ponto(v: Vaga, ao: number, fora: number): P2 {
    const p = new Pista(v.via);
    const [x, , z] = p.em(v.s + ao * v.sentido, v.lado * (v.via.g + fora));
    return [x, z];
  }

  /** Onde ficaria um carro destas medidas. */
  lugar(v: Vaga, medidas: Veiculo): ReturnType<typeof naVaga> {
    return naVaga(v, medidas.largura);
  }

  forma(c: CarroParado): Caixa {
    const v = this.medidas(c.ficha);
    return caixaNoEixo(v, eixoDeTras(c, v));
  }

  /** Os carros que o mapa deixou parados a menos de `raio` metros deste ponto, nas vagas e na frente dos portões. */
  formasPerto(x: number, z: number, raio: number): Caixa[] {
    const formas: Caixa[] = [];
    for (const v of this.lista) {
      const [a, b] = this.meio.get(v.id)!;
      const c = Math.hypot(a - x, b - z) < raio ? this.em(v) : null;
      if (c) formas.push(this.forma(c));
    }
    for (const c of this.portoes) if (Math.hypot(c.x - x, c.z - z) < raio && this.mapa.ha(c.id)) formas.push(this.forma(c));
    return formas;
  }

  livre(v: Vaga): boolean {
    if (this.em(v) || this.ocupantes.has(v.id) || !this.sossegada(v)) return false;
    const [x, z] = this.ponto(v, 0, -1);
    return this.entradas.every((e) => Math.hypot(e.x - x, e.z - z) > 6) && !this.soltos().some((f) => distancia(f, x, z).d < 2.2);
  }

  /** Quantas vagas há a menos de `raio` metros, e quantas têm carro. */
  contar(x: number, z: number, raio: number): { vagas: number; cheias: number } {
    let [vagas, cheias] = [0, 0];
    for (const v of this.lista) {
      const [px, pz] = [v.via.estacoes[0]!.x, v.via.estacoes[0]!.z];
      if (Math.hypot(px - x, pz - z) > raio) continue;
      vagas++;
      if (this.em(v) || this.ocupantes.has(v.id)) cheias++;
    }
    return { vagas, cheias };
  }

  /** As vagas em volta desta: as da mesma fila e as do outro lado da rua. */
  private aoLado(v: Vaga): Vaga[] {
    const [x, z] = this.ponto(v, 0, -1);
    return this.lista.filter((o) => {
      const [ox, oz] = this.meio.get(o.id)!;
      return o.id !== v.id && Math.hypot(ox - x, oz - z) < VAGA.comprimento * 2.5;
    });
  }

  /** Ninguém está de saída nem de chegada ali do lado: dois manobrando na mesma fila se trancam. */
  sossegada(v: Vaga): boolean {
    return !this.reservadas.has(v.id) && !this.aoLado(v).some((o) => this.reservadas.has(o.id));
  }

  /** Os carros parados em volta desta vaga. */
  vizinhos(v: Vaga): Caixa[] {
    const formas: Caixa[] = [];
    for (const o of this.aoLado(v)) {
      const [c, m] = [this.em(o), this.ocupantes.get(o.id)];
      if (c) formas.push(this.forma(c));
      if (m) formas.push(caixaNoEixo(m.veiculo, m.eixos()[1]));
    }
    const [x, z] = this.ponto(v, 0, -1);
    for (const c of this.portoes) if (Math.hypot(c.x - x, c.z - z) < VAGA.comprimento * 2.5 && this.mapa.ha(c.id)) formas.push(this.forma(c));
    return formas;
  }

  /** O que um carro que manobra nesta vaga não pode encostar: os vizinhos, a guia e o que estiver solto por ali. */
  estorva(v: Vaga): Bate {
    const formas: Forma2[] = this.vizinhos(v);
    const [x, z] = this.ponto(v, 0, 0);
    for (const f of this.soltos()) if (Math.hypot(f.x - x, f.z - z) < 20) formas.push(f);
    const p = new Pista(v.via);
    // a guia, em pedaços que acompanham a curva da rua: um palmo de lataria pode passar por cima dela
    const guia = [-9, -3, 3, 9].map((d): Forma2 => {
      const [a, b] = [p.em(v.s + d - 3, v.lado * (v.via.g + 0.65)), p.em(v.s + d + 3, v.lado * (v.via.g + 0.65))];
      return { tipo: 'caixa', x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, rumo: Math.atan2(b[0] - a[0], b[2] - a[2]), hx: 0.5, hz: 3.05 };
    });
    return (c) => formas.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 7 && encostados(c, f, 0.1)) || guia.some((f) => encostados(c, f, 0));
  }

  /** A faixa de carro que passa ao lado desta vaga, no sentido em que o carro dela olha. */
  faixa(v: Vaga, rede: RedeViaria): Via | null {
    let por = this.porTrecho.get(rede);
    if (!por) {
      this.porTrecho.set(rede, (por = new Map()));
      for (const via of rede.vias.values()) {
        if (via.passa) continue;
        const t = via.id.slice(0, via.id.indexOf(':'));
        (por.get(t) ?? por.set(t, []).get(t)!).push(via);
      }
    }
    const [x, z] = this.ponto(v, 0, -1);
    const [fx, fz] = this.ponto(v, 1, -1);
    const rumo = Math.atan2(fx - x, fz - z);
    let [melhor, menor]: [Via | null, number] = [null, 4.6];
    for (const via of por.get(String(v.via.trecho)) ?? []) {
      const { s, longe } = via.linha.achar(x, z);
      if (longe < 0.8 || longe > menor || s < 0.5 || s > ateOnde(via) - (via.retorno ? SAI_EM : 0.5) || Math.abs(anguloEntre(via.linha.em(s).rumo, rumo)) > 0.4) continue;
      [melhor, menor] = [via, longe];
    }
    return melhor;
  }

  /** Como um carro destas medidas entra nesta vaga, vindo pela rua. */
  chegar(v: Vaga, medidas: Veiculo, rede: RedeViaria): { via: Via; plano: Plano } | null {
    const via = this.faixa(v, rede);
    const plano = via && planejar(medidas, eixoDeTras(this.lugar(v, medidas), medidas), via, this.estorva(v));
    return plano && { via: via!, plano };
  }

  /** Como o carro parado nesta vaga, com o eixo de trás aqui, sai dela. */
  partir(v: Vaga, medidas: Veiculo, tras: NaLinha, rede: RedeViaria): { via: Via; plano: Plano } | null {
    const via = this.faixa(v, rede);
    const plano = via && planejar(medidas, tras, via, this.estorva(v), true);
    return plano && { via: via!, plano };
  }
}
