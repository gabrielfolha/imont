import { describe, expect, it } from 'vitest';
import { rumoDe } from '../src/fisica/matematica';
import { ConsultaCidade, dentroDoContorno } from '../src/real/consulta';
import { type CarroNoLugar, carroCabe, lugarDaPessoa, lugarDoCarro, lugarNovoDoCarro } from '../src/real/lugar-livre';
import { carrosParados } from '../src/real/parados';
import { lerCidade } from './apoio-real';

const cidade = lerCidade();
const mapas = new ConsultaCidade(cidade.indice, cidade.relevo, cidade.blocos.values());
const parados: CarroNoLugar[] = mapas.vias.flatMap(carrosParados).map((c) => ({ x: c.x, z: c.z, rumo: rumoDe(c.rot) }));

describe('nascer livre ao abrir o jogo', () => {
  it('o lugar bom fica como está', () => {
    // no meio da faixa de uma rua comum, longe de esquina; sem carro parado na conta
    const via = mapas.vias.find((v) => v.tipo === 'rua' && !v.maoUnica && v.estacoes.at(-1)!.s - v.estacoes[0]!.s > 30)!;
    const e = via.estacoes[via.estacoes.length >> 1]!;
    const fora = Math.min(via.g - 1.3, 1.7);
    const quer = { x: e.x - Math.cos(e.rumo) * fora, z: e.z + Math.sin(e.rumo) * fora, rumo: e.rumo };
    expect(carroCabe(mapas, [], quer)).toBe(true);
    expect(lugarDoCarro(mapas, [], quer)).toEqual({ ...quer, mudou: false });
  });

  it('em cima de um carro parado sorteado, o carro do jogador fica onde ele deixou', () => {
    // quem cede é o sorteado, que não nasce; a conferência do lugar salvo não olha os parados
    expect(parados.length).toBeGreaterThan(50);
    for (const p of parados.slice(0, 60)) expect(lugarDoCarro(mapas, parados, p)).toEqual({ ...p, mudou: false });
  });

  it('na calçada, no pátio ou na grama, volta no mesmo lugar e no mesmo ângulo', () => {
    const via = mapas.vias.find((v) => v.tipo === 'rua' && v.calcada[0] > 1.5 && v.estacoes.at(-1)!.s - v.estacoes[0]!.s > 30)!;
    const e = via.estacoes[via.estacoes.length >> 1]!;
    // a esquerda de quem segue as estações é (cos rumo, -sin rumo): em cima da calçada e, mais para fora, onde não há
    // prédio (pátio, quintal aberto, grama), atravessado em relação à rua
    let fora = 0;
    for (const longe of [via.g + via.calcada[0] / 2, via.g + via.calcada[0] + 3, via.g + via.calcada[0] + 6, via.g + via.calcada[0] + 9]) {
      const quer = { x: e.x + Math.cos(e.rumo) * longe, z: e.z - Math.sin(e.rumo) * longe, rumo: e.rumo + 1.1 };
      const preso = [-1.4, 0, 1.4].some((d) => mapas.prediosPerto(quer.x + Math.sin(quer.rumo) * d, quer.z + Math.cos(quer.rumo) * d, 1).some((p) => dentroDoContorno(quer.x + Math.sin(quer.rumo) * d, quer.z + Math.cos(quer.rumo) * d, p.contorno)));
      if (preso) continue;
      fora++;
      expect(lugarDoCarro(mapas, parados, quer)).toEqual({ ...quer, mudou: false });
    }
    // pelo menos a calçada é lugar livre
    expect(fora).toBeGreaterThan(0);
  });

  it('o lugar novo, quando é preciso, é faixa livre: asfalto, fora de prédio e sem tocar carro parado', () => {
    let achados = 0;
    for (const p of parados.slice(0, 40)) {
      const novo = lugarNovoDoCarro(mapas, parados, p);
      if (!novo) continue;
      achados++;
      expect(carroCabe(mapas, parados, novo), `saindo de (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`).toBe(true);
      expect(Math.hypot(novo.x - p.x, novo.z - p.z)).toBeLessThan(75);
    }
    console.log(`de 40 pedidos de lugar novo, ${achados} acharam faixa livre perto`);
    expect(achados).toBeGreaterThan(30);
  });

  it('dentro de um prédio, o carro sai para a rua e a pessoa sai da parede', () => {
    // um prédio de verdade com o meio dele dentro do próprio contorno
    const meioDe = (p: (typeof mapas.predios)[number]): [number, number] => [p.contorno.reduce((s, c) => s + c[0], 0) / p.contorno.length, p.contorno.reduce((s, c) => s + c[1], 0) / p.contorno.length];
    // pequeno e perto da rua: a pessoa procura a calçada a até 20 m
    const perto = (p: (typeof mapas.predios)[number]) => (mapas.ruaPerto(...meioDe(p))?.distancia ?? 99) < 14;
    const predio = mapas.predios.find((p) => p.uso !== 'terreno' && dentroDoContorno(...meioDe(p), p.contorno) && perto(p))!;
    const [x, z] = meioDe(predio);
    const carro = lugarDoCarro(mapas, parados, { x, z, rumo: 0 });
    expect(carro.mudou).toBe(true);
    expect(carroCabe(mapas, parados, carro)).toBe(true);
    const pessoa = lugarDaPessoa(mapas, parados, { x, z, rumo: 0 });
    expect(pessoa.mudou).toBe(true);
    expect(dentroDoContorno(pessoa.x, pessoa.z, predio.contorno)).toBe(false);
  });

  it('a pé em cima de um carro parado, sai de cima dele', () => {
    const p = parados[0]!;
    const pessoa = lugarDaPessoa(mapas, parados, p);
    expect(pessoa.mudou).toBe(true);
    expect(Math.hypot(pessoa.x - p.x, pessoa.z - p.z)).toBeGreaterThan(0.7);
  });

  it('dentro do lote do restaurante nada muda', () => {
    const l = mapas.lotes.restaurante!;
    const quer = { x: l.x + Math.sin(l.rumo) * 10, z: l.z + Math.cos(l.rumo) * 10, rumo: l.rumo };
    expect(lugarDoCarro(mapas, parados, quer).mudou).toBe(false);
    expect(lugarDaPessoa(mapas, parados, quer).mudou).toBe(false);
  });
});
