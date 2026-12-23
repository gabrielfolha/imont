import { describe, expect, it } from 'vitest';
import { Ruas } from '../src/historia/ruas';
import { type CarroVisto, encostados } from '../src/pessoas/mente/transito-perto';
import { montarBairro } from '../src/transito/bairro';
import type { P2 } from '../src/transito/linha';
import { type Caixa, entrar, planejar, sair } from '../src/transito/manobra';
import type { Motorista } from '../src/transito/motorista';
import type { Bairro, Via } from '../src/transito/rede';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { MOFA, QuemJoga, Relogio, daGente, encostar } from './apoio-jogador';
import { caixa, encostam } from './apoio-transito';
import { type CidadeViva, cidadeViva } from './apoio-vida';

/** Uma rua reta ao longo de Z, com os carros entrando pelas duas pontas; de mão única, só por uma. */
function ruaReta(pista: number, total: number, carros: number, semente: number, maoUnica = false): Transito {
  const t = new Transito(montarBairro([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: total }], [{ id: 'r', de: 'a', ate: 'b', pista, calcada: 2, maoUnica }]), semente);
  for (let i = 0; i < carros; i++) t.por();
  return t;
}

describe('de frente com quem joga, numa rua de duas mãos sem faixa pintada', () => {
  // quanto o carro dele passa do meio da rua para a esquerda
  it.each([[7.2, 0.3], [7.2, 0.8], [6.4, 0.5]])('rua de %f m, ele %f m para lá do meio: dez minutos e ninguém mofa', (pista, meio) => {
    const t = ruaReta(pista, 200, 7, 3);
    const faixa = -pista / 4;
    // sai para passar um carro parado, e volta para a faixa dele depois de um bom pedaço
    const eu = new QuemJoga(t, [[faixa, 2], [faixa, 60], [meio, 72], [meio, 88], [faixa, 100], [faixa, 198]]);
    const r = new Relogio(t);
    let encostou = 0;
    for (let k = 0; k < 600 / PASSO_RUA; k++) {
      eu.passo();
      t.estorvos = daGente(t, [eu.visto]);
      t.avancar(PASSO_RUA + 1e-9);
      r.olhar();
      if (t.motoristas.some((m) => t.naRua(m) && encostam(caixa(m), eu.visto.forma))) encostou++;
    }
    console.log(`rua ${pista}, meio ${meio}: ele deu ${eu.voltas} voltas, ficou no máximo ${eu.pior.toFixed(0)} s parado; os outros ${r.pior.toFixed(0)} s; encostados ${(encostou * PASSO_RUA).toFixed(1)} s`);
    expect(r.problemas).toEqual([]);
    expect(eu.pior).toBeLessThan(MOFA);
    expect(eu.voltas).toBeGreaterThan(4);
  }, 60_000);

  it('parado na contramão, nariz com nariz, com fila atrás do outro e a outra faixa livre: todos passam', () => {
    // logo depois do cruzamento, numa rua larga com faixa pintada
    const t = ruaReta(8.8, 200, 7, 2);
    t.entradas.escondido = () => false;
    const eu: CarroVisto = { forma: { tipo: 'caixa', x: 2.2, z: 40, rumo: 0, hx: 0.87, hz: 2.05 }, vx: 0, vz: 0 };
    const faltam = new Set(t.motoristas.slice(0, 6));
    t.motoristas.forEach((m, i) => {
      t.entradas.fora.delete(m);
      m.largar('r:volta', 156 - i * 6.2 - m.veiculo.comprimento, 0);
    });
    const r = new Relogio(t);
    let buzina = 0;
    t.ouvintes.add((e) => e.tipo === 'buzina' && buzina++);
    let passaram = 0;
    for (let k = 0; k < 150 / PASSO_RUA; k++) {
      t.estorvos = daGente(t, [eu]);
      t.avancar(PASSO_RUA + 1e-9);
      r.olhar();
      for (const m of faltam) {
        expect(encostam(caixa(m), eu.forma), `carro ${m.id}`).toBe(false);
        if (m.pose.z < 34) passaram = Math.max(passaram, (faltam.delete(m), t.tempo));
      }
    }
    console.log(`os seis passaram em ${passaram.toFixed(0)} s, o mais parado ${r.pior.toFixed(0)} s, ${buzina} buzinas`);
    expect([...faltam].map((m) => m.id)).toEqual([]);
    expect(r.problemas).toEqual([]);
    expect(buzina).toBeGreaterThan(0);
  });

  it('parado bem no meio da rua, de frente: em poucos segundos o outro procura por onde passar, ou dá ré e espera no canto', () => {
    const t = ruaReta(6, 160, 1, 1);
    t.entradas.escondido = () => false;
    const m = t.motoristas[0]!;
    t.entradas.fora.delete(m);
    m.largar('r:volta', 20, 6);
    // carros parados dos dois lados: não cabem dois
    const parados = [70, 75, 80, 85].flatMap((z) => [1, -1].map((l) => ({ tipo: 'caixa' as const, x: l * 2, z, rumo: 0, hx: 0.85, hz: 2.1 })));
    t.parados = () => parados;
    const eu = { forma: { tipo: 'caixa' as const, x: 0, z: 78, rumo: 0, hx: 0.8, hz: 2.05 }, vx: 0, vz: 0 };
    t.estorvos = daGente(t, [eu]);
    let [menor, viu, saiu] = [Infinity, 0, 0];
    for (let k = 0; k < 40 / PASSO_RUA; k++) {
      t.avancar(PASSO_RUA + 1e-9);
      expect(encostam(caixa(m), eu.forma)).toBe(false);
      const longe = m.pose.z - eu.forma.z;
      menor = Math.min(menor, longe);
      if (m.v < 0.1 && !viu) viu = t.tempo;
      if (m.recua && !saiu) saiu = t.tempo;
    }
    // não entrou no aperto com ele lá dentro, ou entrou e saiu de ré
    expect(menor > 9 || (saiu > 0 && saiu - viu < 6), `parou aos ${viu.toFixed(1)} s, ré aos ${saiu.toFixed(1)} s, chegou a ${menor.toFixed(1)} m`).toBe(true);
  });
});

describe('quem joga no caminho de uma baliza', () => {
  // de mão única, com carro parado só do lado esquerdo
  const RUA = 5.2;
  const vizinhos = [93.9, 106.2].map((z): Caixa => ({ tipo: 'caixa', x: RUA / 2 - 0.95, z, rumo: 0, hx: 0.86, hz: 2.1 }));
  const bate = (c: Caixa) => vizinhos.some((v) => encostados(c, v, 0.1));
  /** O eixo de trás do carro parado na vaga, entre os dois vizinhos. */
  const vaga = { x: RUA / 2 - 0.95, z: 98.8, rumo: 0 };
  function rua(): { t: Transito; m: Motorista; via: Via } {
    const t = ruaReta(RUA, 200, 1, 1, true);
    t.entradas.escondido = () => false;
    t.parados = () => vizinhos;
    const m = t.motoristas[0]!;
    t.entradas.fora.delete(m);
    return { t, m, via: t.rede.vias.get('r:ida')! };
  }

  it('parou colado atrás de quem ia entrar de ré: o outro larga a vaga e segue, e os dois vão embora', () => {
    const { t, m, via } = rua();
    m.largar('r:ida', 70, 5);
    const plano = planejar(m.veiculo, vaga, via, bate)!;
    expect(plano.frontal).toBe(false);
    let comecou = 0;
    m.chegada = {
      via: via.id, plano,
      comecar: () => {
        Object.assign(m, { manobra: entrar(m.veiculo, plano, m.eixos()[1], vaga, bate, m.v), ocupa: [{ via: via.id, de: plano.de, ate: plano.ate }] });
        comecou = t.tempo;
        return 'foi';
      },
    };
    const { x } = via.linha.em(0);
    const eu = new QuemJoga(t, [[x, 55], [x, 190]], 6);
    for (let k = 0; k < 60 / PASSO_RUA && !eu.voltas; k++) {
      eu.passo();
      t.estorvos = daGente(t, [eu.visto]);
      t.avancar(PASSO_RUA + 1e-9);
      if (t.naRua(m)) expect(encostam(caixa(m), eu.visto.forma)).toBe(false);
    }
    expect(comecou).toBeGreaterThan(0);
    expect(eu.voltas).toBe(1);
    expect(eu.pior).toBeLessThan(15);
  });

  it('parou na frente de quem ia sair da vaga: ele espera nela sem fechar a rua, e sai quando abre', () => {
    const { t, m, via } = rua();
    const plano = planejar(m.veiculo, vaga, via, bate, true)!;
    t.estacionar(m, via, plano.s, sair(m.veiculo, plano, vaga, via)!);
    m.naVaga = m.manobra!.presa = false;
    m.ocupa = [{ via: via.id, de: plano.de, ate: plano.ate }];
    const eu = { forma: { tipo: 'caixa' as const, x: via.linha.em(0).x, z: 103, rumo: 0, hx: 0.87, hz: 2.05 }, vx: 0, vz: 0 };
    const passar = (segundos: number, quem: CarroVisto[]) => {
      for (let k = 0; k < segundos / PASSO_RUA; k++) {
        t.estorvos = daGente(t, quem);
        t.avancar(PASSO_RUA + 1e-9);
        if (quem.length) expect(encostam(caixa(m), eu.forma)).toBe(false);
      }
    };
    passar(15, [eu]);
    expect(m.ocupa).toEqual([]);
    passar(20, []);
    expect(m.manobra?.acabou ?? true).toBe(true);
    expect(Math.abs(caixa(m).x - via.linha.em(0).x)).toBeLessThan(0.5);
  });
});

describe('saída de estacionamento numa avenida', () => {
  /** Uma avenida de mão única com duas faixas, um sinal no fim e uma guia rebaixada a 60 m dele. */
  function avenida(): { b: Bairro; s: number } {
    const b = montarBairro(
      [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 200, farol: { verde: 13, pes: 8 } }, { id: 'c', x: 0, z: 320 }, { id: 'd', x: 90, z: 200 }, { id: 'e', x: -90, z: 200 }],
      [{ id: 'r', de: 'a', ate: 'b', pista: 6.6, calcada: 3, maoUnica: true, faixas: 2 }, { id: 'q', de: 'b', ate: 'c', pista: 6.6, calcada: 3, maoUnica: true, faixas: 2 }, { id: 't', de: 'e', ate: 'b', pista: 8, calcada: 3 }, { id: 'u', de: 'b', ate: 'd', pista: 8, calcada: 3 }],
    );
    const vias = b.vias as Map<string, Via>;
    const s = 130;
    for (const id of ['r:ida', 'r:ida2']) vias.set(id, { ...vias.get(id)!, bocas: [{ s, meia: 2.4 }] });
    return { b, s };
  }

  it('com a fila do sinal até lá: a frente da saída fica livre, e quem põe o nariz para fora sai', () => {
    const { b } = avenida();
    const t = new Transito(b, 5);
    for (let i = 0; i < 26; i++) t.por();
    // sai do lote, vira à direita e segue pela faixa da direita
    const x = b.vias.get('r:ida')!.linha.em(0).x;
    const eu = new QuemJoga(t, [[-12, 130], [-4.6, 130], [-2.9, 131], [x - 0.3, 133], [x, 136], [x, 175]], 2.2, 0.9);
    const r = new Relogio(t);
    let [fechada, fila, esperas] = [0, 0, 0];
    for (let k = 0; k < 600 / PASSO_RUA; k++) {
      eu.passo();
      t.estorvos = daGente(t, [eu.visto]);
      t.avancar(PASSO_RUA + 1e-9);
      r.olhar();
      const parados = t.motoristas.filter((m) => t.naRua(m) && m.v < 0.1 && Math.abs(m.pose.x) < 3.3 && m.pose.z < 190);
      if (parados.some((m) => m.pose.z > 135) && parados.some((m) => m.pose.z < 122)) fila++;
      if (parados.some((m) => Math.abs(m.pose.z - 130) < 2)) fechada++;
      if (eu.parado > 0) esperas++;
    }
    console.log(`saiu ${eu.voltas} vezes, esperou no máximo ${eu.pior.toFixed(0)} s; fila passando da saída ${(fila * PASSO_RUA).toFixed(0)} s, saída fechada ${(fechada * PASSO_RUA).toFixed(0)} s; os outros, ${r.pior.toFixed(0)} s parados fora do sinal`);
    expect(r.problemas).toEqual([]);
    expect(eu.voltas).toBeGreaterThan(8);
    expect(eu.pior).toBeLessThan(MOFA);
    expect(fechada).toBeLessThan(fila * 0.05 + 30);
    expect(esperas).toBeGreaterThan(0);
  }, 60_000);
});

describe('quem levou uma encostada segue viagem', () => {
  /** Uma rua com sinal, e a fila parada nele. */
  function noSinal(): { t: Transito; m: Motorista; atras: Motorista } {
    const b = montarBairro(
      [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 120, farol: { verde: 13, pes: 8 } }, { id: 'c', x: 0, z: 240 }, { id: 'd', x: 90, z: 120 }, { id: 'e', x: -90, z: 120 }],
      [{ id: 'r', de: 'a', ate: 'b', pista: 7.6, calcada: 3 }, { id: 'q', de: 'b', ate: 'c', pista: 7.6, calcada: 3 }, { id: 't', de: 'e', ate: 'b', pista: 8, calcada: 3 }, { id: 'u', de: 'b', ate: 'd', pista: 8, calcada: 3 }],
    );
    const t = new Transito(b, 2);
    t.entradas.escondido = () => false;
    const [m, atras] = [t.por(), t.por()];
    // o sinal acabou de fechar para eles
    const cor = () => t.cor(b.vias.get(b.vias.get('r:ida')!.depois[0]!)!);
    while (cor() === 'verde') t.avancar(PASSO_RUA + 1e-9);
    while (cor() !== 'vermelho') t.avancar(PASSO_RUA + 1e-9);
    for (const [q, s] of [[m, 60], [atras, 45]] as const) {
      t.entradas.fora.delete(q);
      q.largar('r:ida', s, 5);
    }
    for (let k = 0; k < 60 / PASSO_RUA && !(m.v < 0.05 && m.s > 80 && atras.v < 0.05); k++) t.avancar(PASSO_RUA + 1e-9);
    expect(m.v).toBeLessThan(0.05);
    return { t, m, atras };
  }

  it.each(['atrás', 'do lado'])('com quem joga ainda encostado %s', (onde) => {
    const { t, m } = noSinal();
    const { x, z, rumo } = m.pose;
    const eu = onde === 'atrás' ? { x, z: z - m.veiculo.comprimento / 2 - 2.06, rumo } : { x: x - 1.7, z: z - 1, rumo };
    const visto: CarroVisto = { forma: { tipo: 'caixa', ...eu, hx: 0.85, hz: 2.05 }, vx: 0, vz: 0 };
    const tentar = encostar(t, m);
    const s = m.s;
    let anda = 0;
    for (let k = 0; k < 90 / PASSO_RUA && !anda; k++) {
      t.estorvos = daGente(t, [visto]);
      t.avancar(PASSO_RUA + 1e-9);
      tentar();
      if (!m.solto && m.s > s + 6) anda = k * PASSO_RUA;
    }
    expect(anda, 'foi embora').toBeGreaterThan(0);
    // o susto, e no máximo um ciclo do sinal
    expect(anda).toBeLessThan(75);
  });

  it('com a fila a dois metros atrás dele', () => {
    const { t, m, atras } = noSinal();
    expect(m.s - m.veiculo.comprimento - atras.s).toBeLessThan(3);
    const tentar = encostar(t, m);
    const s = m.s;
    for (let k = 0; k < 75 / PASSO_RUA; k++) {
      t.estorvos = daGente(t, []);
      t.avancar(PASSO_RUA + 1e-9);
      tentar();
    }
    expect(m.solto).toBeNull();
    expect(m.s === s && t.naRua(m)).toBe(false);
  });

  it('de nariz com quem joga: volta de ré, e não fica encostado', () => {
    const t = ruaReta(6.4, 160, 1, 1);
    t.entradas.escondido = () => false;
    const m = t.motoristas[0]!;
    t.entradas.fora.delete(m);
    m.largar('r:volta', 70, 0);
    const { x, z } = m.pose;
    const visto: CarroVisto = { forma: { tipo: 'caixa', x: x - 0.4, z: z - m.veiculo.comprimento / 2 - 2.04, rumo: 0, hx: 0.85, hz: 2.05 }, vx: 0, vz: 0 };
    const tentar = encostar(t, m);
    for (let k = 0; k < 20 / PASSO_RUA; k++) {
      t.estorvos = daGente(t, [visto]);
      t.avancar(PASSO_RUA + 1e-9);
      tentar();
    }
    expect(m.solto).toBeNull();
    expect(Math.hypot(m.pose.x - x, m.pose.z - z)).toBeGreaterThan(2);
  });
});

describe('na cidade, dez minutos', () => {
  const vida = (c: CidadeViva, eu: QuemJoga | null = null) => {
    const r = new Relogio(c.transito);
    for (let k = 0; k < 600 / PASSO_RUA; k++) {
      eu?.passo();
      c.passo(PASSO_RUA, eu ? [eu.visto] : []);
      r.olhar();
    }
    return r;
  };

  /** De um ponto a outro pelas ruas, como manda o mapa do jogo, parando nos sinais e atrás de quem está na frente. */
  function viagem(de: P2, ate: P2, semente: number, minutos: number, segundos: number) {
    const c = cidadeViva({ x: (de[0] + ate[0]) / 2, z: (de[1] + ate[1]) / 2, semente, minutos });
    const { transito: t } = c;
    const ruas = new Ruas(c.cidade.vias, c.cidade.cruzamentos);
    const pontos = ruas.pontos(ruas.rota(ruas.perto(...de)!, ruas.perto(...ate)!)!).filter((p, i, l) => i === 0 || p.m > l[i - 1]!.m + 0.01);
    const eu = new QuemJoga(t, pontos.map((p): P2 => [p.x, p.z]), 8);
    const sinais: { s: number; via: Via }[] = [];
    for (const via of t.rede.vias.values()) {
      if (!via.passa?.grupo) continue;
      const e = via.linha.em(0);
      const p = pontos.find((q) => Math.hypot(q.x - e.x, q.z - e.z) < 2.5);
      if (p && Math.cos(eu.em(p.m).rumo - e.rumo) > 0.8 && !sinais.some((q) => Math.abs(q.s - p.m) < 4)) sinais.push({ s: p.m, via });
    }
    eu.sinais = sinais;
    const r = new Relogio(t);
    for (let k = 0; k < segundos / PASSO_RUA; k++) {
      // a rua tem uns segundos para se arrumar
      if (k > 600) eu.passo();
      const { x, z, rumo } = eu.visto.forma;
      if (k % 6 === 0) c.mover(x, z, rumo);
      c.passo(PASSO_RUA, [eu.visto]);
      r.olhar();
    }
    return { eu, r };
  }

  it.each([
    ['Rua Paraná', [-625, -277], [-400, 146], 1, 11, 600],
    ['Rua Paraná, outro dia', [-625, -277], [-400, 146], 2, 11, 600],
    ['esquina com PARE', [-1226, -929], [-1042, -1262], 1, 17.4, 300],
    ['alguém que estaciona na frente', [-1191, -1608], [-871, -998], 1, 10, 150],
    ['Rua Tamoio', [36, 336], [-206, -5], 1, 17, 300],
    ['Avenida Brasil', [-268, -116], [-612, -457], 1, 17, 300],
  ] as [string, P2, P2, number, number, number][])('dirigindo: %s', (nome, de, ate, semente, hora, segundos) => {
    const { eu, r } = viagem(de, ate, semente, hora * 60, segundos);
    console.log(nome, `${eu.voltas} viagens, ele parou no máximo ${eu.pior.toFixed(0)} s fora do sinal, os outros ${r.pior.toFixed(0)} s`);
    expect(eu.pior).toBeLessThan(MOFA);
    expect(r.problemas).toEqual([]);
  }, 180_000);

  it.each([['Rua Tamoio', -85, 235, 1], ['Avenida Tupi', 132, 290, 1], ['Rua Jair Tonial', -1240, -1547, 1]] as const)('%s: ninguém mofa', (nome, x, z, semente) => {
    const c = cidadeViva({ x, z, semente });
    const r = vida(c);
    console.log(nome, `o mais parado fora do sinal ${r.pior.toFixed(0)} s`, c.transito.entradas.limite, 'carros');
    expect(r.problemas).toEqual([]);
  }, 120_000);
});
