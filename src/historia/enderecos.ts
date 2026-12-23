import type { TipoVia } from '../real/formato';
import type { Numeros } from './numeros';
import type { NaRua, Ruas } from './ruas';

/*
 * O número de uma casa sai do cadastro (`usar`), que diz quanto a numeração marca nas pontas de cada quadra. A rua que não
 * está nele fica com a regra que as cidades costumam usar: metros desde o começo da rua, que é a ponta mais perto do centro.
 * Os pares ficam à direita de quem segue a numeração crescendo, e os ímpares à esquerda.
 */

/** Uma quadra dentro da rua: os metros do começo da rua até as duas pontas dela e o número em cada ponta. */
interface Quadra {
  peca: number;
  de: number;
  ate: number;
  n0: number;
  n1: number;
  /** Aqui os pares ficam à esquerda. */
  trocado: boolean;
}

/** Uma rua inteira. Duas ruas de mesmo nome em cantos diferentes da cidade são duas. */
export interface RuaInteira {
  nome: string;
  tipo: TipoVia;
  quadras: readonly Quadra[];
  /** De ponta a ponta, em metros. */
  metros: number;
  /** O menor e o maior número dela. */
  primeiro: number;
  ultimo: number;
}

/** De uma ponta de quadra a um ponto de outra quadra com o mesmo nome. */
interface Elo {
  de: number;
  ponta: 0 | 1;
  para: number;
  /** Onde na outra quadra, em metros do começo dela. */
  s: number;
  custo: number;
  longe: number;
}

/** Pontas até isto (m) uma da outra se emendam: é a boca de um cruzamento, ou a pista do lado numa avenida. */
const EMENDA = 36;
/** A rua cortada por uma rodovia ou um terreno continua do outro lado, e a numeração também, até isto (m). */
const INTERROMPIDA = 300;
/** Um número a menos que isto do pedido ainda é na frente dele. */
const REDONDO = 20;
/** Duas pistas da mesma avenida: o quanto uma está ao lado da outra, em metros. */
const [AO_LADO, LONGE_DEMAIS] = [4, 45];
const IMPORTANCIA: Record<TipoVia, number> = { rodovia: 3, avenida: 4, coletora: 2, rua: 1, servico: 0 };

/** "a Rua Tal", mas "o Acesso Tal" e o que não tem gênero certo ficam sem artigo. */
export const comArtigo = (nome: string, antes: 'a' | 'da'): string =>
  /^(Rua|Avenida|Travessa|Rodovia|Estrada|Via|Perimetral|Ladeira|Alameda) /.test(nome) ? `${antes} ${nome}` : antes === 'da' ? `de ${nome}` : nome;

export class Enderecos {
  private readonly porNome = new Map<string, number[]>();
  private readonly feitas = new Map<string, readonly RuaInteira[]>();
  private readonly daPeca = new Map<number, { rua: RuaInteira; quadra: Quadra }>();
  private cruzam: Map<number, { nome: string; tipo: TipoVia; ponta: 0 | 1 }[]> | null = null;
  private tabela: Numeros | null = null;
  /** Já se sabe quais são os números. Antes disso, o que se escreve na tela é só o nome da rua. */
  prontos = false;

  constructor(private readonly ruas: Ruas) {
    ruas.pecas.forEach(({ via }, i) => {
      if (!via.nome) return;
      const l = this.porNome.get(via.nome);
      if (l) l.push(i);
      else this.porNome.set(via.nome, [i]);
    });
  }

  /** Chegou o cadastro, ou ele não vem (nulo) e vale a regra para todas as ruas. */
  usar(tabela: Numeros | null): void {
    this.tabela = tabela;
    this.prontos = true;
    this.feitas.clear();
    this.daPeca.clear();
  }

  get nomes(): Iterable<string> {
    return this.porNome.keys();
  }

  /** As ruas com este nome, a mais comprida primeiro. Medidas na primeira vez em que alguém pergunta. */
  comNome(nome: string): readonly RuaInteira[] {
    let l = this.feitas.get(nome);
    if (!l) {
      this.feitas.set(nome, (l = this.medir(nome)));
      for (const rua of l) for (const quadra of rua.quadras) this.daPeca.set(quadra.peca, { rua, quadra });
    }
    return l;
  }

  /** Rua e número viram um ponto na beira da rua. Um número que passa do fim dela vale o fim. */
  ponto(rua: RuaInteira, numero: number): NaRua {
    const n = Math.min(rua.ultimo, Math.max(rua.primeiro, numero));
    const par = numero % 2 === 0;
    let melhor: { q: Quadra; f: number; nota: number } | null = null;
    for (const q of rua.quadras) {
      const fora = Math.max(0, Math.min(q.n0, q.n1) - n, n - Math.max(q.n0, q.n1));
      const f = Math.min(1, Math.max(0, (n - q.n0) / (q.n1 - q.n0 || 1)));
      // numa avenida de duas pistas, cada lado da numeração fica numa delas
      const direita = fora ? null : this.pistaDireita(rua, q, q.de + (q.ate - q.de) * f);
      const nota = fora * 10 + (direita !== null && direita === (par === q.trocado) ? 60 : 0) + (this.ruas.ligadas.has(q.peca) ? 0 : 30) + (Math.abs(q.ate - q.de) < this.ruas.pecas[q.peca]!.tamanho * 0.6 ? 20 : 0);
      if (nota < (melhor?.nota ?? Infinity)) melhor = { q, f, nota };
    }
    const { q, f } = melhor!;
    const { tamanho, via } = this.ruas.pecas[q.peca]!;
    // a direita de quem segue as estações é negativa
    const direita = q.n1 >= q.n0 ? -1 : 1;
    return { peca: q.peca, s: f * tamanho, fora: (par !== q.trocado ? direita : -direita) * via.g };
  }

  /** O endereço de um ponto na rua; nulo se ela não tem nome no mapa. */
  numero({ peca, s, fora }: NaRua): { rua: RuaInteira; numero: number } | null {
    const { via, tamanho } = this.ruas.pecas[peca]!;
    if (!via.nome) return null;
    this.comNome(via.nome);
    const { rua, quadra: q } = this.daPeca.get(peca)!;
    const f = Math.min(1, Math.max(0, s / tamanho));
    const n = q.n0 + (q.n1 - q.n0) * f;
    const direita = this.pistaDireita(rua, q, q.de + (q.ate - q.de) * f) ?? (q.n1 >= q.n0 ? fora < 0 : fora > 0);
    return { rua, numero: direita !== q.trocado ? Math.max(2, Math.round(n / 2) * 2) : Math.max(0, Math.floor(n / 2)) * 2 + 1 };
  }

  /** "Rua Tal, 340". Com o número que se pediu, se é na frente dele: os da tabela são redondos, e na esquina falta algum. */
  escrever(onde: NaRua, pedido: number | null = null): string {
    const e = this.prontos && this.numero(onde);
    if (!e) return this.ruas.nome(onde.peca);
    return `${e.rua.nome}, ${pedido !== null && Math.abs(pedido - e.numero) <= REDONDO ? pedido : e.numero}`;
  }

  /** O endereço de quem está na frente deste ponto, numa rua que já se sabe qual é. */
  em(nome: string, { x, z }: { x: number; z: number }, pedido: number | null = null): string {
    const r = this.ruas.perto(x, z, (i) => this.ruas.via(i).nome === nome);
    return r ? this.escrever(r, pedido) : nome;
  }

  /** Em que altura da rua está quem passa por ela: o número arredondado, que não corre na tela. */
  altura(nome: string, x: number, z: number): number | null {
    const r = this.prontos && nome ? this.ruas.perto(x, z, (i) => this.ruas.via(i).nome === nome) : null;
    const e = r && this.numero(r);
    return e && Math.max(10, Math.round(e.numero / 10) * 10);
  }

  /** As ruas com nome que cruzam esta, cada uma com o número de onde cruza. */
  private esquinas({ nome, quadras }: RuaInteira): { nome: string; tipo: TipoVia; m: number; n: number }[] {
    if (!this.cruzam) {
      this.cruzam = new Map();
      for (const { bracos } of this.ruas.cruzamentos) {
        for (const { trecho, ponta } of bracos) {
          let l = this.cruzam.get(trecho);
          if (!l) this.cruzam.set(trecho, (l = []));
          for (const b of bracos) if (b.nome) l.push({ nome: b.nome, tipo: b.tipo, ponta });
        }
      }
    }
    return quadras.flatMap((q) => (this.cruzam!.get(this.ruas.via(q.peca).trecho) ?? []).flatMap((c) => (c.nome === nome ? [] : [{ nome: c.nome, tipo: c.tipo, m: c.ponta ? q.ate : q.de, n: c.ponta ? q.n1 : q.n0 }])));
  }

  /** O que diz qual rua é esta: a esquina mais perto do número ou, sem número, a rua mais importante que só ela, entre as de mesmo nome, cruza. */
  referencia(rua: RuaInteira, numero: number | null): string {
    const l = this.esquinas(rua);
    if (numero !== null) {
      const perto = l.sort((a, b) => Math.abs(a.n - numero) - Math.abs(b.n - numero))[0];
      return perto ? `perto ${comArtigo(perto.nome, 'da')}` : '';
    }
    const outras = new Set(this.comNome(rua.nome).filter((r) => r !== rua).flatMap((r) => this.esquinas(r).map((c) => c.nome)));
    const meio = rua.metros / 2;
    const nota = (c: (typeof l)[number]) => (outras.has(c.nome) ? 10 : 0) - IMPORTANCIA[c.tipo] + Math.abs(c.m - meio) / (rua.metros + 1);
    const maior = l.sort((a, b) => nota(a) - nota(b))[0];
    return maior ? `cruza ${comArtigo(maior.nome, 'a')}` : '';
  }

  /** O ponto da rua mais perto de alguém; de quem já está nela, o meio. */
  semNumero(rua: RuaInteira, { x, z }: { x: number; z: number }): NaRua {
    const boas = rua.quadras.filter((q) => this.ruas.ligadas.has(q.peca));
    const perto = boas.map((q) => ({ q, ...this.projetar(q.peca, x, z) })).sort((a, b) => a.longe - b.longe)[0];
    if (perto && perto.longe >= 80) return this.naBeira(perto.q.peca, perto.s, { x, z });
    const meio = rua.metros / 2;
    const falta = (q: Quadra) => Math.max(0, Math.min(q.de, q.ate) - meio, meio - Math.max(q.de, q.ate));
    const q = (boas.length ? boas : [...rua.quadras]).sort((a, b) => falta(a) - falta(b))[0]!;
    return this.naBeira(q.peca, Math.min(1, Math.max(0, (meio - q.de) / (q.ate - q.de || 1))) * this.ruas.pecas[q.peca]!.tamanho, { x, z });
  }

  /** A beira da rua do lado de quem está neste ponto. */
  private naBeira(peca: number, s: number, { x, z }: { x: number; z: number }): NaRua {
    const e = this.ruas.eixo(peca, s);
    const esquerda = (x - e.x) * Math.cos(e.rumo) - (z - e.z) * Math.sin(e.rumo) >= 0;
    return { peca, s, fora: (esquerda ? 1 : -1) * this.ruas.via(peca).g };
  }

  /** Verdadeiro se, de quem segue a numeração crescendo, esta é a pista da direita da avenida; nulo se não há outra ao lado. */
  private pistaDireita(rua: RuaInteira, q: Quadra, m: number): boolean | null {
    const aqui = this.naAltura(q, m);
    // quem segue o rumo tem a direita em (-cos, sen)
    const rumo = aqui.rumo + (q.n1 >= q.n0 ? 0 : Math.PI);
    let [esquerda, direita] = [false, false];
    for (const o of rua.quadras) {
      if (o === q || m < Math.min(o.de, o.ate) || m > Math.max(o.de, o.ate)) continue;
      const la = this.naAltura(o, m);
      const [dx, dz] = [la.x - aqui.x, la.z - aqui.z];
      const lado = -dx * Math.cos(rumo) + dz * Math.sin(rumo);
      if (Math.hypot(dx, dz) > LONGE_DEMAIS || Math.abs(lado) < AO_LADO) continue;
      if (lado > 0) direita = true;
      else esquerda = true;
    }
    return esquerda === direita ? null : esquerda;
  }

  private naAltura({ peca, de, ate }: Quadra, m: number): { x: number; z: number; rumo: number } {
    return this.ruas.eixo(peca, ((m - de) / (ate - de || 1)) * this.ruas.pecas[peca]!.tamanho);
  }

  /** O ponto do eixo de uma quadra mais perto deste. */
  private projetar(peca: number, x: number, z: number): { s: number; longe: number } {
    const { via, s0 } = this.ruas.pecas[peca]!;
    const e = via.estacoes;
    let melhor = { s: 0, longe: Infinity };
    for (let k = 1; k < e.length; k++) {
      const [a, b] = [e[k - 1]!, e[k]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const longe = Math.hypot(x - a.x - dx * f, z - a.z - dz * f);
      if (longe < melhor.longe) melhor = { s: a.s + (b.s - a.s) * f - s0, longe };
    }
    return melhor;
  }

  /** Separa as ruas de mesmo nome e mede cada uma a partir da ponta mais perto do centro. */
  private medir(nome: string): RuaInteira[] {
    const l = this.porNome.get(nome) ?? [];
    const { pecas, meio } = this.ruas;
    const pontas = l.map((p) => [pecas[p]!.via.estacoes[0]!, pecas[p]!.via.estacoes.at(-1)!] as const);
    const possiveis: Elo[] = [];
    l.forEach((_, de) => {
      for (const ponta of [0, 1] as const) {
        const e = pontas[de]![ponta];
        l.forEach((p, para) => {
          if (para === de) return;
          // longe das duas pontas dela, é longe dela inteira
          if (Math.min(...pontas[para]!.map((o) => Math.hypot(o.x - e.x, o.z - e.z))) > INTERROMPIDA + pecas[p]!.tamanho) return;
          const { s, longe } = this.projetar(p, e.x, e.z);
          if (longe > INTERROMPIDA) return;
          const o = this.ruas.eixo(p, s);
          // da pista do lado não se andou nada; do outro lado do cruzamento, o vão conta
          const vao = longe > EMENDA ? longe : Math.abs((o.x - e.x) * Math.sin(e.rumo) + (o.z - e.z) * Math.cos(e.rumo));
          possiveis.push({ de, ponta, para, s, custo: vao, longe });
        });
      }
    });
    possiveis.sort((a, b) => a.longe - b.longe);
    const grupo = l.map((_, i) => i);
    const raiz = (i: number): number => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i]!)));
    // entre dois pedaços separados basta a ligação mais curta
    const elos = possiveis.filter((v) => {
      const [a, b] = [raiz(v.de), raiz(v.para)];
      grupo[a] = b;
      return v.longe <= EMENDA || a !== b;
    });
    const juntas = new Map<number, number[]>();
    l.forEach((_, i) => juntas.set(raiz(i), [...(juntas.get(raiz(i)) ?? []), i]));
    const doCentro = ([i, ponta]: readonly [number, 0 | 1]) => Math.hypot(pontas[i]![ponta].x - meio.x, pontas[i]![ponta].z - meio.z);
    return [...juntas.values()].map((quais): RuaInteira => {
      const meus = elos.filter((v) => quais.includes(v.de));
      const de = (origem: readonly [number, 0 | 1]) => this.distancias(l, quais, meus, origem);
      const maisLonge = (d: Map<number, [number, number]>): readonly [number, 0 | 1] => {
        let fim: readonly [number, 0 | 1] = [quais[0]!, 0];
        for (const [i, par] of d) for (const p of [0, 1] as const) if (par[p] > d.get(fim[0])![fim[1]]) fim = [i, p];
        return fim;
      };
      // as duas pontas da rua são os lugares mais distantes um do outro andando por ela
      const uma = maisLonge(de([quais[0]!, 0]));
      const daUma = de(uma);
      const outra = maisLonge(daUma);
      const d = doCentro(outra) < doCentro(uma) ? de(outra) : daUma;
      const quadras = this.numerar(nome, quais.map((i) => ({ peca: l[i]!, de: d.get(i)![0], ate: d.get(i)![1] })));
      const numeros = quadras.flatMap((q) => [q.n0, q.n1]);
      const tipo = quais.map((i) => pecas[l[i]!]!.via.tipo).sort((a, b) => IMPORTANCIA[b] - IMPORTANCIA[a])[0]!;
      return { nome, tipo, quadras, metros: Math.max(...quadras.flatMap((q) => [q.de, q.ate])), primeiro: Math.max(1, Math.floor(Math.min(...numeros))), ultimo: Math.max(2, Math.floor(Math.max(...numeros))) };
    }).sort((a, b) => b.metros - a.metros);
  }

  /** O número nas pontas de cada quadra: o do cadastro; na quadra em que ele não passou, a conta segue da mais perto; na rua que ele não tem, os metros. */
  private numerar(nome: string, l: readonly Pick<Quadra, 'peca' | 'de' | 'ate'>[]): Quadra[] {
    const achadas = l.map(({ peca }) => {
      const e = this.ruas.via(peca).estacoes;
      return this.tabela?.da(nome, e[0]!, e.at(-1)!) ?? null;
    });
    const marcos = l.flatMap(({ de, ate }, i) => {
      const a = achadas[i];
      const sentido = a && (a.n1 > a.n0 === ate > de ? 1 : -1);
      return a ? [{ m: de, n: a.n0, sentido: sentido!, trocado: a.trocado }, { m: ate, n: a.n1, sentido: sentido!, trocado: a.trocado }] : [];
    });
    return l.map((q, i): Quadra => {
      const a = achadas[i];
      if (a) return { ...q, ...a };
      if (!marcos.length) return { ...q, n0: q.de, n1: q.ate, trocado: false };
      const meio = (q.de + q.ate) / 2;
      const { m, n, sentido, trocado } = marcos.reduce((x, y) => (Math.abs(y.m - meio) < Math.abs(x.m - meio) ? y : x));
      return { ...q, n0: Math.max(1, n + (q.de - m) * sentido), n1: Math.max(1, n + (q.ate - m) * sentido), trocado };
    });
  }

  /** Metros de rua desde uma ponta até as duas pontas de cada quadra. */
  private distancias(l: readonly number[], quais: readonly number[], elos: readonly Elo[], [i0, p0]: readonly [number, 0 | 1]): Map<number, [number, number]> {
    const d = new Map(quais.map((i): [number, [number, number]] => [i, [Infinity, Infinity]]));
    d.get(i0)![p0] = 0;
    const tamanho = (i: number) => this.ruas.pecas[l[i]!]!.tamanho;
    let mexeu = true;
    const baixar = (i: number, ponta: 0 | 1, v: number) => {
      const par = d.get(i)!;
      if (v >= par[ponta] - 1e-6) return;
      par[ponta] = v;
      mexeu = true;
    };
    while (mexeu) {
      mexeu = false;
      for (const i of quais) {
        const par = d.get(i)!;
        baixar(i, 1, par[0] + tamanho(i));
        baixar(i, 0, par[1] + tamanho(i));
      }
      for (const { de, ponta, para, s, custo } of elos) {
        const [a, b] = d.get(para)!;
        baixar(de, ponta, Math.min(a + s, b + tamanho(para) - s) + custo);
        const v = d.get(de)![ponta] + custo;
        baixar(para, 0, v + s);
        baixar(para, 1, v + tamanho(para) - s);
      }
    }
    return d;
  }
}
