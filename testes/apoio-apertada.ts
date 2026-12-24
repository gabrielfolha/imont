import { sorteio } from '../src/cenario/ruido';
import type { Forma2 } from '../src/pessoas/mente/plano';
import { montarBairro } from '../src/transito/bairro';
import type { Motorista, Veiculo } from '../src/transito/motorista';
import { type EventoTransito, PASSO_RUA, Transito } from '../src/transito/transito';

export type Caixa = Forma2 & { tipo: 'caixa' };
const carro = (largura: number, comprimento: number): Veiculo => ({ comprimento, largura, balanco: comprimento * 0.19, entreEixos: comprimento * 0.6, arranca: 1.7, freia: 2.2 });
export const FROTA = [carro(1.66, 3.9), carro(1.72, 4.2), carro(1.78, 4.4), carro(1.7, 4.1)];

/** Uma rua reta de mão dupla ao longo de Z, com o meio em x = 0. A `ida` anda para +Z e vai do lado de -X. */
export function rua(pista: number, total: number, parados: readonly Caixa[] = [], semente = 1) {
  const rede = montarBairro([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: total }], [{ id: 'r', de: 'a', ate: 'b', pista, calcada: 2 }]);
  const t = new Transito(rede, semente);
  t.parados = (x, z, raio) => parados.filter((f) => Math.hypot(f.x - x, f.z - z) < raio);
  // quem entra, e quando, é o teste que diz
  t.entradas.escondido = () => false;
  const eventos: EventoTransito[] = [];
  t.ouvintes.add((e) => eventos.push(e));
  const entrar = (m: Motorista, via: 'r:ida' | 'r:volta', s = m.veiculo.comprimento, v = 4) => {
    t.entradas.fora.delete(m);
    m.largar(via, s, v);
  };
  return { t, eventos, entrar };
}

const parado = (lado: 1 | -1, z: number, pista: number, longe: number, torto = 0): Caixa => ({ tipo: 'caixa', x: lado * (pista / 2 - longe - 0.86), z, rumo: (lado > 0 ? Math.PI : 0) + torto, hx: 0.86, hz: 2.1 });

/** Carro parado dos dois lados, de dois em dois ou de três em três, com um vão entre um punhado e outro, a cada 25 metros ou pouco mais. */
function doisLados(total: number, pista: number, semente: number): Caixa[] {
  const r = sorteio(semente);
  return ([1, -1] as const).flatMap((lado) => {
    const saida: Caixa[] = [];
    for (let z = lado > 0 ? 17 : 21; z < total - 17; z += 19 + r() * 2) for (let n = 2 + Math.floor(r() * 2); n > 0 && z < total - 17; n--, z += 4.7 + r() * 0.9) saida.push(parado(lado, z, pista, 0.08 + r() * 0.17, (r() - 0.5) * 0.04));
    return saida;
  });
}

/** Seis carros de cada lado que entram, passam e voltam a entrar, numa rua de 6 m com carro parado dos dois lados. */
export function ruaCheia(semente: number) {
  const [total, pista] = [170, 6];
  const parados = doisLados(total, pista, semente);
  const { t, eventos, entrar } = rua(pista, total, parados, semente);
  const r = sorteio(semente * 31);
  const todos = Array.from({ length: 12 }, (_, i) => ({ m: t.por(FROTA[i % 4]!), via: (i % 2 ? 'r:ida' : 'r:volta') as 'r:ida' | 'r:volta', volta: i * 4 + r() * 6, feitas: 0 }));
  const passaram = { 'r:ida': 0, 'r:volta': 0 };
  const passo = () => {
    for (const q of todos) {
      if (t.naRua(q.m)) continue;
      if (q.feitas) {
        passaram[q.via] += 1;
        q.volta = t.tempo + 20 + r() * 20;
        q.feitas = 0;
      }
      const livre = !t.motoristas.some((o) => t.naRua(o) && o.rota[0]!.via.id === q.via && o.s - o.veiculo.comprimento < 14);
      if (t.tempo > q.volta && livre) {
        entrar(q.m, q.via);
        q.feitas = 1;
      }
    }
    t.avancar(PASSO_RUA + 1e-9);
  };
  return { t, eventos, parados, passaram, passo, total, pista };
}
