import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { mapaDe } from '../src/lugares/mapas';
import { SEM_GIRO } from '../src/mapa/objetos';
import { alturaChao, usarMapa } from '../src/mapa/terreno';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Elenco, type Reclamacao, Vizinhos } from '../src/pessoas/elenco';
import { Gente } from '../src/pessoas/gente3d';
import { Multidao } from '../src/pessoas/mente/multidao';
import { distancia, formaDoCarro } from '../src/pessoas/mente/plano';
import { REDE_DA_RUA, estorvosDe } from '../src/pessoas/rua';

usarMapa(mapaDe('jabuticabas'));

const DT = 1 / 60;
const Z = 21;

/** Um carro na frente do portão da esquerda, com um vizinho atrás dele e alguém passando. */
function cena() {
  const objeto = { nome: 'carro' as const, pos: [3.4, 0, Z] as [number, number, number], rot: SEM_GIRO, forma: { tipo: 'carro' as const, ficha: hatch91, cor: '#fff' } };
  const m = new Multidao(REDE_DA_RUA, estorvosDe([objeto]), 3);
  const g = new Gente(m, alturaChao);
  const passante = m.por(sortearAparencia(2), 6.2, Z - 9, 0);
  const sons: boolean[] = [];
  const v = new Vizinhos(new Elenco(g), m, { portao: (x, z) => ({ dentro: [x + 1, z], fora: [x - 0.6, z] }), jogador: () => null, buzinar: (_x, _z, brava) => sons.push(brava) });
  const r = (gravidade: Reclamacao['gravidade'], motivo: Reclamacao['motivo'] = 'garagem'): Reclamacao => ({ carro: { indice: 0, objeto, carro: { ficha: hatch91 } }, motivo, gravidade, quem: { tipo: 'casa', id: 'casa-e13' }, onde: [7.5, Z] });
  const falas = new Set<string>();
  const passar = (segundos: number) => {
    for (let t = 0; t < segundos; t += DT) {
      v.passo(DT);
      m.avancar(DT, []);
      g.atualizar(DT, new Vector3(0, 2, Z));
      for (const p of m.pessoas) if (p.fala) falas.add(p.fala.texto);
    }
  };
  const forma = formaDoCarro(hatch91, 3.4, Z, 0);
  return { m, g, v, r, passar, falas, passante, sons, forma, vizinho: () => m.pessoas[1] };
}

describe('vizinhança que reclama', () => {
  let c: ReturnType<typeof cena>;
  afterEach(() => c.g.destruir());

  it('primeiro alguém repara, depois o vizinho grita do portão, vem até o carro, e volta quando ele sai', () => {
    c = cena();
    c.passar(1);
    c.v.reclamar(c.r(1));
    c.passar(2);
    expect(c.passante.fala).not.toBeNull();
    expect(c.vizinho()).toBeUndefined();
    c.v.reclamar(c.r(2));
    c.passar(4);
    const q = c.vizinho()!;
    expect(q.guia).toBe('mente');
    expect(Math.hypot(q.x - 6.9, q.z - Z)).toBeLessThan(0.7);
    expect(c.sons).toEqual([false]);
    c.v.reclamar(c.r(3));
    c.passar(7);
    const d = distancia(c.forma, q.x, q.z).d;
    expect(d).toBeGreaterThan(0.4);
    expect(d).toBeLessThan(1.4);
    c.v.reclamar(c.r(4));
    const antes = c.falas.size;
    c.passar(25);
    expect(c.falas.size).toBeGreaterThan(antes + 1);
    expect(q.humor).toBeLessThan(-0.9);
    c.v.sossegar(c.r(4));
    c.passar(12);
    expect(q.guia).toBe('fora');
  });

  it('atropelado no meio da bronca, levanta e continua; recomeçar a missão tira todo mundo de cena', () => {
    c = cena();
    c.v.reclamar(c.r(2));
    c.passar(3);
    c.v.reclamar(c.r(3));
    c.passar(5);
    const q = c.vizinho()!;
    q.derrubar({ vx: 3, vz: 0, nx: 1, nz: 0, forca: 3 }, c.m);
    c.passar(12);
    expect(q.caida).toBeNull();
    expect(q.fala === null && q.guia === 'fora').toBe(false);
    c.v.zerar();
    expect(q.guia).toBe('fora');
  });

  it('se o carro sai e volta, é a mesma pessoa que volta a reclamar', () => {
    c = cena();
    c.v.reclamar(c.r(2));
    c.passar(3);
    c.v.sossegar(c.r(2));
    c.passar(1);
    c.v.reclamar(c.r(3));
    c.passar(8);
    expect(c.m.pessoas.length).toBe(2);
    expect(c.vizinho()!.guia).toBe('mente');
  });
});
