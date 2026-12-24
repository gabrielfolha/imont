import { describe, expect, it } from 'vitest';
import { rumoDe } from '../src/fisica/matematica';
import { ConsultaCidade } from '../src/real/consulta';
import { FROTA_DA_RUA, type Parado, estaNaHora, ladosCheios, noCentro, paraNaRua, ruaDe } from '../src/real/parados';
import { CENTRO, emVolta, gerar, lerCidade } from './apoio-real';
import { encostam } from './apoio-transito';

/*
 * Ninguém estaciona igual: a distância da guia, o ângulo e o vão mudam de carro para carro, uns põem roda na calçada, e a
 * rua muda com o quarteirão e com a hora. Medido nos blocos do centro e nos de um bairro, como o jogo os gera.
 */

const media = (l: readonly number[]) => l.reduce((s, x) => s + x, 0) / l.length;
const desvio = (l: readonly number[]) => Math.sqrt(media(l.map((x) => (x - media(l)) ** 2)));
const modeloDe = (p: Parado) => FROTA_DA_RUA.find((m) => m.id === p.ficha)!;
const caixaDe = (p: Parado) => {
  const m = modeloDe(p);
  const [rumo, d] = [rumoDe(p.rot), m.balanco + m.eixos / 2 - m.comprimento / 2];
  return { tipo: 'caixa' as const, x: p.x + Math.sin(rumo) * d, z: p.z + Math.cos(rumo) * d, rumo, hx: m.largura / 2, hz: m.comprimento / 2 };
};

function lugar(recorte: typeof CENTRO) {
  const dados = lerCidade(recorte);
  const consulta = new ConsultaCidade(dados.indice, dados.relevo, dados.blocos.values());
  const todos = new Map<number, Parado>();
  for (const k of dados.blocos.keys()) {
    const [i, j] = k.split('_').map(Number) as [number, number];
    for (const p of gerar(dados, i, j).parados) todos.set(p.id, p);
  }
  // quem está guardado num lote não é da rua
  const parados = [...todos.values()].filter((p) => p.jeito !== 'garagem');
  const naRua = parados.flatMap((p) => {
    const f = caixaDe(p);
    const r = consulta.ruaPerto(f.x, f.z);
    if (!r || r.via.trecho !== ruaDe(p)) return [];
    const giro = Math.asin(Math.sin(f.rumo - r.rumo));
    const longe = r.via.g - r.distancia - (f.hx * Math.cos(giro) + f.hz * Math.abs(Math.sin(giro)));
    return [{ p, f, r, giro: (giro * 180) / Math.PI, longe }];
  });
  return { dados, consulta, parados, naRua };
}
type Lugar = ReturnType<typeof lugar>;

/** Os vãos entre um carro e o próximo do mesmo lado da mesma rua, nesta hora, em metros. */
function vaos({ naRua }: Lugar, hora: number): number[] {
  const filas = new Map<string, { s: number; meio: number }[]>();
  for (const { p, f, r } of naRua) if (estaNaHora(p, hora)) {
    const k = `${r.via.trecho} ${r.lado}`;
    filas.set(k, [...(filas.get(k) ?? []), { s: r.s, meio: f.hz }]);
  }
  return [...filas.values()].flatMap((l) => l.sort((a, b) => a.s - b.s).slice(1).map((c, i) => c.s - c.meio - l[i]!.s - l[i]!.meio));
}

const [centro, bairro] = [lugar(CENTRO), lugar(emVolta({ x: -1200, z: -1500 }))];

describe.each([['centro', centro], ['bairro', bairro]] as const)('carros parados no %s', (nome, l) => {
  it('cada um a uma distância da guia, num ângulo e com um vão', () => {
    const guia = l.naRua.filter(({ p }) => p.jeito === 'guia');
    const [longe, giro, vao] = [guia.map((c) => c.longe), guia.map((c) => c.giro), vaos(l, 15)];
    console.log(`${nome}: ${guia.length} na guia, a ${Math.min(...longe).toFixed(2)} a ${Math.max(...longe).toFixed(2)} m dela (dp ${desvio(longe).toFixed(2)}), tortos até ${Math.max(...giro.map(Math.abs)).toFixed(1)} graus (dp ${desvio(giro).toFixed(1)}); vãos de ${Math.min(...vao).toFixed(2)} m, metade até ${[...vao].sort((a, b) => a - b)[Math.floor(vao.length / 2)]!.toFixed(1)} (dp ${desvio(vao).toFixed(1)})`);
    expect(guia.length).toBeGreaterThan(40);
    expect(Math.min(...longe)).toBeGreaterThan(0.02);
    expect(Math.max(...longe)).toBeLessThan(0.7);
    expect(desvio(longe)).toBeGreaterThan(0.1);
    expect(Math.max(...giro.map(Math.abs))).toBeLessThan(6.5);
    expect(desvio(giro)).toBeGreaterThan(1);
    expect(Math.min(...vao)).toBeGreaterThan(0.3);
    expect(desvio(vao)).toBeGreaterThan(1);
  });

  it('uns com roda na calçada, sem fechar a passagem de quem anda, e ninguém dentro de ninguém', () => {
    const { parados, naRua } = l;
    const parte = (jeito: Parado['jeito']) => parados.filter((p) => p.jeito === jeito).length / parados.length;
    console.log(`${nome}: ${(parte('meio') * 100).toFixed(0)}% com duas rodas na calçada, ${(parte('calcada') * 100).toFixed(0)}% em cima dela, ${(parte('portao') * 100).toFixed(0)}% no próprio portão`);
    expect(parte('meio')).toBeGreaterThan(0.02);
    expect(parte('meio') + parte('calcada')).toBeLessThan(0.25);
    for (const { p, f, r } of naRua) if (p.jeito !== 'guia') expect(r.via.g + r.via.calcada[r.lado > 0 ? 0 : 1] - r.distancia - f.hx, p.jeito).toBeGreaterThan(0.85);
    naRua.forEach(({ f, p }, i) => {
      for (const o of naRua.slice(i + 1)) if (Math.hypot(o.f.x - f.x, o.f.z - f.z) < 7) expect(encostam(f, o.f), `${p.id} e ${o.p.id}`).toBe(false);
    });
  });

  it('o mesmo modelo não se repete por perto, e a mesma vaga tem sempre o mesmo carro', () => {
    const { naRua, dados } = l;
    naRua.forEach(({ p, r }, i) => {
      for (const o of naRua.slice(i + 1)) if (o.p.ficha === p.ficha && o.r.via === r.via && o.r.lado === r.lado && p.jeito === 'guia' && o.p.jeito === 'guia') expect(Math.hypot(o.p.x - p.x, o.p.z - p.z), p.ficha).toBeGreaterThan(8);
    });
    const [i, j] = [...dados.blocos.keys()][4]!.split('_').map(Number) as [number, number];
    expect(gerar(dados, i, j).parados).toEqual(gerar(dados, i, j).parados);
  });
});

describe('quarteirão e hora', () => {
  /** Carros por quarteirão nesta hora, só das ruas em que se pode parar e com mais de tantos metros. */
  const porQuadra = ({ consulta, naRua }: Lugar, hora: number, filtro: (v: Parameters<typeof noCentro>[0]) => boolean) => {
    const quadras = new Map<number, { metros: number; carros: number }>();
    for (const v of consulta.vias) {
      if (!paraNaRua(v) || !ladosCheios(v).length || !filtro(v)) continue;
      const q = quadras.get(v.trecho) ?? { metros: 0, carros: 0 };
      quadras.set(v.trecho, { ...q, metros: q.metros + v.estacoes.at(-1)!.s - v.estacoes[0]!.s });
    }
    for (const { p } of naRua) if (estaNaHora(p, hora) && quadras.has(ruaDe(p))) quadras.get(ruaDe(p))!.carros++;
    return [...quadras.values()].filter((q) => q.metros > 60);
  };

  it('no bairro há quadra sem ninguém e quadra com um punhado; no centro a rua enche de dia e esvazia de noite', () => {
    const b = porQuadra(bairro, 15, (v) => v.tipo === 'rua');
    const vazias = b.filter((q) => q.carros === 0).length / b.length;
    const poucos = b.filter((q) => q.carros > 0 && q.carros <= 6).length / b.length;
    const total = (hora: number) => porQuadra(centro, hora, noCentro).reduce((s, q) => s + q.carros, 0);
    const [dia, noite] = [total(15), total(23)];
    console.log(`bairro às 15 h: ${b.length} quadras, ${(vazias * 100).toFixed(0)}% vazias, ${(poucos * 100).toFixed(0)}% com um a seis; centro: ${dia} carros às 15 h e ${noite} às 23 h`);
    expect(vazias).toBeGreaterThan(0.25);
    expect(vazias).toBeLessThan(0.7);
    expect(poucos).toBeGreaterThan(0.25);
    expect(noite).toBeLessThan(dia / 2);
  });

  it('virado ao contrário, só um ou outro, e só em rua de bairro de mão dupla', () => {
    const errados = [...centro.naRua, ...bairro.naRua].filter(({ p }) => p.contramao);
    for (const { r } of errados) expect([r.via.tipo, r.via.maoUnica, noCentro(r.via)]).toEqual(['rua', false, false]);
    const podia = bairro.naRua.filter(({ p, r }) => !r.via.maoUnica && r.via.tipo === 'rua' && !noCentro(r.via) && p.jeito === 'guia');
    const parte = podia.filter(({ p }) => p.contramao).length / podia.length;
    console.log(`na contramão: ${(parte * 100).toFixed(0)}% de ${podia.length}`);
    expect(parte).toBeGreaterThan(0.02);
    expect(parte).toBeLessThan(0.2);
  });
});
