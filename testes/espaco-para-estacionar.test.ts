import { describe, expect, it } from 'vitest';
import { type CarroVisto, encostados } from '../src/pessoas/mente/transito-perto';
import { montarBairro } from '../src/transito/bairro';
import type { NaLinha } from '../src/transito/linha';
import { type Caixa, type Manobra, caixaNoEixo, entrar } from '../src/transito/manobra';
import type { Motorista } from '../src/transito/motorista';
import type { Via } from '../src/transito/rede';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { daGente } from './apoio-jogador';
import { caixa, encostam } from './apoio-transito';

/** Uma esquina de quatro pontas em z = 0, com a rua que interessa saindo dela para +Z. */
function esquina(pista: number, carros: number, semente = 1): { t: Transito; ida: Via } {
  const rua = { pista, calcada: 2.5 };
  const t = new Transito(
    montarBairro(
      [{ id: 'a', x: 0, z: -120 }, { id: 'b', x: 0, z: 0 }, { id: 'c', x: 0, z: 200 }, { id: 'd', x: -120, z: 0 }, { id: 'e', x: 120, z: 0 }],
      [{ id: 'q', de: 'a', ate: 'b', ...rua }, { id: 'r', de: 'b', ate: 'c', ...rua }, { id: 't', de: 'd', ate: 'b', ...rua }, { id: 'u', de: 'b', ate: 'e', ...rua }],
    ),
    semente,
  );
  t.entradas.escondido = () => false;
  for (let i = 0; i < carros; i++) t.entradas.fora.delete(t.por());
  return { t, ida: t.rede.vias.get('r:ida')! };
}

/** Quem joga: vem pela faixa com a seta ligada, passa da vaga, engata a ré e entra nela, parando se há alguém atrás. */
class Estaciona {
  s: number;
  v: number;
  /** Segundos sem ter para onde ir. */
  semEspaco = 0;
  /** Onde ele para, já passado da vaga, para entrar de ré. */
  private readonly para: number;
  private manobra: Manobra | null = null;
  private re = false;

  constructor(private readonly t: Transito, private readonly dele: Motorista['veiculo'], private readonly via: Via, private readonly vaga: NaLinha, private readonly bate: (c: Caixa) => boolean, private readonly lado: number, s: number, private readonly comSeta = true) {
    [this.s, this.v] = [s, 7];
    const { s: ali } = via.linha.achar(vaga.x, vaga.z);
    this.para = [5.8, 6.6, 7.6, 8.8, 10].map((d) => ali + d + dele.entreEixos + dele.balanco).find((q) => this.entra(this.em(q)))!;
  }

  private entra(daqui: NaLinha): Manobra | null {
    return entrar(this.dele, { frontal: false, recuo: 0, s: 0, de: 0, ate: 0, abre: false, lado: -1 }, daqui, this.vaga, this.bate);
  }

  /** O eixo de trás com o para-choque da frente neste metro da faixa, rente aos carros parados. */
  private em(s: number): NaLinha {
    const p = this.via.linha.em(s - this.dele.entreEixos - this.dele.balanco);
    return { x: p.x + Math.cos(p.rumo) * this.lado, z: p.z - Math.sin(p.rumo) * this.lado, rumo: p.rumo };
  }

  private get eixo(): NaLinha {
    return this.manobra?.em() ?? this.em(this.s);
  }

  get acabou(): boolean {
    return this.manobra?.acabou ?? false;
  }

  get visto(): CarroVisto & { forma: Caixa } {
    const forma = caixaNoEixo(this.dele, this.eixo);
    const v = this.manobra ? (this.manobra.re ? -1 : 1) * this.manobra.v : this.v;
    return { forma, vx: Math.sin(forma.rumo) * v, vz: Math.cos(forma.rumo) * v, re: this.re, seta: this.comSeta && !this.acabou ? -1 : 0 };
  }

  passo(): void {
    if (!this.manobra) {
      const falta = this.para - this.s;
      this.v = Math.min(7, Math.sqrt(2 * 2 * Math.max(0, falta)));
      this.s += this.v * PASSO_RUA;
      if (falta > 0.05) return;
      this.re = true;
      this.manobra = this.entra(this.eixo);
      return;
    }
    const carros = this.t.motoristas.filter((m) => this.t.naRua(m)).map(caixa);
    let livre = 9;
    for (const d of [1.6, 1.2, 0.8, 0.4]) if (carros.some((c) => encostados(caixaNoEixo(this.dele, this.manobra!.em(d)), c, 0.1))) livre = d - 0.1;
    this.manobra.passo(PASSO_RUA, livre);
    this.re = this.manobra.re && !this.manobra.acabou;
    if (livre < 0.45) this.semEspaco += PASSO_RUA;
  }
}

describe('quem joga vai estacionar', () => {
  /** A vaga no canto direito, entre dois carros parados. */
  function cena(pista: number, carros: number, semente = 1) {
    const { t, ida } = esquina(pista, carros, semente);
    const lado = -(pista / 4 - 1.05);
    const na = (s: number): NaLinha => {
      const p = ida.linha.em(s);
      return { x: p.x + Math.cos(p.rumo) * lado, z: p.z - Math.sin(p.rumo) * lado, rumo: p.rumo };
    };
    const vizinhos = [44, 57].map((s): Caixa => ({ tipo: 'caixa', ...na(s), hx: 0.86, hz: 2.1 }));
    t.parados = () => vizinhos;
    return { t, ida, lado: lado + 2.1, vaga: na(49.2), bate: (c: Caixa) => vizinhos.some((v) => encostados(c, v, 0.1)) };
  }

  it.each([[8, 1, true], [8, 3, true], [8, 3, false], [9.5, 2, true], [7.2, 2, true]])('rua de %f m, %i atrás dele, seta %s: tem espaço para a baliza e depois todos passam', (pista, atras, seta) => {
    const { t, ida, lado, vaga, bate } = cena(pista, atras);
    const eu = new Estaciona(t, t.motoristas[0]!.veiculo, ida, vaga, bate, lado, 22, seta);
    t.motoristas.forEach((m, i) => (m.largar('r:ida', 14 - i * 8, 6)));
    const passou = new Map<Motorista, number>();
    let [fim, perto] = [0, 99];
    for (let k = 0; k < 90 / PASSO_RUA; k++) {
      if (!eu.acabou) eu.passo();
      else fim ||= t.tempo;
      t.estorvos = daGente(t, [eu.visto]);
      t.avancar(PASSO_RUA + 1e-9);
      for (const m of t.motoristas) {
        if (!t.naRua(m) || passou.has(m)) continue;
        expect(encostam(caixa(m), eu.visto.forma), `carro ${m.id} aos ${t.tempo.toFixed(1)} s`).toBe(false);
        if (m.trecho(m.s).via.id === 'r:ida' && m.pose.z > 80) passou.set(m, t.tempo);
        else if (!eu.acabou && eu.visto.re) perto = Math.min(perto, eu.visto.forma.z - eu.visto.forma.hz - (m.pose.z + m.veiculo.comprimento / 2));
      }
    }
    console.log(`rua ${pista}, ${atras} atrás, seta ${seta}: estacionou em ${fim.toFixed(0)} s, ${eu.semEspaco.toFixed(1)} s sem espaço, o mais perto a ${perto.toFixed(1)} m; passaram em ${[...passou.values()].map((x) => x.toFixed(0)).join(', ')} s`);
    expect(fim).toBeGreaterThan(0);
    expect(eu.semEspaco).toBeLessThan(4);
    expect(passou.size).toBe(atras);
  }, 60_000);

  /** O carro de quem joga, com a traseira neste z. */
  const deQuemJoga = (x: number, z: number): Caixa => ({ tipo: 'caixa', x, z: z + 2.05, rumo: 0, hx: 0.87, hz: 2.05 });
  const ate = (m: Motorista, f: Caixa) => f.z - f.hz - (m.pose.z + m.veiculo.comprimento / 2);
  const ninguemEncosta = (t: Transito) => t.motoristas.forEach((a, i) => t.motoristas.slice(i + 1).forEach((b) => expect(encostam(caixa(a), caixa(b)), `${a.id} e ${b.id}`).toBe(false)));

  it.each([1, 3])('parado com %i na fila, o primeiro colado na traseira, engata a ré: em seis segundos há espaço', (fila) => {
    const { t, ida } = esquina(8, fila);
    const forma = deQuemJoga(ida.linha.em(10).x, 40);
    let frente = 39.5 - ida.linha.em(0).z;
    for (const m of t.motoristas) {
      m.largar('r:ida', frente);
      frente -= m.veiculo.comprimento + 0.8;
    }
    const rodar = (segundos: number, re: boolean) => {
      for (let k = 0; k < segundos / PASSO_RUA; k++) {
        t.estorvos = daGente(t, [{ forma, vx: 0, vz: 0, re, seta: 0 }]);
        t.avancar(PASSO_RUA + 1e-9);
        ninguemEncosta(t);
      }
    };
    rodar(1, false);
    const antes = ate(t.motoristas[0]!, forma);
    rodar(6, true);
    const depois = ate(t.motoristas[0]!, forma);
    console.log(`fila de ${fila}: ${antes.toFixed(1)} m antes, ${depois.toFixed(1)} m seis segundos depois da ré`);
    expect(antes).toBeLessThan(1);
    expect(depois).toBeGreaterThan(4);
  });

  it.each([1, 2, 3])('logo depois da esquina, com %i que vieram atrás dele: volta oito metros de ré quase sem esperar', (fila) => {
    const { t, ida } = esquina(8, fila);
    const { x, z: comeco } = ida.linha.em(0);
    let forma = deQuemJoga(x, comeco + 10);
    const vem = t.rede.vias.get('q:ida')!;
    let frente = vem.linha.total - 6;
    for (const m of t.motoristas) {
      do m.largar(vem.id, frente, 5);
      while (!m.rota.some((q) => q.via === ida));
      frente -= m.veiculo.comprimento + 5;
    }
    const passo = (re: boolean, v: number) => {
      forma = deQuemJoga(x, forma.z - forma.hz + v * PASSO_RUA);
      t.estorvos = daGente(t, [{ forma, vx: 0, vz: v, re, seta: 0 }]);
      t.avancar(PASSO_RUA + 1e-9);
      ninguemEncosta(t);
    };
    for (let k = 0; k < 8 / PASSO_RUA; k++) passo(false, 0);
    const [antes, daqui] = [ate(t.motoristas[0]!, forma), forma.z];
    let segundos = 0;
    for (; daqui - forma.z < 8 && segundos < 60; segundos += PASSO_RUA) passo(true, t.motoristas.some((m) => Math.abs(m.pose.x - x) < 2 && ate(m, forma) > -3 && ate(m, forma) < 0.6) ? 0 : -1.2);
    console.log(`fila de ${fila}: ${antes.toFixed(1)} m antes; oito metros de ré em ${segundos.toFixed(1)} s`);
    expect(antes).toBeLessThan(6.5);
    expect(segundos).toBeLessThan(16);
  });

  it.each([1, 3])('a passo rente à guia, de seta ligada, à procura da vaga: os %i de trás passam por ele', (fila) => {
    const { t, ida } = esquina(8, fila);
    // rente à guia da direita
    let forma = deQuemJoga(ida.linha.em(10).x - 0.9, ida.linha.em(0).z + 24);
    let frente = 18;
    for (const m of t.motoristas) {
      m.largar('r:ida', frente, 1);
      frente -= m.veiculo.comprimento + 1.5;
    }
    const passou = new Map<Motorista, number>();
    for (let k = 0; k < 60 / PASSO_RUA && passou.size < fila; k++) {
      forma = deQuemJoga(forma.x, forma.z - forma.hz + 0.55 * PASSO_RUA);
      t.estorvos = daGente(t, [{ forma, vx: 0, vz: 0.55, re: false, seta: -1 }]);
      t.avancar(PASSO_RUA + 1e-9);
      ninguemEncosta(t);
      for (const m of t.motoristas) {
        if (passou.has(m)) continue;
        expect(encostam(caixa(m), forma), `carro ${m.id} aos ${t.tempo.toFixed(1)} s`).toBe(false);
        if (m.pose.z - m.veiculo.comprimento / 2 > forma.z + forma.hz) passou.set(m, t.tempo);
      }
    }
    console.log(`a passo, fila de ${fila}: passaram em ${[...passou.values()].map((x) => x.toFixed(0)).join(', ')} s`);
    expect(passou.size).toBe(fila);
  });
});

it('de nariz com quem joga no meio do cruzamento: volta de ré para a rua de onde veio', () => {
  const { t } = esquina(8, 1);
  const m = t.motoristas[0]!;
  const vem = t.rede.vias.get('q:ida')!;
  do m.largar(vem.id, vem.linha.total - 12, 5);
  while (m.rota[1]!.via.passa!.vira !== 0);
  const meio = m.rota[1]!;
  // só aparece quando ele já está com a traseira dentro
  for (let k = 0; k < 20 / PASSO_RUA && m.s - m.veiculo.comprimento < meio.ini + 0.2; k++) t.avancar(PASSO_RUA + 1e-9);
  expect(m.passes.has(meio)).toBe(true);
  m.v = 0;
  const { x, z } = m.pose;
  const forma: Caixa = { tipo: 'caixa', x, z: z + m.veiculo.comprimento / 2 + 2.05 + 1, rumo: Math.PI, hx: 0.87, hz: 2.05 };
  expect(t.darRe(m, 8)).toBeGreaterThan(6);
  for (let k = 0; k < 12 / PASSO_RUA && m.recua; k++) {
    t.estorvos = daGente(t, [{ forma, vx: 0, vz: 0 }]);
    t.avancar(PASSO_RUA + 1e-9);
  }
  expect(m.recua).toBeNull();
  expect(z - m.pose.z).toBeGreaterThan(6);
});
