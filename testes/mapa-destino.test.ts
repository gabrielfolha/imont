import { describe, expect, it } from 'vitest';
import { Guia } from '../src/historia/guia';
import { ACOES } from '../src/jogo/entrada';
import { escreverMetros, quantoFalta } from '../src/jogo/falta';
import { sorteio } from '../src/mapa/sorteio';
import { MARCOS } from '../src/marcos';
import { type Disco, espalhar } from '../src/tela/mapa-cheio/discos';
import { Ocupados, emendar, escolherNomes } from '../src/tela/mapa-cheio/nomes';
import { ESCALAS, Vista } from '../src/tela/mapa-cheio/vista';
import { cidadeDaHistoria } from './apoio-historia';

const cidade = cidadeDaHistoria();
const { ruas } = cidade;
const novo = () => new Guia(cidade, () => cidade.casa(), () => []);

/** Pares de lugares espalhados pela cidade, sempre os mesmos. */
function pares(n: number): [{ x: number; z: number }, { x: number; z: number }][] {
  const r = sorteio(41);
  const lista = [...ruas.ligadas];
  const um = () => {
    const p = lista[Math.floor(r() * lista.length)]!;
    return ruas.eixo(p, ruas.pecas[p]!.tamanho / 2);
  };
  return Array.from({ length: n }, () => [um(), um()]);
}

describe('os discos do mapa', () => {
  const d = (x: number, y: number, raio: number): Disco => ({ x, y, raio });
  const seCobrem = (l: readonly Disco[]) => l.some((a, i) => l.some((b, k) => k > i && Math.hypot(a.x - b.x, a.y - b.y) < a.raio + b.raio));

  it('o carro parado na porta do trabalho aparece ao lado dele, e o primeiro não sai do lugar', () => {
    const [eu, trabalho, carro, longe] = espalhar([d(10, 10, 13), d(200, 100, 13), d(203, 96, 11), d(400, 300, 11)]);
    expect([eu, trabalho, longe]).toEqual([d(10, 10, 13), d(200, 100, 13), d(400, 300, 11)]);
    expect(seCobrem([trabalho!, carro!])).toBe(false);
    // para o lado em que já estava, e sem ir longe
    expect(carro!.x > 203 && carro!.y < 96).toBe(true);
    expect(Math.hypot(carro!.x - 203, carro!.y - 96)).toBeLessThan(26);
  });

  it('seis no mesmo ponto e vizinhos em volta não se cobrem', () => {
    const l = espalhar([d(0, 0, 13), d(0, 0, 13), d(0, 0, 13), d(0, 0, 11), d(0, 0, 11), d(0, 0, 9), d(30, 0, 9), d(0, 31, 9)]);
    expect(seCobrem(l)).toBe(false);
    expect(Math.max(...l.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThan(80);
  });
});

describe('a vista do mapa', () => {
  const v = new Vista();
  v.usarTela(1440, 900, 336);

  it('vai e volta entre a tela e a cidade, e o painel não tapa o meio', () => {
    v.centrar({ x: 120, z: -40 }, 0.8);
    expect(v.naTela({ x: 120, z: -40 })).toEqual([888, 450]);
    const p = v.noMapa(500, 200);
    const [x, y] = v.naTela(p);
    expect(x).toBeCloseTo(500, 6);
    expect(y).toBeCloseTo(200, 6);
  });

  it('aproximar não tira do lugar o que está debaixo do ponteiro, e tem começo e fim', () => {
    const antes = v.noMapa(700, 300);
    v.aproximar(3, 700, 300);
    for (let i = 0; i < 120; i++) v.passo(1 / 60);
    expect(v.escala).toBeCloseTo(2.4, 6);
    const depois = v.noMapa(700, 300);
    expect(Math.hypot(depois.x - antes.x, depois.z - antes.z)).toBeLessThan(0.05);
    expect(v.passo(1 / 60)).toBe(false);
    v.aproximar(1e6);
    for (let i = 0; i < 200; i++) v.passo(1 / 60);
    expect(v.escala).toBe(ESCALAS.perto);
  });

  it('enquadra o caminho todo na parte livre da tela', () => {
    const pontos = [{ x: -900, z: 300 }, { x: 1500, z: -700 }];
    v.enquadrar(pontos);
    for (const p of pontos) {
      const [x, y] = v.naTela(p);
      expect(x).toBeGreaterThan(336 + 60);
      expect(x).toBeLessThan(1440 - 60);
      expect(y).toBeGreaterThan(60);
      expect(y).toBeLessThan(900 - 60);
    }
  });
});

describe('os nomes das ruas', () => {
  const inteiras = emendar(ruas.pecas.filter((p) => p.via.tipo !== 'servico').map(({ via }) => ({ nome: via.nome, peso: 2, pontos: via.estacoes })));

  it('os quarteirões viram ruas compridas, com um nome só', () => {
    const maior = Math.max(...inteiras.map((r) => r.ate.at(-1)!));
    console.log(`${ruas.pecas.length} quadras viram ${inteiras.length} ruas; a maior tem ${(maior / 1000).toFixed(1)} km`);
    expect(inteiras.length).toBeLessThan(ruas.pecas.length * 0.5);
    expect(maior).toBeGreaterThan(1500);
  });

  it.each([0.1, 0.4, 1.2, 3])('na escala %f há nomes na tela, e nenhum em cima do outro', (escala) => {
    const v = new Vista();
    v.usarTela(1440, 900, 336);
    v.centrar(ruas.meio, escala);
    const nomes = escolherNomes(inteiras, v, (t) => t.length * 6.4, new Ocupados());
    console.log(`escala ${escala}: ${nomes.length} nomes`);
    expect(nomes.length).toBeGreaterThan(5);
    for (const [i, a] of nomes.entries()) {
      for (const b of nomes.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(12);
      expect(Math.abs(a.giro)).toBeLessThanOrEqual(Math.PI / 2);
    }
  });
});

describe('o caminho', () => {
  it('de carro nunca pega contramão; a pé pode, e nunca anda mais que o carro', () => {
    let [maos, contramaos, pior] = [0, 0, 0];
    for (const [a, b] of pares(60)) {
      const [de, ate] = [ruas.perto(a.x, a.z, (i) => ruas.ligadas.has(i))!, ruas.perto(b.x, b.z, (i) => ruas.ligadas.has(i))!];
      const t = performance.now();
      const carro = ruas.rota(de, ate)!;
      pior = Math.max(pior, performance.now() - t);
      const aPe = ruas.rota(de, ate, undefined, true)!;
      for (const p of carro.pecas) {
        if (!ruas.via(p.peca).maoUnica) continue;
        maos++;
        expect(p.sentido).toBe(1);
      }
      contramaos += aPe.pecas.filter((p) => p.sentido < 0 && ruas.via(p.peca).maoUnica).length;
      expect(aPe.metros).toBeLessThan(carro.metros * 1.06 + 30);
    }
    console.log(`60 caminhos: ${maos} quadras de mão única na mão certa, ${contramaos} a pé na contramão, o mais demorado em ${pior.toFixed(1)} ms`);
    expect(maos).toBeGreaterThan(50);
    expect(contramaos).toBeGreaterThan(10);
  });

  it('marcar um lugar a mais de 5 km cabe num quadro', () => {
    const longe = pares(400).filter(([a, b]) => Math.hypot(a.x - b.x, a.z - b.z) > 5000).slice(0, 40);
    expect(longe.length).toBeGreaterThan(20);
    const tempos = longe.map(([a, b]) => {
      const g = novo();
      const t = performance.now();
      g.marcarEm(b.x, b.z);
      g.passo(0, { ...a, rumo: 0 }, false, Infinity);
      const ms = performance.now() - t;
      expect(g.rota.length).toBeGreaterThan(1000);
      return ms;
    }).sort((a, b) => a - b);
    console.log(`${longe.length} destinos a mais de 5 km: ${tempos[longe.length >> 1]!.toFixed(1)} ms no meio, ${tempos.at(-1)!.toFixed(1)} no pior`);
    expect(tempos[longe.length >> 1]).toBeLessThan(16);
  });

  it('na rotatória, roda em volta da ilha com ela à esquerda, e a volta inteira serve de retorno', () => {
    let [passagens, retornos] = [0, 0];
    for (const c of ruas.cruzamentos.filter(({ ilha }) => ilha)) {
      for (const a of c.bracos) {
        for (const b of c.bracos) {
          const [sa, sb] = [a.ponta ? 1 : -1, b.ponta ? -1 : 1] as const;
          if ((a.maoUnica && sa < 0) || (b.maoUnica && sb < 0)) continue;
          expect(ruas.pecas[a.trecho]!.sai[sa].some(({ estado }) => estado === b.trecho * 2 + (sb > 0 ? 0 : 1))).toBe(true);
          const [ta, tb] = [a, b].map((q) => ruas.pecas[q.trecho]!.tamanho) as [number, number];
          const p = ruas.pontos({ metros: 0, segundos: 0, pecas: [
            { peca: a.trecho, sentido: sa, de: sa > 0 ? ta - 1 : 1, ate: sa > 0 ? ta : 0 },
            { peca: b.trecho, sentido: sb, de: sb > 0 ? 0 : tb, ate: sb > 0 ? 1 : tb - 1 },
          ] });
          let girou = 0;
          p.forEach((q, i) => {
            expect(Math.hypot(q.x - c.x, q.z - c.z)).toBeGreaterThan(c.ilha! + 0.5);
            if (!i) return;
            const [de, para] = [p[i - 1]!, q].map((v) => Math.atan2(v.x - c.x, v.z - c.z)) as [number, number];
            girou += Math.atan2(Math.sin(para - de), Math.cos(para - de));
            expect(Math.hypot(q.x - p[i - 1]!.x, q.z - p[i - 1]!.z)).toBeLessThan(2.6);
          });
          expect(girou).toBeGreaterThan(0);
          passagens++;
          if (a === b) retornos += girou > Math.PI ? 1 : 0;
        }
      }
    }
    console.log(`${passagens} passagens por rotatória, ${retornos} delas voltando pela mesma rua`);
    expect(passagens).toBeGreaterThan(100);
    expect(retornos).toBeGreaterThan(10);
  });

  it('quem erra ganha outro caminho em menos de um segundo, e quem desce do carro também', () => {
    const g = novo();
    const [[a, b]] = pares(1) as [[{ x: number; z: number }, { x: number; z: number }]];
    expect(g.marcarEm(b.x, b.z)).toBe(true);
    g.passo(0, { ...a, rumo: 0 }, false, 5);
    const antes = g.rota;
    const longe = pares(6).map(([p]) => p).find((p) => antes.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 60))!;
    for (let t = 0; t < 1; t += 0.1) g.passo(0.1, { ...longe, rumo: 0 }, false, 5);
    expect(Math.hypot(g.rota[0]!.x - longe.x, g.rota[0]!.z - longe.z)).toBeLessThan(12);
    const deCarro = g.rota;
    g.passo(1, { ...longe, rumo: 0 }, true, 0);
    expect(g.rota).not.toBe(deCarro);
    expect(g.rota.length).toBeGreaterThan(1);
  });

  it('praça, parque e estádio levam à rua mais perto deles', () => {
    const g = novo();
    for (const m of MARCOS) {
      const [x, z] = m.centro;
      expect(g.marcarEm(x, z, 400, { id: `conhecido:${m.id}`, nome: m.nome })).toBe(true);
      const { marcado } = g;
      const naRua = ruas.perto(marcado!.x, marcado!.z)!;
      expect(naRua.longe).toBeLessThan(0.5);
      expect(marcado!.nome).toBe(m.nome);
      expect(Math.hypot(marcado!.x - x, marcado!.z - z)).toBeLessThan(m.raio + 90);
    }
  });
});

describe('quanto falta', () => {
  it('fala em metros de perto e em quilômetros de longe', () => {
    expect([4, 236, 949, 1240, 12_300].map(escreverMetros)).toEqual(['10 m', '240 m', '950 m', '1,2 km', '12 km']);
    const linha = [{ x: 0, z: 0 }, { x: 1300, z: 0 }];
    expect(quantoFalta(linha, false)).toEqual({ distancia: '1,3 km', tempo: '3 min' });
    expect(quantoFalta(linha, true)).toEqual({ distancia: '1,3 km', tempo: '13 min' });
    expect(quantoFalta([], false)).toBeNull();
  });

  it('M é o mapa e O é o som', () => {
    expect([ACOES.KeyM, ACOES.KeyO]).toEqual(['mapa', 'som']);
  });
});
