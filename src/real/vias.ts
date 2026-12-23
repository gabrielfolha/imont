import { alturaDefeito, cortesDefeito } from './defeitos';
import type { Defeito, PecaVia, Predio } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { RAMPA_REBAIXO, SARJETA, type Quadro, altoDe, coroa, foraDe, noQuadro, quadroDe } from './perfil';
import { type Dono, donosDaCalcada, sortear, temCanteiro } from './pisos-calcada';

const entre = (v: number) => Math.min(1, Math.max(0, v));
const FOLGA_TINTA = 0.008;
/** Largura de cada faixa de rolamento pintada. */
const FAIXA = 3.1;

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
    let [quanto, nivel] = [0, 0];
    for (const c of this.via.rebaixos) {
      if (c.lado !== lado || c.nivel === undefined) continue;
      const r = 1 - entre((Math.abs(s - c.s) - c.largura / 2) / RAMPA_REBAIXO);
      if (r > quanto) [quanto, nivel] = [r, c.nivel];
    }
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

/** Guia, sarjeta, calçada e asfalto de uma peça de rua, com rebaixos, defeitos e pintura. `predios` são os donos das calçadas. */
export function tecerVia(t: Tecelao, via: PecaVia, predios: readonly Predio[] = []): void {
  const p = new Pista(via);
  const { s0, s1, e } = p;
  const dentro = (s: number) => s > s0 + 0.01 && s < s1 - 0.01;
  const finos = trechosFinos(p);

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
    for (let k = 0; k < (comGuia ? 3 : 5); k++) t.fita(comGuia ? 'guia' : 'terra', linhas[k]!, linhas[k + 1]!);
    if (comGuia) calcar(t, p, lado, donos[lado > 0 ? 0 : 1]!, grossas, linhas);
    // saia: tapa o vão entre a borda de fora e o terreno, que fica um pouco abaixo
    const q = p.quadro((s0 + s1) / 2);
    t.fita('saia', linhas[5]!, linhas[6]!, [q.nx * lado, 0, q.nz * lado]);
    // sarjeta: a beira do asfalto tem todas as fileiras, o pé da guia só as grossas
    const a = linha(1, todas).map((x) => t.ponto(comGuia ? 'sarjeta' : via.piso, x));
    const b = linha(2, grossas).map((x) => t.ponto(comGuia ? 'sarjeta' : via.piso, x));
    t.costurar(comGuia ? 'sarjeta' : via.piso, a, todas, b, grossas);
  }

  // asfalto: fileira simples (sarjeta, eixo, sarjeta) ou, dentro de um trecho com defeito, a grade fina dele
  let antes: { ids: number[]; us: number[] } | null = null;
  for (const s of todas) {
    const fino = finos.find((f) => s >= f.s0 - 1e-6 && s <= f.s1 + 1e-6);
    const us = fino ? fino.colunas : [-e, 0, e];
    const ids = us.map((u) => t.ponto(via.piso, p.em(s, u)));
    if (antes) t.costurar(via.piso, antes.ids, antes.us, ids, us);
    antes = { ids, us };
  }

  pintar(t, p, todas);
  for (const d of via.defeitos) {
    if (d.tipo === 'remendo') {
      const c = cortesDefeito(d, via.g);
      const linhas = c.s.map((s) => c.u.map((u) => p.em(s, u, 0.005)));
      for (let i = 1; i < linhas.length; i++) t.fita('remendo', linhas[i - 1]!, linhas[i]!);
    } else if (d.tipo === 'tampa') {
      const meio = t.ponto('tampa', p.em(d.s, d.lado, 0.004), [0.5, 0.5]);
      const roda = Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return t.ponto('tampa', p.em(d.s + Math.sin(a) * d.a * 0.98, d.lado + Math.cos(a) * d.a * 0.98, 0.004), [0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5]);
      });
      for (let i = 0; i < 12; i++) t.tri('tampa', meio, roda[i]!, roda[i + 1]!);
    }
  }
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
    const fileira = (q: number, quais: readonly number[]) => quais.map((k) => t.ponto('calcada', linhas[q]![k]!, [ss[k]!, fora[q + 2]! - via.g], [d.piso, d.semente, fora[7]! - fora[q + 2]!]));
    const faixa = (q: number, quais: readonly number[]) => t.costurar('calcada', fileira(q, quais), quais, fileira(q + 1, quais), quais);
    faixa(4, ks);
    // há quem cimente a grama, e na entrada de carro ela nunca fica
    if (!verde || sortear(Math.floor(d.semente * 1e6), 7) < 0.3) {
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

/** Faixa pintada entre s = a e s = b, de u0 a u1, quebrada em cada fileira da malha para assentar no asfalto. */
function tira(t: Tecelao, p: Pista, nome: NomeMalha, a: number, b: number, u0: number, u1: number, fileiras: readonly number[]): void {
  if (b - a < 0.05) return;
  const ss = [a, ...fileiras.filter((s) => s > a + 0.01 && s < b - 0.01), b];
  t.fita(nome, ss.map((s) => p.em(s, u0, FOLGA_TINTA)), ss.map((s) => p.em(s, u1, FOLGA_TINTA)));
}

function pintar(t: Tecelao, p: Pista, fileiras: readonly number[]): void {
  const { via, s0, s1, e } = p;
  if (via.piso === 'terra' || via.tipo === 'servico' || s1 - s0 < 3) return;
  const [ini, fim] = via.pontas;
  // perto do cruzamento: faixa de pedestre e linha de retenção tomam o lugar das linhas da pista
  const recuo = (ponta: typeof ini) => (!ponta.cruzamento ? 0 : ponta.faixaPedestre ? 5.2 : ponta.cede ? 7 : ponta.linhaPare ? 1.6 : 0.6);
  const [a, b] = [s0 + recuo(ini), s1 - recuo(fim)];
  const tracejar = (nome: NomeMalha, u: number, cheio: number, vao: number) => {
    const passo = cheio + vao;
    for (let k = Math.floor(a / passo); k * passo < b; k++) {
      const [x, y] = [Math.max(a, k * passo), Math.min(b, k * passo + cheio)];
      tira(t, p, nome, x, y, u - 0.06, u + 0.06, fileiras);
    }
  };
  const n = via.faixas;
  if (via.tipo === 'rodovia') {
    // linha de bordo contínua entre a faixa e o acostamento: 2,5 m de cada lado na pista simples; 0,6 m à esquerda e
    // 1,6 m à direita na alça de mão única (as medidas com que o preparo calcula a largura)
    const [esquerda, direita] = via.maoUnica ? [0.6, 1.6] : [2.5, 2.5];
    if (via.g * 2 > n * 3.2 + esquerda + direita) {
      tira(t, p, 'tintaBranca', a, b, via.g - esquerda - 0.06, via.g - esquerda + 0.06, fileiras);
      tira(t, p, 'tintaBranca', a, b, -via.g + direita - 0.06, -via.g + direita + 0.06, fileiras);
    }
  }
  if (!via.maoUnica && n >= 4) {
    // avenida de mão dupla com duas faixas ou mais por sentido: amarela dupla contínua no meio e branca tracejada entre
    // as faixas de cada lado
    tira(t, p, 'tintaAmarela', a, b, 0.07, 0.17, fileiras);
    tira(t, p, 'tintaAmarela', a, b, -0.17, -0.07, fileiras);
    const faixa = (e * 2) / n;
    for (let k = 1; k < n / 2; k++) for (const lado of [1, -1]) tracejar('tintaBranca', lado * k * faixa, 2, 4);
  } else if (!via.maoUnica && n >= 2) tracejar('tintaAmarela', 0, 2.6, 2.6);
  if (via.maoUnica && n >= 2) for (let k = 1; k < n; k++) tracejar('tintaBranca', (k - n / 2) * FAIXA, 2, 4);

  // seta no chão em cada faixa das ruas de mão única: é assim que se vê o sentido
  if (via.maoUnica && b - a > 14) {
    const s = (a + b) / 2 - 1.5;
    for (let k = 0; k < n; k++) {
      const u = n === 1 ? 0 : (k + 0.5 - n / 2) * FAIXA;
      if (Math.abs(u) > e - 0.6) continue;
      tira(t, p, 'tintaBranca', s, s + 1.7, u - 0.075, u + 0.075, fileiras);
      const ponta = t.ponto('tintaBranca', p.em(s + 2.9, u, FOLGA_TINTA));
      t.tri('tintaBranca', t.ponto('tintaBranca', p.em(s + 1.7, u - 0.38, FOLGA_TINTA)), t.ponto('tintaBranca', p.em(s + 1.7, u + 0.38, FOLGA_TINTA)), ponta);
    }
  }

  // nas pontas: quem chega ao cruzamento anda no sentido das estações no fim e contra elas no começo
  for (const [ponta, base, sentido] of [[ini, s0, 1], [fim, s1, -1]] as const) {
    if (!ponta.cruzamento || s1 - s0 < 8) continue;
    const de = (d: number) => base + sentido * d;
    const ordem = (x: number, y: number): [number, number] => (x < y ? [x, y] : [y, x]);
    if (ponta.faixaPedestre) {
      for (let u = -e + 0.35; u + 0.45 < e - 0.2; u += 0.9) tira(t, p, 'tintaBranca', ...ordem(de(0.7), de(3.7)), u, u + 0.45, fileiras);
    }
    if (ponta.linhaPare) {
      const d = ponta.faixaPedestre ? 4.3 : 0.7;
      // só na mão de quem chega: a direita de quem vai para o cruzamento
      const chega = sentido < 0 ? 1 : -1;
      if (via.maoUnica && chega < 0) continue;
      const [u0, u1] = via.maoUnica ? [-e + 0.2, e - 0.2] : chega > 0 ? [-e + 0.2, -0.1] : [0.1, e - 0.2];
      tira(t, p, 'tintaBranca', ...ordem(de(d), de(d + 0.4)), u0, u1, fileiras);
    }
    if (ponta.cede) {
      // dê a preferência: linha tracejada grossa na mão de quem chega, e o triângulo deitado antes dela
      const chega = sentido < 0 ? 1 : -1;
      if (via.maoUnica && chega < 0) continue;
      const [u0, u1] = via.maoUnica ? [-e + 0.2, e - 0.2] : chega > 0 ? [-e + 0.2, -0.1] : [0.1, e - 0.2];
      for (let u = u0; u + 0.5 <= u1 + 0.01; u += 0.9) tira(t, p, 'tintaBranca', ...ordem(de(0.5), de(0.9)), u, u + 0.5, fileiras);
      if (!via.maoUnica && chega > 0 && s1 - s0 > 16) {
        // a ilha divisora pintada entre quem entra e quem sai: um bico zebrado que abre até a boca
        const meia = (d: number) => 0.12 + ((9 - d) / 9) * 0.75;
        const ponto = (d: number, lado: number) => p.em(de(d), lado * meia(d), FOLGA_TINTA);
        for (const lado of [1, -1]) {
          for (let d = 0.4; d < 8.9; d += 1.7) t.fita('tintaBranca', [p.em(de(d), lado * (meia(d) - 0.1), FOLGA_TINTA), p.em(de(Math.min(9, d + 1.7)), lado * (meia(Math.min(9, d + 1.7)) - 0.1), FOLGA_TINTA)], [ponto(d, lado), ponto(Math.min(9, d + 1.7), lado)]);
        }
        for (let d = 0.9; d < 7; d += 1.5) t.fita('tintaBranca', [ponto(d, -1), ponto(d + 0.9, 1)], [ponto(d + 0.3, -1), ponto(d + 1.2, 1)]);
      }
      const um = (u0 + u1) / 2;
      if (u1 - u0 > 2) {
        // o bico aponta para quem chega
        const [bico, base] = [de(6.2), de(3.2)];
        const fora = [t.ponto('tintaBranca', p.em(bico, um, FOLGA_TINTA)), t.ponto('tintaBranca', p.em(base, um - 0.7, FOLGA_TINTA)), t.ponto('tintaBranca', p.em(base, um + 0.7, FOLGA_TINTA))];
        const dentro = [t.ponto('tintaBranca', p.em(bico + (base - bico) * 0.3, um, FOLGA_TINTA)), t.ponto('tintaBranca', p.em(base - (base - bico) * 0.08, um - 0.48, FOLGA_TINTA)), t.ponto('tintaBranca', p.em(base - (base - bico) * 0.08, um + 0.48, FOLGA_TINTA))];
        for (let k = 0; k < 3; k++) {
          const q = (k + 1) % 3;
          t.tri('tintaBranca', fora[k]!, fora[q]!, dentro[k]!);
          t.tri('tintaBranca', fora[q]!, dentro[q]!, dentro[k]!);
        }
      }
    }
  }
}
