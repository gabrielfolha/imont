import { Monte } from '../planejador/monte';
import type { Cruzamento, PecaVia } from '../real/formato';
import { VAGA, ladosCheios, paraNaRua } from '../real/parados';

/*
 * A malha de ruas como caminho: por onde dá para ir respeitando a mão, quanto falta e onde encostar.
 * Lê as mesmas peças e cruzamentos da cidade real (`cidade.vias` e `cidade.cruzamentos`) e não sabe de tela nem de física.
 */

/** Um lugar numa rua: a peça, quanto já se andou nela e o lado. */
export interface NaRua {
  peca: number;
  /** Metros desde a primeira estação da peça. */
  s: number;
  /** Metros do eixo, positivo para a esquerda de quem segue as estações. */
  fora: number;
}

/** Andar por uma peça no sentido das estações (1) ou ao contrário (-1). */
type Sentido = 1 | -1;

export interface PontoRota {
  x: number;
  z: number;
  y: number;
  /** Metros desde o começo da rota. */
  m: number;
  /** Lugar aproximado na rua, para saber o limite. */
  peca: number;
}

export interface Rota {
  metros: number;
  /** Tempo de quem dirige na boa, com esquina e sinal. */
  segundos: number;
  pecas: readonly { peca: number; sentido: Sentido; de: number; ate: number }[];
}

interface Peca {
  via: PecaVia;
  s0: number;
  tamanho: number;
  /** A rua medida, em pedaços, se já chegou; `via` é ela inteira. */
  medida?: readonly PecaVia[];
  /** Estado seguinte de cada sentido: peças em que se pode entrar no fim dela. */
  sai: Record<Sentido, Saida[]>;
  /** As que só servem a quem anda: saem de uma mão única, ou entram nela, na contramão. */
  contra: Record<Sentido, Saida[]>;
}

interface Saida {
  estado: number;
  custo: number;
}

/** Do meio do carro a quem está parado do lado dele, em metros. */
const DO_LADO = 1.3;
/** Velocidade de cruzeiro por tipo de via, em m/s. */
const RITMO = { rodovia: 15, avenida: 11, coletora: 10, rua: 9, servico: 5 } as const;
/** A pé, em m/s, e o máximo que uma esquina custa, em segundos: não há mão nem sinal que segure. */
const [ANDANDO, ESQUINA_A_PE] = [1.7, 3];
const chave = (x: number, z: number) => `${Math.round(x * 100)},${Math.round(z * 100)}`;
/** Lado do quadrado da grade, em metros, e o número do quadrado de um ponto. */
const CELULA = 40;
const celula = (x: number, z: number) => Math.floor(x / CELULA) * 4096 + Math.floor(z / CELULA) + 2048 * 4097;
const estadoDe = (peca: number, sentido: Sentido) => peca * 2 + (sentido > 0 ? 0 : 1);
const pecaDe = (estado: number): [number, Sentido] => [estado >> 1, estado & 1 ? -1 : 1];
const semSaida = () => ({ [1]: [], [-1]: [] }) as unknown as Peca['sai'];
const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** De um ângulo ao outro em volta de uma rotatória, no sentido em que se roda nela: sempre para a esquerda do rumo. */
const emVolta = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const suave = (t: number) => { const f = Math.min(1, Math.max(0, t)); return f * f * (3 - 2 * f); };

export class Ruas {
  readonly pecas: Peca[];
  readonly meio: { x: number; z: number };
  /** Peças do maior pedaço em que de qualquer rua se chega em qualquer outra. */
  readonly ligadas: ReadonlySet<number>;
  private readonly grade = new Map<number, number[]>();
  /** A rotatória em que se cai no fim de cada peça, por estado. */
  private readonly redondas = new Map<number, Cruzamento>();

  constructor(vias: readonly PecaVia[], readonly cruzamentos: readonly Cruzamento[]) {
    this.pecas = vias.map((via) => ({ via, s0: via.estacoes[0]!.s, tamanho: via.estacoes.at(-1)!.s - via.estacoes[0]!.s, sai: semSaida(), contra: semSaida() }));
    this.ligar();
    this.ligadas = this.maiorPedaco();
    this.pecas.forEach((p, i) => {
      let antes = -1;
      for (const { x, z } of p.via.estacoes) {
        if (celula(x, z) === antes) continue;
        antes = celula(x, z);
        this.naGrade(x, z, i);
      }
    });
    // a cidade inteira é medida a partir do centro; um pedaço dela, do meio que ele tem
    const e = this.pecas.map((p) => p.via.estacoes[0]!);
    this.meio = this.perto(0, 0) ? { x: 0, z: 0 } : { x: e.reduce((s, v) => s + v.x, 0) / (e.length || 1), z: e.reduce((s, v) => s + v.z, 0) / (e.length || 1) };
  }

  /** Troca a forma aproximada de uma rua pela medida, com os pedaços na ordem. As ligações são as mesmas. */
  afinar(peca: number, medida: readonly PecaVia[]): void {
    const p = this.pecas[peca]!;
    const [a, b] = [medida[0]!, medida.at(-1)!];
    p.via = {
      ...a, estacoes: medida.flatMap((v, k) => (k ? v.estacoes.slice(1) : v.estacoes)), pontas: [a.pontas[0], b.pontas[1]],
      rebaixos: medida.flatMap((v) => v.rebaixos), livres: medida.flatMap((v) => v.livres), defeitos: medida.flatMap((v) => v.defeitos),
    };
    p.medida = medida;
    p.s0 = a.estacoes[0]!.s;
    p.tamanho = b.estacoes.at(-1)!.s - p.s0;
  }

  private naGrade(x: number, z: number, i: number): void {
    for (const u of [-CELULA, 0, CELULA]) {
      for (const v of [-CELULA, 0, CELULA]) {
        const k = celula(x + u, z + v);
        const l = this.grade.get(k);
        if (!l) this.grade.set(k, [i]);
        else if (l.at(-1) !== i) l.push(i);
      }
    }
  }

  /** Liga cada fim de peça ao começo da seguinte: a emenda no meio do quarteirão ou os braços do cruzamento. */
  private ligar(): void {
    const pontas = new Map<string, { peca: number; comeco: boolean }[]>();
    this.pecas.forEach(({ via }, peca) => {
      for (const comeco of [true, false]) {
        const e = comeco ? via.estacoes[0]! : via.estacoes.at(-1)!;
        const l = pontas.get(chave(e.x, e.z));
        if (l) l.push({ peca, comeco });
        else pontas.set(chave(e.x, e.z), [{ peca, comeco }]);
      }
    });
    // quem chega pela ponta sai dela: começo da peça chega andando ao contrário, fim chega andando a favor
    const porSaida = (de: { peca: number; comeco: boolean }, para: { peca: number; comeco: boolean }, custo: number) => {
      const contramao = (de.comeco && this.via(de.peca).maoUnica) || (!para.comeco && this.via(para.peca).maoUnica);
      this.pecas[de.peca]![contramao ? 'contra' : 'sai'][de.comeco ? -1 : 1].push({ estado: estadoDe(para.peca, para.comeco ? 1 : -1), custo });
    };
    for (const l of pontas.values()) for (const a of l) for (const b of l) if (a !== b) porSaida(a, b, 0);
    for (const c of this.cruzamentos) {
      const bracos = c.bracos.flatMap((q) => (pontas.get(chave(q.estacao.x, q.estacao.z)) ?? []).map((p) => ({ p, fora: Math.atan2(q.estacao.x - c.x, q.estacao.z - c.z), d: Math.hypot(q.estacao.x - c.x, q.estacao.z - c.z) })));
      const roda = c.raio && (c.raio + c.ilha!) / 2;
      for (const a of bracos) {
        if (roda) this.redondas.set(estadoDe(a.p.peca, a.p.comeco ? -1 : 1), c);
        for (const b of bracos) {
          if (roda) {
            // dá a volta na ilha, e pode sair por onde entrou
            if (a !== b || !this.via(a.p.peca).maoUnica) porSaida(a.p, b.p, ((emVolta(b.fora - a.fora) || 2 * Math.PI) * roda) / 6 + 2);
            continue;
          }
          if (a === b) continue;
          const giro = Math.abs(volta(b.fora - (a.fora + Math.PI)));
          porSaida(a.p, b.p, (a.d + b.d) / 7 + giro * 1.6 + (c.semaforo ? 6 : 2));
        }
      }
    }
    // rua sem saída de mão dupla: dá a volta no fim
    this.pecas.forEach((p, i) => {
      if (p.via.maoUnica) return;
      for (const s of [1, -1] as const) if (p.sai[s].length === 0) p.sai[s].push({ estado: estadoDe(i, -s as Sentido), custo: 14 });
    });
  }

  /** Componentes fortemente conexas (Tarjan, sem recursão): fora da maior delas alguém ficaria preso na contramão ou na beira do mapa. */
  private maiorPedaco(): Set<number> {
    const n = this.pecas.length * 2;
    const ordem = new Int32Array(n).fill(-1);
    const baixo = new Int32Array(n);
    const naPilha = new Uint8Array(n);
    const pilha: number[] = [];
    let conta = 0;
    let melhor: number[] = [];
    const saidas = (e: number) => {
      const [p, s] = pecaDe(e);
      return this.pecas[p]!.via.maoUnica && s < 0 ? [] : this.pecas[p]!.sai[s];
    };
    for (let raiz = 0; raiz < n; raiz++) {
      if (ordem[raiz]! >= 0) continue;
      const chamadas: [estado: number, i: number][] = [[raiz, 0]];
      while (chamadas.length) {
        const topo = chamadas.at(-1)!;
        const [e, i] = topo;
        if (i === 0) {
          ordem[e] = baixo[e] = conta++;
          pilha.push(e);
          naPilha[e] = 1;
        }
        const l = saidas(e);
        if (i < l.length) {
          topo[1]++;
          const para = l[i]!.estado;
          if (ordem[para]! < 0) chamadas.push([para, 0]);
          else if (naPilha[para]) baixo[e] = Math.min(baixo[e]!, ordem[para]!);
          continue;
        }
        chamadas.pop();
        const pai = chamadas.at(-1);
        if (pai) baixo[pai[0]] = Math.min(baixo[pai[0]]!, baixo[e]!);
        if (baixo[e] !== ordem[e]) continue;
        const grupo: number[] = [];
        for (let v = -1; v !== e; ) {
          v = pilha.pop()!;
          naPilha[v] = 0;
          grupo.push(v);
        }
        if (grupo.length > melhor.length) melhor = grupo;
      }
    }
    return new Set(melhor.map((e) => e >> 1));
  }

  /** Eixo e rumo a `s` metros do começo da peça. */
  eixo(peca: number, s: number): { x: number; y: number; z: number; rumo: number } {
    const { via, s0 } = this.pecas[peca]!;
    const e = via.estacoes;
    let k = 1;
    while (k < e.length - 1 && e[k]!.s - s0 < s) k++;
    const [a, b] = [e[k - 1]!, e[k]!];
    const f = Math.min(1, Math.max(0, (s + s0 - a.s) / (b.s - a.s || 1)));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, rumo: a.rumo + volta(b.rumo - a.rumo) * f };
  }

  /** Ponto do mapa de um lugar na rua. */
  ponto({ peca, s, fora }: NaRua): { x: number; y: number; z: number } {
    const e = this.eixo(peca, s);
    return { x: e.x + Math.cos(e.rumo) * fora, y: e.y, z: e.z - Math.sin(e.rumo) * fora };
  }

  /** A rua mais perto do ponto, até 40 m, e a distância até o asfalto dela (0 em cima dele). */
  perto(x: number, z: number, vale: (peca: number) => boolean = () => true): (NaRua & { longe: number }) | null {
    let melhor: (NaRua & { longe: number }) | null = null;
    for (const i of this.grade.get(celula(x, z)) ?? []) {
      if (!vale(i)) continue;
      const { via, s0 } = this.pecas[i]!;
      const e = via.estacoes;
      for (let k = 1; k < e.length; k++) {
        const [a, b] = [e[k - 1]!, e[k]!];
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        const [px, pz] = [x - a.x - dx * f, z - a.z - dz * f];
        const d = Math.hypot(px, pz);
        const longe = Math.max(0, d - via.g);
        if (melhor && (longe > melhor.longe || (longe === melhor.longe && d >= Math.abs(melhor.fora)))) continue;
        melhor = { peca: i, s: a.s + (b.s - a.s) * f - s0, fora: px * dz - pz * dx >= 0 ? d : -d, longe };
      }
    }
    return melhor && melhor.longe <= 40 ? melhor : null;
  }

  via(peca: number): PecaVia {
    return this.pecas[peca]!.via;
  }

  nome(peca: number): string {
    return this.via(peca).nome || 'rua sem nome';
  }

  /** Subida no sentido das estações, em fração. */
  rampa(peca: number): number {
    const { via, tamanho } = this.pecas[peca]!;
    return tamanho > 0 ? (via.estacoes.at(-1)!.y - via.estacoes[0]!.y) / tamanho : 0;
  }

  /** O caminho mais rápido respeitando a mão. `sentido` é para onde o carro está virado na rua de partida, se importa. A pé não há mão, e o mais rápido é o mais curto. */
  rota(de: NaRua, ate: NaRua, sentido?: Sentido, aPe = false): Rota | null {
    const ritmo = (p: number) => (aPe ? ANDANDO : RITMO[this.via(p).tipo]);
    const saidasDe = ({ sai, contra }: Peca, s: Sentido): Saida[] => (aPe ? [...sai[s], ...contra[s]].map(({ estado, custo }) => ({ estado, custo: Math.min(custo, ESQUINA_A_PE) })) : sai[s]);
    const custo = new Float64Array(this.pecas.length * 2).fill(Infinity);
    const veio = new Int32Array(this.pecas.length * 2);
    const fila = new Monte();
    // o que falta, na melhor das hipóteses: em linha reta e na rua mais rápida. A busca vai para o lado do destino, e não para todos
    const alvo = this.eixo(ate.peca, ate.s);
    const restam = (e: number) => {
      // a pé a esquina custa menos que os metros dela: ali a conta em linha reta não vale
      if (aPe) return 0;
      const { x, z } = this.via(e >> 1).estacoes.at(e & 1 ? -1 : 0)!;
      return Math.hypot(x - alvo.x, z - alvo.z) / RITMO.rodovia;
    };
    const saidas: Sentido[] = aPe ? [1, -1] : this.via(de.peca).maoUnica ? [1] : sentido ? [sentido] : [1, -1];
    const falta = (p: number, s: Sentido, onde: number) => (s > 0 ? this.pecas[p]!.tamanho - onde : onde);
    // na mesma quadra e à frente: é só seguir
    let direto: Rota | null = null;
    for (const s of saidas) {
      const m = (ate.s - de.s) * s;
      if (de.peca === ate.peca && m >= 0) direto = { metros: m, segundos: m / ritmo(de.peca), pecas: [{ peca: de.peca, sentido: s, de: de.s, ate: ate.s }] };
    }
    if (direto) return direto;
    // o primeiro passo é sair da peça de partida; os outros estados são "no começo da peça, neste sentido"
    for (const s of saidas) {
      const base = falta(de.peca, s, de.s) / ritmo(de.peca);
      for (const q of saidasDe(this.pecas[de.peca]!, s)) {
        const c = base + q.custo;
        if (c >= custo[q.estado]!) continue;
        custo[q.estado] = c;
        veio[q.estado] = -1 - estadoDe(de.peca, s);
        fila.por(q.estado, c + restam(q.estado));
      }
    }
    let melhor: { estado: number; c: number } | null = null;
    const feito = new Uint8Array(custo.length);
    while (!fila.vazio) {
      const [e, estimado] = fila.tirar();
      if (melhor && estimado >= melhor.c) break;
      if (feito[e]) continue;
      feito[e] = 1;
      const c = custo[e]!;
      const [p, s] = pecaDe(e);
      if (p === ate.peca) {
        const fim = c + (s > 0 ? ate.s : this.pecas[p]!.tamanho - ate.s) / ritmo(p);
        if (!melhor || fim < melhor.c) melhor = { estado: e, c: fim };
      }
      const passa = c + this.pecas[p]!.tamanho / ritmo(p);
      for (const q of saidasDe(this.pecas[p]!, s)) {
        const novo = passa + q.custo;
        if (novo >= custo[q.estado]!) continue;
        custo[q.estado] = novo;
        veio[q.estado] = e;
        fila.por(q.estado, novo + restam(q.estado));
      }
    }
    if (!melhor) return null;
    const pecas: Rota['pecas'][number][] = [];
    for (let e = melhor.estado; ; ) {
      const [p, s] = pecaDe(e < 0 ? -1 - e : e);
      const t = this.pecas[p]!.tamanho;
      if (e < 0) {
        pecas.push({ peca: p, sentido: s, de: de.s, ate: s > 0 ? t : 0 });
        break;
      }
      pecas.push({ peca: p, sentido: s, de: s > 0 ? 0 : t, ate: e === melhor.estado ? ate.s : s > 0 ? t : 0 });
      e = veio[e]!;
    }
    pecas.reverse();
    return { pecas, segundos: melhor.c, metros: this.pontos({ pecas, segundos: 0, metros: 0 }, 1, aPe).at(-1)!.m };
  }

  /** Metros do eixo em que se dirige nesta peça e sentido: na faixa da direita, a mesma do trânsito, passando ao largo de quem para na guia. */
  faixa(peca: number, sentido: Sentido): number {
    const v = this.via(peca);
    const lados = paraNaRua(v) ? ladosCheios(v) : [];
    // o que sobra de asfalto à direita e à esquerda do eixo, para quem segue neste sentido
    const [direita, esquerda] = [-sentido, sentido].map((l) => v.g - (lados.includes(l as 1 | -1) ? VAGA.largura : 0)) as [number, number];
    const livre = direita + esquerda;
    const meio = (direita - esquerda) / 2;
    const paraDireita = v.maoUnica && v.faixas < 2 ? meio : Math.min(meio + Math.min(1.7, livre / 4), Math.max(meio, direita - DO_LADO));
    return -sentido * paraDireita;
  }

  /** O caminho como linha para seguir, com as esquinas arredondadas, um ponto a cada `passo` metros. De quem anda, vai pelo eixo da rua. */
  pontos(r: Rota, passo = 1, aPe = false): PontoRota[] {
    const crus: { x: number; y: number; z: number; peca: number }[] = [];
    r.pecas.forEach(({ peca, sentido, de, ate }, i) => {
      const fora = aPe ? 0 : this.faixa(peca, sentido);
      const m = Math.abs(ate - de);
      const n = Math.max(1, Math.round(m / passo));
      const antes = crus.at(-1);
      const p0 = this.ponto({ peca, s: de, fora });
      if (antes && i > 0) this.curva(crus, r.pecas[i - 1]!, r.pecas[i]!, p0, passo, aPe);
      for (let k = antes && i > 0 ? 1 : 0; k <= n; k++) crus.push({ ...this.ponto({ peca, s: de + ((ate - de) * k) / n, fora }), peca });
    });
    let m = 0;
    return crus.map((p, i) => {
      if (i > 0) m += Math.hypot(p.x - crus[i - 1]!.x, p.z - crus[i - 1]!.z);
      return { ...p, m };
    });
  }

  /** Liga o fim de uma peça ao começo da outra por uma curva que sai e chega na direção das ruas. */
  private curva(crus: { x: number; y: number; z: number; peca: number }[], a: Rota['pecas'][number], b: Rota['pecas'][number], fim: { x: number; y: number; z: number }, passo: number, aPe: boolean): void {
    const ini = crus.at(-1)!;
    const redonda = this.redondas.get(estadoDe(a.peca, a.sentido));
    if (redonda) return this.contornar(crus, redonda, fim, b.peca, passo, aPe);
    const d = Math.hypot(fim.x - ini.x, fim.z - ini.z);
    if (d < 0.05) return;
    const ra = this.eixo(a.peca, a.ate).rumo + (a.sentido > 0 ? 0 : Math.PI);
    const rb = this.eixo(b.peca, b.de).rumo + (b.sentido > 0 ? 0 : Math.PI);
    const giro = Math.abs(volta(rb - ra));
    // comprimento das alças que dá um arco quase redondo
    const alca = giro > 0.1 ? (d * (4 / 3) * Math.tan(giro / 4)) / (2 * Math.sin(giro / 2)) : d / 3;
    const [c1, c2] = [[ini.x + Math.sin(ra) * alca, ini.z + Math.cos(ra) * alca], [fim.x - Math.sin(rb) * alca, fim.z - Math.cos(rb) * alca]] as const;
    const n = Math.max(1, Math.round((d * (1 + giro * 0.12)) / passo));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const [p, q] = [1 - t, t];
      const [w0, w1, w2, w3] = [p * p * p, 3 * p * p * q, 3 * p * q * q, q * q * q];
      crus.push({ x: w0 * ini.x + w1 * c1[0] + w2 * c2[0] + w3 * fim.x, z: w0 * ini.z + w1 * c1[1] + w2 * c2[1] + w3 * fim.z, y: ini.y + (fim.y - ini.y) * t, peca: b.peca });
    }
  }

  /** Da boca de uma rua à de outra em volta da ilha. A pé, vai por fora e pelo lado mais curto. */
  private contornar(crus: { x: number; y: number; z: number; peca: number }[], { x, z, raio, ilha }: Cruzamento, fim: { x: number; y: number; z: number }, peca: number, passo: number, aPe: boolean): void {
    const ini = crus.at(-1)!;
    const [a0, a1] = [ini, fim].map((p) => Math.atan2(p.x - x, p.z - z)) as [number, number];
    const [r0, r1] = [ini, fim].map((p) => Math.hypot(p.x - x, p.z - z)) as [number, number];
    const roda = aPe ? raio! : (raio! + ilha!) / 2;
    const abre = aPe ? volta(a1 - a0) : emVolta(a1 - a0);
    const metros = Math.abs(abre) * roda + Math.abs(r0 - roda) + Math.abs(r1 - roda);
    const n = Math.max(3, Math.round(metros / passo));
    // que parte do caminho é entrar na roda e que parte é sair dela
    const [entra, sai] = [r0, r1].map((r) => Math.min(0.4, Math.abs(r - roda) / metros + 0.05)) as [number, number];
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const r = t < 0.5 ? r0 + (roda - r0) * suave(t / entra) : r1 + (roda - r1) * suave((1 - t) / sai);
      const a = a0 + abre * Math.min(1, Math.max(0, (t - entra / 2) / (1 - (entra + sai) / 2)));
      crus.push(k === n ? { ...fim, peca } : { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, y: ini.y + (fim.y - ini.y) * t, peca });
    }
  }
}
