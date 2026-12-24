import { alturaDefeito, cortesDefeito } from './defeitos';
import type { Defeito, PecaVia, Predio } from './formato';
import type { P3, Tecelao } from './malha';
import { marcar } from './marca-asfalto';
import { ACOSTAMENTO_DE_TERRA, DOBRADO, NA_SAIA, RAMPA_REBAIXO, SARJETA, type Quadro, altoDe, coroa, foraDe, noQuadro, quadroDe } from './perfil';
import { type Dono, donosDaCalcada, marcaDoPiso, sortear, temCanteiro } from './pisos-calcada';

const entre = (v: number) => Math.min(1, Math.max(0, v));

/** A peça de rua como função: dado onde (s ao longo, u de través), devolve o ponto. É a única conta de altura da pista. */
export class Pista {
  readonly s0: number;
  readonly s1: number;
  /** Meia largura do asfalto (do eixo à sarjeta). */
  readonly e: number;
  private readonly quadros: Quadro[];
  private readonly topo: number;

  constructor(readonly via: PecaVia) {
    this.quadros = via.estacoes.map(quadroDe);
    this.s0 = via.estacoes[0]!.s;
    this.s1 = via.estacoes.at(-1)!.s;
    this.e = via.g - SARJETA;
    this.topo = coroa(via.g);
  }

  /** Eixo e direção para a esquerda em `s`, em linha reta entre as estações vizinhas. */
  quadro(s: number): Quadro {
    const es = this.via.estacoes;
    let k = 1;
    while (k < es.length - 1 && es[k]!.s < s) k++;
    const [a, b] = [es[k - 1]!, es[k]!];
    const f = entre((s - a.s) / (b.s - a.s || 1));
    const [p, q] = [this.quadros[k - 1]!, this.quadros[k]!];
    return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, nx: p.nx + (q.nx - p.nx) * f, nz: p.nz + (q.nz - p.nz) * f };
  }

  /** Altura do asfalto acima do eixo sem coroa: o caimento para a sarjeta mais os defeitos. */
  alto(s: number, u: number): number {
    let h = this.topo - ((this.topo - 0.018) * Math.abs(u)) / this.e;
    if (this.via.calcada[u > 0 ? 0 : 1] <= 0) h = this.topo - ((this.topo - 0.012) * Math.abs(u)) / this.e;
    for (const d of this.via.defeitos) h += alturaDefeito(d, s, u, this.via.g);
    return h;
  }

  /** Ponto do asfalto. */
  em(s: number, u: number, folga = 0): P3 {
    return noQuadro(this.quadro(s), u, this.alto(s, u) + folga);
  }

  /** 0 = guia normal, 1 = guia rebaixada, deste lado. */
  /**
   * O corte da calçada deste lado em `s`: distância ao eixo e altura acima dele de cada linha, já com a guia rebaixada.
   * No portão de um lote reservado a calçada sobe ou desce até chegar à divisa na altura do piso do lote.
   * É a mesma conta para a malha e para quem pergunta a altura.
   */
  perfil(s: number, lado: 1 | -1): { fora: number[]; alto: number[] } {
    const calcada = this.via.calcada[lado > 0 ? 0 : 1];
    const fora = foraDe(this.via.g, calcada);
    const alto = altoDe(this.via.g, calcada, this.rebaixo(s, lado));
    if (calcada <= 0) return { fora, alto };
    let [quanto, nivel, soma] = [0, 0, 0];
    for (const c of this.via.rebaixos) {
      if (c.lado !== lado || c.nivel === undefined) continue;
      const falta = Math.abs(s - c.s) - c.largura / 2;
      const r = 1 - entre(falta / RAMPA_REBAIXO);
      if (r <= 0) continue;
      // no espaço entre dois portões colados a calçada vai em reta da altura de um para a do outro
      const peso = 1 / Math.max(falta, 1e-6);
      [quanto, nivel, soma] = [Math.max(quanto, r), nivel + c.nivel * peso, soma + peso];
    }
    nivel /= soma || 1;
    if (quanto > 0) {
      const alvo = nivel - this.quadro(s).y;
      const normal = alto[7]!;
      alto[7] = normal + (alvo - normal) * quanto;
      // o meio da calçada fica na reta entre o fundo da guia e a divisa
      const t = (fora[6]! - fora[5]!) / (fora[7]! - fora[5]!);
      alto[6] = alto[6]! + (alto[5]! + (alto[7]! - alto[5]!) * t - alto[6]!) * quanto;
    }
    return { fora, alto };
  }

  /** Altura da calçada acima do eixo, a `d` metros dele, deste lado. */
  altoNaCalcada(s: number, lado: 1 | -1, d: number): number {
    const { fora, alto } = this.perfil(s, lado);
    for (let k = 3; k <= 7; k++) {
      if (d > fora[k]! && k < 7) continue;
      const f = entre((d - fora[k - 1]!) / (fora[k]! - fora[k - 1]! || 1));
      return alto[k - 1]! + (alto[k]! - alto[k - 1]!) * f;
    }
    return alto[7]!;
  }

  rebaixo(s: number, lado: 1 | -1): number {
    let r = 0;
    for (const c of this.via.rebaixos) if (c.lado === lado) r = Math.max(r, 1 - entre((Math.abs(s - c.s) - c.largura / 2) / RAMPA_REBAIXO));
    return r;
  }
}

const unicos = (v: number[], folga = 0.02): number[] => {
  const o = [...v].sort((a, b) => a - b);
  return o.filter((x, i) => i === 0 || x - o[i - 1]! > folga);
};

interface Remendao {
  s0: number;
  s1: number;
  cortesS: number[];
  colunas: number[];
}

/** Junta os defeitos que se encostam em trechos de malha fina, cada um com as suas linhas e colunas. */
function trechosFinos(p: Pista): Remendao[] {
  const { via, e } = p;
  const itens = via.defeitos.map((d: Defeito) => cortesDefeito(d, via.g)).sort((a, b) => a.s[0]! - b.s[0]!);
  const saida: Remendao[] = [];
  const base: number[] = [];
  const n = Math.max(2, Math.ceil((2 * e) / 0.8 / 2) * 2);
  for (let i = 0; i <= n; i++) base.push(-e + (2 * e * i) / n);
  for (const c of itens) {
    const [a, b] = [c.s[0]! - 0.15, c.s.at(-1)! + 0.15];
    const u = c.u.filter((x) => x > -e + 0.03 && x < e - 0.03);
    const ultimo = saida.at(-1);
    if (ultimo && a <= ultimo.s1 + 0.05) {
      ultimo.s1 = Math.max(ultimo.s1, b);
      ultimo.cortesS.push(...c.s);
      ultimo.colunas.push(...u);
    } else saida.push({ s0: a, s1: b, cortesS: [...c.s], colunas: [...base, ...u] });
  }
  for (const r of saida) {
    r.cortesS = unicos([r.s0, ...r.cortesS, r.s1]);
    r.colunas = unicos(r.colunas);
    // as pontas e o eixo são sempre os mesmos números das fileiras simples
    r.colunas[0] = -e;
    r.colunas[r.colunas.length - 1] = e;
    const meio = r.colunas.findIndex((x) => Math.abs(x) < 0.03);
    if (meio >= 0) r.colunas[meio] = 0;
    else r.colunas = unicos([...r.colunas, 0]);
  }
  return saida;
}

/**
 * Guia, sarjeta, calçada e asfalto de uma peça de rua, com rebaixos e defeitos. `predios` são os donos das calçadas e `marca`
 * a idade do asfalto deste quarteirão (idade-asfalto.ts). Devolve os cortes da malha do asfalto ao longo da rua, para quem a pinta (pintura.ts).
 */
export function tecerVia(t: Tecelao, via: PecaVia, predios: readonly Predio[] = [], marca?: number): number[] {
  const p = new Pista(via);
  const { s0, s1, e } = p;
  const dentro = (s: number) => s > s0 + 0.01 && s < s1 - 0.01;
  const finos = trechosFinos(p);
  const naPista = (s: number, u: number): P3 | undefined => (via.piso === 'asfalto' && marca !== undefined ? [marca, u, s] : undefined);

  // fileiras grossas: as estações e onde cada rebaixo começa e acaba. As estações nunca saem do lugar: um corte que
  // caia a menos de 3 cm de uma delas é ela mesma, senão a ponta da peça deixaria de casar com a vizinha.
  const estacoes = via.estacoes.map((q) => q.s);
  const juntar = (base: readonly number[], cortes: number[]) => unicos([...base, ...unicos(cortes).filter((c) => base.every((e) => Math.abs(e - c) > 0.03))], 0);
  const donos = ([1, -1] as const).map((lado) => (via.calcada[lado > 0 ? 0 : 1] > 0 ? donosDaCalcada(via, lado, predios) : []));
  const cortes = [...via.rebaixos.flatMap((r) => [-r.largura / 2 - RAMPA_REBAIXO, -r.largura / 2, r.largura / 2, r.largura / 2 + RAMPA_REBAIXO].map((d) => r.s + d)), ...donos.flatMap((d) => d.slice(1).map((q) => q.s0))];
  const grossas = juntar(estacoes, cortes.filter(dentro));
  const todas = juntar(grossas, finos.flatMap((f) => f.cortesS));

  const beira = via.calcada.map((c) => c > 0) as [boolean, boolean];
  for (const lado of [1, -1] as const) {
    const linha = (k: number, lista: number[]): P3[] => lista.map((s) => {
      const { fora, alto } = p.perfil(s, lado);
      // a saia desce a partir de onde a borda estiver
      return noQuadro(p.quadro(s), lado * fora[k]!, k === 8 ? Math.min(alto[8]!, alto[7]! - 1.3) : alto[k]!);
    });
    const comGuia = beira[lado > 0 ? 0 : 1];
    const linhas = [2, 3, 4, 5, 6, 7, 8].map((k) => linha(k, grossas));
    // linhas[0] é o pé da guia: a segunda linha do corte
    if (comGuia) for (let k = 0; k < 3; k++) t.fita('guia', linhas[k]!, linhas[k + 1]!, undefined, undefined, (q, i) => [grossas[i]!, DOBRADO[k + q + 2]!]);
    else for (let k = 0; k < 5; k++) t.fita('terra', linhas[k]!, linhas[k + 1]!, undefined, [ACOSTAMENTO_DE_TERRA[k + 2]!, ACOSTAMENTO_DE_TERRA[k + 3]!]);
    // o lado de dentro de uma pista de avenida é canteiro central: guia e grama, não calçada de cimento
    if (comGuia && via.canteiro === lado) {
      t.fita('canteiro', linhas[3]!, linhas[4]!);
      t.fita('canteiro', linhas[4]!, linhas[5]!);
    } else if (comGuia) calcar(t, p, lado, donos[lado > 0 ? 0 : 1]!, grossas, linhas);
    // saia: tapa o vão entre a borda de fora e o terreno, que fica um pouco abaixo
    const q = p.quadro((s0 + s1) / 2);
    t.fita('saia', linhas[5]!, linhas[6]!, [q.nx * lado, 0, q.nz * lado], undefined, (q, i) => [grossas[i]!, NA_SAIA * (comGuia ? 1 : 2) + q]);
    // sarjeta: a beira do asfalto tem todas as fileiras, o pé da guia só as grossas
    const beirada = (k: 1 | 2, ss: readonly number[]) => (x: P3, i: number) => (comGuia ? t.ponto('sarjeta', x, [ss[i]!, DOBRADO[k]!]) : t.ponto(via.piso, x, undefined, naPista(ss[i]!, lado * (e + (k - 1) * SARJETA))));
    const a = linha(1, todas).map(beirada(1, todas));
    const b = linha(2, grossas).map(beirada(2, grossas));
    t.costurar(comGuia ? 'sarjeta' : via.piso, a, todas, b, grossas);
  }

  // asfalto: fileira simples (sarjeta, eixo, sarjeta) ou, dentro de um trecho com defeito, a grade fina dele
  let antes: { ids: number[]; us: number[] } | null = null;
  for (const s of todas) {
    const fino = finos.find((f) => s >= f.s0 - 1e-6 && s <= f.s1 + 1e-6);
    const us = fino ? fino.colunas : [-e, 0, e];
    const ids = us.map((u) => t.ponto(via.piso, p.em(s, u), undefined, naPista(s, u)));
    if (antes) t.costurar(via.piso, antes.ids, antes.us, ids, us);
    antes = { ids, us };
  }

  for (const d of via.defeitos) {
    if (d.tipo === 'remendo') {
      const c = cortesDefeito(d, via.g);
      const linhas = c.s.map((s) => c.u.map((u) => p.em(s, u, 0.005)));
      // de asfalto novo, ou da cor da rua quando já faz tempo
      const semente = sortear(via.trecho, Math.round(d.s * 10));
      const cor: P3 = [marcar({ idade: semente < 0.6 ? 'nova' : 'comum', g: 0, faixas: 0, vagas: [false, false], semente }), 0, 0];
      for (let i = 1; i < linhas.length; i++) t.fita('remendo', linhas[i - 1]!, linhas[i]!, undefined, cor);
    } else if (d.tipo === 'tampa') {
      const meio = t.ponto('tampa', p.em(d.s, d.lado, 0.004), [0.5, 0.5]);
      const roda = Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return t.ponto('tampa', p.em(d.s + Math.sin(a) * d.a * 0.98, d.lado + Math.cos(a) * d.a * 0.98, 0.004), [0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5]);
      });
      for (let i = 0; i < 12; i++) t.tri('tampa', meio, roda[i]!, roda[i + 1]!);
    }
  }
  return todas;
}

/** A calçada deste lado, lote a lote: cada um com o piso dele e, nas ruas que têm, a faixa de grama junto à guia. */
function calcar(t: Tecelao, p: Pista, lado: 1 | -1, donos: readonly Dono[], ss: readonly number[], linhas: readonly P3[][]): void {
  const { via } = p;
  const fora = foraDe(via.g, via.calcada[lado > 0 ? 0 : 1]);
  const meio = via.estacoes[via.estacoes.length >> 1]!;
  const verde = temCanteiro(via.tipo, via.nome, meio.x, meio.z);
  for (const d of donos) {
    const ks = ss.flatMap((s, k) => (s >= d.s0 - 0.04 && s <= d.s1 + 0.04 ? [k] : []));
    // linhas[3] é o fundo da guia, linhas[4] o meio da calçada e linhas[5] a divisa
    const fileira = (q: number, quais: readonly number[], grama = 0) => quais.map((k) => t.ponto('calcada', linhas[q]![k]!, [ss[k]!, fora[q + 2]! - via.g], [marcaDoPiso(d, grama), d.semente, fora[7]! - fora[q + 2]!]));
    const faixa = (q: number, quais: readonly number[], grama = 0) => t.costurar('calcada', fileira(q, quais, grama), quais, fileira(q + 1, quais, grama), quais);
    // há quem cimente a grama, e na entrada de carro ela nunca fica
    const cimentou = !verde || sortear(Math.floor(d.semente * 1e6), 7) < 0.3;
    faixa(4, ks, cimentou ? 0 : fora[6]! - via.g);
    if (cimentou) {
      faixa(3, ks);
      continue;
    }
    for (let i = 1; i < ks.length; i++) {
      const [a, b] = [ks[i - 1]!, ks[i]!];
      if (p.rebaixo((ss[a]! + ss[b]!) / 2, lado) > 0) faixa(3, [a, b]);
      else t.fita('canteiro', [linhas[3]![a]!, linhas[3]![b]!], [linhas[4]![a]!, linhas[4]![b]!]);
    }
  }
}
