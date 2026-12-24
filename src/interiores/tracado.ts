import { type JanelaNoLado, type Lado, type Pedaco, type R, areaDe, encosto, fundura, largura } from './regiao';

/*
 * Como um andar se divide em cômodos. Tudo em (u, v) e na linha do meio das paredes: dois cômodos vizinhos dividem a mesma
 * linha, e é dela que saem a parede, a porta e o vão. A mesma semente dá sempre a mesma planta.
 */

export type Sorte = () => number;
export type Papel = 'sala' | 'cozinha' | 'banheiro' | 'quarto' | 'corredor' | 'lavanderia' | 'despensa' | 'escritorio' | 'loja' | 'estoque' | 'galpao' | 'hall' | 'nave' | 'obra'
  /** Debaixo do vão da escada: tem piso e não tem forro. */
  | 'sob'
  /** O vão da escada nos andares de cima. */
  | 'vazio'
  /** O que sobra em volta da escada, em cima. */
  | 'patamar';
export type Tema = 'moradia' | 'loja' | 'galpao' | 'nave' | 'obra';

export interface Quarto {
  papel: Papel | null;
  r: R;
  /** Os do mesmo grupo não têm parede no meio. */
  grupo: number;
  /** Atravessa-se este para chegar noutro: fica sendo a cozinha. */
  passa?: boolean;
}

/** O lance de escada e o que ele tira do andar de cima. */
export interface Caixa {
  /** Tudo o que é da escada, com por onde se chega e se passa. */
  bloco: R;
  vazio: R;
  /** O resto do bloco em cima, que tem piso. */
  pisos: R[];
  lances: { r: R; para: 'u+' | 'u-' | 'v+' | 'v-'; de: number; ate: number; degraus: number; guarda: 'u+' | 'u-' | 'v+' | 'v-' | null }[];
  /** Beiradas do vão, em cima: sempre com guarda, ou só onde não sobe outro lance. */
  guardas: { linha: R; so: 'sempre' | 'ultimo' }[];
}

const limitar = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const entre = (r: Sorte, a: number, b: number): number => a + (b - a) * r();

/** Um retângulo visto de um dos lados: `p` corre com esse lado e `q` se afasta dele. */
export interface Vista {
  P: number;
  Q: number;
  ret(p0: number, q0: number, p1: number, q1: number): R;
  /** O eixo do mapa que fica parado num corte de `p` ou de `q` constante, com ida e volta. */
  corte(qual: 'p' | 'q'): { eixo: 'u' | 'v'; para(x: number): number; de(x: number): number };
}

export function vista(r: R, lado: Lado): Vista {
  const [u0, v0, u1, v1] = r;
  const emU = lado[0] === 'v';
  const longe = lado.endsWith('1');
  const [p0, q0, q1] = emU ? [u0, v0, v1] : [v0, u0, u1];
  const p = (x: number) => p0 + x;
  const q = (x: number) => (longe ? q1 - x : q0 + x);
  return {
    P: emU ? u1 - u0 : v1 - v0, Q: q1 - q0,
    ret: (a, b, c, d) => {
      const [x, y] = [[p(a), p(c)], [q(b), q(d)].sort((m, n) => m - n)] as [number[], number[]];
      return emU ? [x[0]!, y[0]!, x[1]!, y[1]!] : [y[0]!, x[0]!, y[1]!, x[1]!];
    },
    corte: (qual) => (qual === 'p' ? { eixo: emU ? 'u' : 'v', para: p, de: (x) => x - p0 } : { eixo: emU ? 'v' : 'u', para: q, de: (x) => (longe ? q1 - x : x - q0) }),
  };
}

/** Largura do corredor na linha do meio das paredes. */
export const CORREDOR = 1.12;
/** O menor banheiro, também na linha do meio. */
const BANHO = 1.36;

export class Tracado {
  readonly quartos: Quarto[] = [];
  readonly ligas: [number, number][] = [];
  private grupos = 0;

  constructor(readonly sorte: Sorte, private readonly janelas: readonly JanelaNoLado[]) {}

  por(papel: Papel | null, r: R, grupo = ++this.grupos, passa = false): number {
    return this.quartos.push({ papel, r, grupo, ...(passa && { passa }) }) - 1;
  }

  ligar(a: number, b: number): void {
    if (a >= 0 && b >= 0 && a !== b) this.ligas.push([a, b]);
  }

  /** Tira o corte do meio de uma janela, se der sem apertar ninguém. */
  private desviar(v: Vista, qual: 'p' | 'q', x: number, min: number, max: number): number {
    const { eixo, para, de } = v.corte(qual);
    const em = para(x);
    for (const w of this.janelas) {
      if (w.eixo === eixo || em < w.de - 0.12 || em > w.ate + 0.12) continue;
      const saidas = [w.de - 0.16, w.ate + 0.16].map(de).filter((y) => y >= min && y <= max).sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
      if (saidas.length && Math.abs(saidas[0]! - x) < 0.9) return saidas[0]!;
    }
    return x;
  }

  /** Corta um comprimento em partes perto de `alvo`, nenhuma menor que `min`. Devolve as linhas, com as pontas. */
  private dividir(v: Vista, qual: 'p' | 'q', de: number, ate: number, alvo: number, min: number): number[] {
    const l = ate - de;
    let n = Math.max(1, Math.round(l / alvo));
    while (n > 1 && l / n < min) n--;
    const linhas = [de];
    for (let k = 1; k < n; k++) {
      const [a, b] = [linhas.at(-1)! + min, ate - (n - k) * min];
      const x = limitar(de + (l * k) / n + (this.sorte() - 0.5) * Math.min(0.9, l / n - min), a, b);
      linhas.push(limitar(this.desviar(v, qual, x, a, b), a, b));
    }
    return [...linhas, ate];
  }

  /**
   * Enche um retângulo de cômodos, alcançados por um dos lados. `toque` é o trecho desse lado em que quem dá acesso encosta.
   */
  repartir(r: R, lado: Lado, hub: number, toque: readonly [number, number] = [0, Infinity]): void {
    const v = vista(r, lado);
    const { P, Q } = v;
    const [t0, t1] = [Math.max(0, toque[0]), Math.min(P, toque[1])];
    const { sorte } = this;
    if (Q <= 4.5 || (P >= Q * 1.5 && Q <= 5.2)) {
      // uma fileira só, com um deles estreito para o banheiro quando há espaço
      const alvo = Q < 2.5 ? 2.5 : 3.4;
      const comBanho = P > 3.7 && Q < 4.2 && areaDe(r) > 8;
      const largo = comBanho ? P - entre(sorte, BANHO + 0.05, Math.min(1.9, BANHO + 0.5)) : P;
      const ps = this.dividir(v, 'p', 0, largo, alvo, Math.min(2.2, largo));
      if (comBanho) ps.push(P);
      const inverso = sorte() < 0.5;
      const linhas = inverso ? ps.map((p) => P - p).reverse() : ps;
      for (let k = 0; k + 1 < linhas.length; k++) this.ligar(hub, this.por(null, v.ret(linhas[k]!, 0, linhas[k + 1]!, Q)));
      return;
    }
    if (P < 3.45) {
      // estreito demais para corredor: passa-se por dentro da cozinha
      const d = this.desviar(v, 'q', limitar(Q * entre(sorte, 0.32, 0.42), 2.3, 3.3), 2.2, Q - 2.2);
      const meio = this.por(null, v.ret(0, 0, P, d), undefined, true);
      this.ligar(hub, meio);
      this.repartir(v.ret(0, d, P, Q), lado, meio);
      return;
    }
    const duplo = P >= 5.6 && t1 - t0 > CORREDOR + 0.1;
    const minimo = duplo ? 2.2 : 0;
    const c0 = duplo
      ? limitar(this.desviar(v, 'p', (P - CORREDOR) / 2 + (sorte() - 0.5) * Math.min(1.2, P - CORREDOR - 4.4), Math.max(minimo, t0), Math.min(P - CORREDOR - minimo, t1 - CORREDOR)), Math.max(minimo, t0), Math.max(Math.max(minimo, t0), Math.min(P - CORREDOR - minimo, t1 - CORREDOR)))
      : t0 > P - t1 || (t0 < 0.01 && t1 > P - 0.01 && sorte() < 0.5) ? P - CORREDOR : 0;
    const comFundo = !duplo || Q > 6.6;
    const fundo = comFundo ? this.desviar(v, 'q', Q - limitar(Q * 0.36, 2.3, 3.7), 2.2, Q - 2.2) : Q;
    const corredor = this.por('corredor', v.ret(c0, 0, c0 + CORREDOR, fundo));
    this.ligar(hub, corredor);
    if (comFundo) this.ligar(corredor, this.por(null, v.ret(0, fundo, P, Q), undefined, true));
    let banho = areaDe(r) > 18;
    for (const [a, b] of [[0, c0], [c0 + CORREDOR, P]] as const) {
      if (b - a < 1.2) continue;
      // num dos lados do corredor vai o banheiro, entre dois quartos
      const cabe = banho && fundo > 2.2 + BANHO;
      const w = entre(sorte, BANHO + 0.05, BANHO + 0.55);
      const linhas = this.dividir(v, 'q', 0, cabe ? fundo - w : fundo, 3.3, 2.2);
      if (cabe) {
        banho = false;
        const k = linhas.length > 2 ? 1 : linhas.length - (sorte() < 0.5 ? 1 : 2);
        const [antes, depois] = [linhas.slice(0, k + 1), linhas.slice(k)];
        linhas.splice(0, linhas.length, ...antes, ...depois.map((q) => q + w));
      }
      for (let k = 0; k + 1 < linhas.length; k++) this.ligar(corredor, this.por(null, v.ret(a, linhas[k]!, b, linhas[k + 1]!)));
    }
  }

  /** Corta um cômodo ao comprido: o pedaço de `quanto` vira outro, que é o devolvido. */
  partir(i: number, quanto: number): number {
    const q = this.quartos[i]!;
    const lado: Lado = largura(q.r) > fundura(q.r) ? 'u0' : 'v0';
    const v = vista(q.r, lado);
    const c = limitar(this.desviar(v, 'q', v.Q - quanto, v.Q - quanto - 0.6, v.Q - BANHO), 0, v.Q - BANHO);
    q.r = v.ret(0, 0, v.P, c);
    const novo = this.por(null, v.ret(0, c, v.P, v.Q));
    for (const [a, b] of [...this.ligas]) {
      if (a === i) this.ligar(b, novo);
      if (b === i) this.ligar(a, novo);
    }
    return novo;
  }
}

/** O trecho da linha em que dois cômodos se encostam. */
export function fronteira(a: R, b: R): { eixo: 'u' | 'v'; em: number; de: number; ate: number } | null {
  const [u, v] = [[Math.max(a[0], b[0]), Math.min(a[2], b[2])], [Math.max(a[1], b[1]), Math.min(a[3], b[3])]] as [[number, number], [number, number]];
  const igual = (x: number, y: number) => Math.abs(x - y) < 1e-3;
  if (v[1] - v[0] > 0.02) {
    if (igual(a[2], b[0])) return { eixo: 'u', em: a[2], de: v[0], ate: v[1] };
    if (igual(b[2], a[0])) return { eixo: 'u', em: a[0], de: v[0], ate: v[1] };
  }
  if (u[1] - u[0] > 0.02) {
    if (igual(a[3], b[1])) return { eixo: 'v', em: a[3], de: u[0], ate: u[1] };
    if (igual(b[3], a[1])) return { eixo: 'v', em: a[1], de: u[0], ate: u[1] };
  }
  return null;
}

/** Por quem se passa sem incomodar: quanto menor, melhor. */
const PASSAGEM: Partial<Record<Papel, number>> = { corredor: 0, patamar: 0, sala: 0.5, loja: 0.5, hall: 0, galpao: 0, nave: 0, obra: 0, cozinha: 1.2, estoque: 1.5, lavanderia: 2.5, escritorio: 3, despensa: 4, quarto: 5, banheiro: 12, sob: 30 };
/** O menor encosto, na linha do meio das paredes, em que cabe uma porta com os batentes. */
export const COM_PORTA = 0.98;

/** Fica com as ligas que dão para fazer e abre porta para quem ficou de fora. Quem não encosta em ninguém sai da planta. */
export function conectar(t: Tracado, entrada: number): { quartos: Quarto[]; portas: [number, number][] } {
  const { quartos } = t;
  const cabe = (a: number, b: number): number => {
    if (quartos[a]!.papel === 'vazio' || quartos[b]!.papel === 'vazio') return 0;
    const f = fronteira(quartos[a]!.r, quartos[b]!.r);
    return f && f.ate - f.de >= COM_PORTA ? f.ate - f.de : 0;
  };
  const vao = (i: number, j: number) => quartos[i]!.grupo === quartos[j]!.grupo;
  const portas: [number, number][] = [];
  const dentro = new Set<number>();
  const entrar = (i: number): void => {
    for (let k = 0; k < quartos.length; k++) if (vao(i, k)) dentro.add(k);
  };
  entrar(entrada);
  for (;;) {
    let melhor: { a: number; b: number; nota: number } | null = null;
    for (const a of dentro) for (let b = 0; b < quartos.length; b++) {
      if (dentro.has(b) || quartos[b]!.papel === 'vazio') continue;
      const l = cabe(a, b);
      if (!l) continue;
      const pedida = t.ligas.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
      const nota = (PASSAGEM[quartos[a]!.papel ?? 'quarto'] ?? 5) + (pedida ? 0 : 2) - Math.min(l, 2) * 0.05;
      if (!melhor || nota < melhor.nota) melhor = { a, b, nota };
    }
    if (!melhor) break;
    portas.push([melhor.a, melhor.b]);
    entrar(melhor.b);
  }
  const ficam = quartos.map((_, i) => i).filter((i) => dentro.has(i));
  const novo = new Map(ficam.map((i, k) => [i, k]));
  return { quartos: ficam.map((i) => quartos[i]!), portas: portas.map(([a, b]) => [novo.get(a)!, novo.get(b)!]) };
}

// ---- a escada

const [LANCE, PASSA, PE] = [0.98, 1.1, 1.1];
const ESPELHO = 0.19;

/** O lugar da escada dentro do que o térreo e o andar de cima têm em comum: reta ao longo de uma parede ou em dois lances. */
export function lugarDaEscada(comum: R, sobe: number, meia: number, sorte: Sorte): Caixa | null {
  const n = Math.ceil(sobe / ESPELHO);
  const [u0, v0, u1, v1] = comum;
  const [W, D] = [u1 - u0, v1 - v0];
  // do lado mais longe da porta
  const esquerda = -meia - u0 > u1 - meia;
  type Mapa = { q: number; P: number; f(p0: number, q0: number, p1: number, q1: number): R; sobe: Caixa['lances'][number]['para']; desce: Caixa['lances'][number]['para']; fora: Caixa['lances'][number]['para'] };
  const lateral: Mapa = { q: D, P: W, f: (a, b, c, d) => (esquerda ? [u0 + a, v0 + b, u0 + c, v0 + d] : [u1 - c, v0 + b, u1 - a, v0 + d]), sobe: 'v+', desce: 'v-', fora: esquerda ? 'u+' : 'u-' };
  const doFundo: Mapa = { q: W, P: D, f: (a, b, c, d) => (esquerda ? [u1 - d, v1 - c, u1 - b, v1 - a] : [u0 + b, v1 - c, u0 + d, v1 - a]), sobe: esquerda ? 'u-' : 'u+', desce: esquerda ? 'u+' : 'u-', fora: 'v-' };
  const reta = (m: Mapa, pe: number, min: number): Caixa | null => {
    const pisada = Math.min(0.26, (m.q - pe - PE) / (n - 1));
    if (pisada < min || m.P < LANCE + PASSA) return null;
    const corre = pisada * (n - 1);
    let fim = pe + corre + PE;
    if (m.q - fim < BANHO + 0.2) fim = m.q;
    const largo = m.P - LANCE - PASSA < BANHO + 0.2 && m.P < 3.6 ? m.P : LANCE + PASSA;
    return {
      bloco: m.f(0, 0, largo, fim), vazio: m.f(0, pe, LANCE, pe + corre),
      pisos: [m.f(LANCE, 0, largo, fim), m.f(0, 0, LANCE, pe), m.f(0, pe + corre, LANCE, fim)],
      lances: [{ r: m.f(0.07, pe, LANCE, pe + corre), para: m.sobe, de: 0, ate: sobe, degraus: n, guarda: m.fora }],
      guardas: [{ linha: m.f(LANCE, pe, LANCE, pe + corre), so: 'sempre' }, { linha: m.f(0, pe, LANCE, pe), so: 'ultimo' }],
    };
  };
  const dupla = (m: Mapa, pe0: number): Caixa | null => {
    const [n1, n2] = [Math.ceil(n / 2), Math.floor(n / 2)];
    const PATAMAR = 0.98;
    const pisada = Math.min(0.25, (m.q - pe0 - PATAMAR) / (n1 - 1));
    if (pisada < 0.205 || m.P < 2 * LANCE) return null;
    const [c1, c2] = [pisada * (n1 - 1), pisada * (n2 - 1)];
    // o que sobraria atrás dela vai para a frente, onde se passa
    const pe = m.q - pe0 - c1 - PATAMAR < BANHO + 0.2 ? m.q - c1 - PATAMAR : pe0;
    const fim = pe + c1 + PATAMAR;
    const chega = pe + c1 - c2;
    const largo = m.P - 2 * LANCE < BANHO + 0.2 && m.P < 3.4 ? m.P : 2 * LANCE;
    const meio = (sobe * n1) / n;
    return {
      bloco: m.f(0, 0, largo, fim), vazio: m.f(0, chega, 2 * LANCE, fim),
      pisos: [m.f(0, 0, 2 * LANCE, chega), ...(largo > 2 * LANCE ? [m.f(2 * LANCE, 0, largo, fim)] : [])],
      lances: [
        { r: m.f(0.07, pe, LANCE, pe + c1), para: m.sobe, de: 0, ate: meio, degraus: n1, guarda: null },
        { r: m.f(0.07, pe + c1, 2 * LANCE - 0.07, fim - 0.07), para: m.sobe, de: 0, ate: meio, degraus: 0, guarda: null },
        { r: m.f(LANCE, chega, 2 * LANCE - 0.07, pe + c1), para: m.desce, de: meio, ate: sobe, degraus: n2, guarda: largo > 2 * LANCE ? m.fora : null },
      ],
      guardas: [{ linha: m.f(0, chega, LANCE, chega), so: 'ultimo' }, ...(largo > 2 * LANCE ? [{ linha: m.f(2 * LANCE, chega, 2 * LANCE, fim), so: 'sempre' as const }] : [])],
    };
  };
  // com a porta dando no pé da escada, ela começa mais para dentro
  const espaco = (esquerda ? -meia - u0 : u1 - meia) > LANCE + 0.15 ? PE : 1.45;
  const jeitos = [() => reta(lateral, espaco, 0.23), () => (D > 2.9 + 0.9 ? reta(doFundo, PE, 0.23) : null), () => dupla(lateral, espaco), () => reta(lateral, espaco, 0.2), () => (D > 2.9 ? reta(doFundo, PE, 0.2) : null), () => (D > 3.1 ? dupla(doFundo, PE) : null)];
  void sorte;
  for (const jeito of jeitos) {
    const c = jeito();
    if (c) return c;
  }
  return null;
}

/** Um retângulo menos outro que está dentro dele: até quatro tiras, com a maior na frente. */
export function menos(r: R, f: R): R[] {
  const [a, b, c, d] = [Math.max(r[0], f[0]), Math.max(r[1], f[1]), Math.min(r[2], f[2]), Math.min(r[3], f[3])];
  if (c <= a || d <= b) return [r];
  const emPe: R[] = [[r[0], r[1], a, r[3]], [c, r[1], r[2], r[3]], [a, r[1], c, b], [a, d, c, r[3]]];
  const deitado: R[] = [[r[0], r[1], r[2], b], [r[0], d, r[2], r[3]], [r[0], b, a, d], [c, b, r[2], d]];
  const vale = (t: R[]) => t.filter((q) => largura(q) > 0.01 && fundura(q) > 0.01).sort((p, q) => areaDe(q) - areaDe(p));
  const [p, q] = [vale(emPe), vale(deitado)];
  return areaDe(p[0] ?? [0, 0, 0, 0]) >= areaDe(q[0] ?? [0, 0, 0, 0]) ? p : q;
}

// ---- os andares

const PRINCIPAL: Record<Tema, Papel> = { moradia: 'sala', loja: 'loja', galpao: 'galpao', nave: 'nave', obra: 'obra' };

/** Um retângulo com a porta de fora no lado `lado`, em `porta` (na conta de `p`). Devolve o cômodo da porta. */
export function interior(t: Tracado, r: R, lado: Lado, porta: readonly [number, number], tema: Tema, escada: Caixa | null): number {
  const v = vista(r, lado);
  const { P, Q } = v;
  const { sorte } = t;
  const papel = PRINCIPAL[tema];
  if (tema === 'galpao' || tema === 'nave' || tema === 'obra') return quebrar(t, papel, r, escada);
  if (!escada && tema === 'moradia' && (P * Q < 23 || Math.min(P, Q) < 3.05)) return conjugado(t, v, porta);
  const { corte } = v;
  const naEscada = (qual: 'p' | 'q'): [number, number] => {
    if (!escada) return qual === 'p' ? [porta[0], porta[1]] : [0, 0];
    const { eixo, de } = corte(qual);
    const [a, b] = (eixo === 'u' ? [escada.bloco[0], escada.bloco[2]] : [escada.bloco[1], escada.bloco[3]]).map(de).sort((x, y) => x - y) as [number, number];
    return [a, b];
  };
  const minimo = escada ? naEscada('q')[1] + 0.02 : 0;
  let fundo = tema === 'loja' ? (Q >= 6 ? Q - limitar(Q * 0.25, 2.2, 3.4) : Q) : Math.max(minimo, limitar(Q * entre(sorte, 0.34, 0.44), 3, 4.8));
  if (fundo < minimo) fundo = Q;
  if (Q - fundo < 2.2) fundo = Q;
  let [a, b] = [0, P];
  if (tema === 'moradia') {
    const alvo = fundo === Q ? limitar(P * 0.45, 3, 5) : limitar(P * 0.55, 3.3, 5.4);
    const e = naEscada('p');
    let [n0, n1] = [Math.max(0, Math.min(porta[0] - 0.3, e[0])), Math.min(P, Math.max(porta[1] + 0.3, e[1]))];
    const SOBRA = 2.25;
    if (P - (n1 - n0) >= SOBRA && P - alvo >= SOBRA) {
      const falta = Math.max(0, alvo - (n1 - n0));
      const [esq, dir] = [n0, P - n1];
      if (Math.min(esq, dir) < SOBRA || fundo < Q) {
        // a sala encosta no lado mais apertado
        if (esq <= dir) [n0, n1] = [0, Math.min(P, Math.max(n1, alvo))];
        else [n0, n1] = [Math.max(0, Math.min(n0, P - alvo)), P];
      } else [n0, n1] = [n0 - falta / 2, n1 + falta / 2];
      if (n0 < SOBRA) n0 = 0;
      if (P - n1 < SOBRA) n1 = P;
      [a, b] = [n0, n1];
    }
  }
  const sala = quebrar(t, papel, v.ret(a, 0, b, fundo), escada);
  const LADO: Record<Lado, [Lado, Lado]> = { v0: ['u1', 'u0'], v1: ['u1', 'u0'], u0: ['v1', 'v0'], u1: ['v1', 'v0'] };
  if (a > 0) t.repartir(v.ret(0, 0, a, fundo), LADO[lado][0], sala);
  if (b < P) t.repartir(v.ret(b, 0, P, fundo), LADO[lado][1], sala);
  if (fundo < Q) t.repartir(v.ret(0, fundo, P, Q), lado, sala, [a, b]);
  return sala;
}

/** O cômodo principal, recortado em volta do vão da escada. */
function quebrar(t: Tracado, papel: Papel, r: R, escada: Caixa | null): number {
  if (!escada) return t.por(papel, r);
  const [maior, ...resto] = menos(r, escada.vazio);
  const i = t.por(papel, maior!);
  const { grupo } = t.quartos[i]!;
  for (const q of resto) t.por(papel, q, grupo);
  t.por('sob', escada.vazio, grupo);
  return i;
}

/** Quarto, sala e cozinha num cômodo só, com o banheiro num canto. */
function conjugado(t: Tracado, v: Vista, porta: readonly [number, number]): number {
  const { P, Q } = v;
  const r = v.ret(0, 0, P, Q);
  if (P >= 2.7 && Q >= 3.7) {
    const b = limitar(Q * 0.32, 1.5, 2);
    const w = limitar(P * 0.45, BANHO, 1.75);
    const sala = t.por('sala', v.ret(0, 0, P, Q - b));
    const { grupo } = t.quartos[sala]!;
    const naEsquerda = t.sorte() < 0.5;
    const banho = t.por('banheiro', naEsquerda ? v.ret(0, Q - b, w, Q) : v.ret(P - w, Q - b, P, Q));
    t.por('cozinha', naEsquerda ? v.ret(w, Q - b, P, Q) : v.ret(0, Q - b, P - w, Q), grupo);
    t.ligar(sala, banho);
    return sala;
  }
  // raso e largo: a faixa do banheiro vai no lado longe da porta
  const naEsquerda = porta[0] > P - porta[1];
  const livre = naEsquerda ? porta[0] : P - porta[1];
  if (P >= 4.1 && livre > BANHO + 0.35 && Q >= 2.3) {
    const w = BANHO + 0.1;
    const h = Q > 3.2 ? 2 : Q;
    const faixa = (q0: number, q1: number): R => (naEsquerda ? v.ret(0, q0, w, q1) : v.ret(P - w, q0, P, q1));
    const sala = t.por('sala', naEsquerda ? v.ret(w, 0, P, Q) : v.ret(0, 0, P - w, Q));
    t.ligar(sala, t.por('banheiro', faixa(Q - h, Q)));
    if (h < Q) t.por('cozinha', faixa(0, Q - h), t.quartos[sala]!.grupo);
    return sala;
  }
  return t.por('sala', r);
}

/** O andar de cima: o que é da escada e, em volta dela, os quartos. */
export function andarDeCima(t: Tracado, r: R, escada: Caixa): number {
  const { bloco } = escada;
  let hub = -1;
  let grupo: number | undefined;
  for (const q of escada.pisos) {
    const i = t.por('patamar', q, grupo);
    grupo ??= t.quartos[i]!.grupo;
    if (hub < 0) hub = i;
  }
  t.por('vazio', escada.vazio, grupo);
  const tiras: [R, Lado, number][] = [
    [[r[0], r[1], bloco[0], r[3]], 'u1', bloco[0] - r[0]],
    [[bloco[2], r[1], r[2], r[3]], 'u0', r[2] - bloco[2]],
    [[bloco[0], r[1], bloco[2], bloco[1]], 'v1', bloco[1] - r[1]],
    [[bloco[0], bloco[3], bloco[2], r[3]], 'v0', r[3] - bloco[3]],
  ];
  for (const [q, lado, sobra] of tiras) {
    if (sobra < 0.02) continue;
    if (sobra < BANHO) t.por('patamar', q, grupo);
    else if (lado[0] === 'u') t.repartir(q, lado, hub, [bloco[1] - r[1], bloco[3] - r[1]]);
    else t.repartir(q, lado, hub);
  }
  return hub;
}

/** Os braços do contorno, encostados no pedaço principal. */
export function bracos(t: Tracado, pedacos: readonly Pedaco[]): void {
  for (const p of pedacos.slice(1)) t.repartir(p.r, encosto(p.fora, pedacos[0]!.fora)!, -1);
}

/** Dá nome aos cômodos que a divisão deixou sem. */
export function nomear(t: Tracado, tema: Tema, andar: number): void {
  const { quartos } = t;
  const livres = () => quartos.map((q, i) => ({ q, i, a: areaDe(q.r), m: Math.min(largura(q.r), fundura(q.r)) })).filter(({ q }) => q.papel === null).sort((p, q) => p.a - q.a);
  const tem = (p: Papel) => quartos.some((q) => q.papel === p);
  const total = quartos.reduce((s, q) => s + areaDe(q.r), 0);
  if (tema !== 'moradia') {
    const todos = livres();
    if (todos.length > 1) todos.find(({ m, a }) => m >= BANHO - 0.05 && a < 9)?.q && (todos[0]!.q.papel = 'banheiro');
    livres().reverse().forEach(({ q, m }, k) => (q.papel = andar > 0 ? (k % 2 || m < 2 ? 'estoque' : 'escritorio') : k === 0 || m < 2 ? 'estoque' : 'escritorio'));
    return;
  }
  if (!tem('banheiro')) {
    const pequeno = livres().find(({ q, m, a }) => !q.passa && m >= BANHO - 0.05 && a <= 7.6);
    if (pequeno && livres().length > (andar === 0 ? 0 : 0)) pequeno.q.papel = 'banheiro';
    else {
      const maior = livres().filter(({ q }) => !q.passa).at(-1) ?? livres().at(-1);
      if (maior && Math.max(largura(maior.q.r), fundura(maior.q.r)) > BANHO + 2.3) quartos[t.partir(maior.i, BANHO + 0.25)]!.papel = 'banheiro';
    }
  }
  if (andar === 0 && !tem('cozinha')) {
    const c = livres();
    const melhor = c.filter(({ q }) => q.passa).at(-1) ?? (c.length > 1 ? c.filter(({ a, m }) => a > 4.4 && m > 1.7)[0] : undefined);
    if (melhor) melhor.q.papel = 'cozinha';
  }
  if (total > 100 && livres().length > 2) {
    const outro = livres().find(({ a, m }) => m >= BANHO - 0.05 && a <= 6);
    if (outro) outro.q.papel = 'banheiro';
  }
  const resto = livres();
  let lavanderia = andar > 0;
  for (const { q, a, m } of resto) {
    if (m > 1.95 && a > 4.6) q.papel = 'quarto';
    else if (!lavanderia && m > 1.25) [q.papel, lavanderia] = ['lavanderia', true];
    else q.papel = 'despensa';
  }
  const quartosDeDormir = quartos.filter((q) => q.papel === 'quarto');
  if (quartosDeDormir.length > 3) quartosDeDormir.sort((p, q) => areaDe(p.r) - areaDe(q.r))[0]!.papel = 'escritorio';
}
