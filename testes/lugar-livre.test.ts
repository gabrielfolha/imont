import { describe, expect, it } from 'vitest';
import { rumoDe } from '../src/fisica/matematica';
import { ConsultaCidade, dentroDoContorno } from '../src/real/consulta';
import { type CarroNoLugar, carroCabe, lugarDaPessoa, lugarDoCarro } from '../src/real/lugar-livre';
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

  it('em cima de um carro parado, vai para a faixa livre mais perto', () => {
    expect(parados.length).toBeGreaterThan(50);
    let mudaram = 0;
    for (const p of parados.slice(0, 60)) {
      const novo = lugarDoCarro(mapas, parados, p);
      if (!novo.mudou) continue;
      mudaram++;
      expect(carroCabe(mapas, parados, novo), `saindo de (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`).toBe(true);
      expect(Math.hypot(novo.x - p.x, novo.z - p.z)).toBeLessThan(75);
    }
    // todo lugar de carro parado está ocupado pelo próprio carro
    console.log(`de 60 lugares em cima de carro parado, ${mudaram} acharam faixa livre perto`);
    expect(mudaram).toBeGreaterThan(45);
  });

  it('dentro de um prédio, o carro sai para a rua e a pessoa sai da parede', () => {
    const predio = mapas.predios.find((p) => p.uso === 'casa' && !p.porRegra) ?? mapas.predios.find((p) => p.uso !== 'terreno')!;
    const x = predio.contorno.reduce((s, c) => s + c[0], 0) / predio.contorno.length;
    const z = predio.contorno.reduce((s, c) => s + c[1], 0) / predio.contorno.length;
    const carro = lugarDoCarro(mapas, parados, { x, z, rumo: 0 });
    expect(carro.mudou).toBe(true);
    expect(mapas.ruaPerto(carro.x, carro.z)?.onde).toBe('pista');
    const pessoa = lugarDaPessoa(mapas, parados, { x, z, rumo: 0 });
    expect(dentroDoContorno(pessoa.x, pessoa.z, predio.contorno) && pessoa.mudou).toBe(false);
  });

  it('dentro do lote do restaurante nada muda', () => {
    const l = mapas.lotes.restaurante!;
    const quer = { x: l.x + Math.sin(l.rumo) * 10, z: l.z + Math.cos(l.rumo) * 10, rumo: l.rumo };
    expect(lugarDoCarro(mapas, parados, quer).mudou).toBe(false);
    expect(lugarDaPessoa(mapas, parados, quer).mudou).toBe(false);
  });
});
