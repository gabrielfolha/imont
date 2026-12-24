import { describe, expect, it } from 'vitest';
import { encostados } from '../src/pessoas/mente/transito-perto';
import { montarBairro } from '../src/transito/bairro';
import type { P2 } from '../src/transito/linha';
import type { Motorista } from '../src/transito/motorista';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { passarPeloCruzamento } from './apoio-cruzamento';
import { MOFA } from './apoio-jogador';
import { caixa } from './apoio-transito';

it('dois de nariz um com o outro, sem ter para onde ir: passam um pelo outro, e a ré não zera a conta', () => {
  const t = new Transito(montarBairro([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 160 }], [{ id: 'r', de: 'a', ate: 'b', pista: 5, calcada: 2 }]), 1);
  t.entradas.escondido = t.entradas.foraDaTela = () => false;
  // carro parado dos dois lados, e alguém largado atrás de cada um
  const parados = Array.from({ length: 12 }, (_, i) => 46 + i * 5).flatMap((z) => [1, -1].map((l) => ({ tipo: 'caixa' as const, x: l * 1.95, z, rumo: 0, hx: 0.5, hz: 2.1 })));
  t.parados = () => parados;
  const [a, b] = [t.por(), t.por()] as [Motorista, Motorista];
  for (const [m, via, s] of [[a, 'r:ida', 76], [b, 'r:volta', 78]] as const) {
    t.entradas.fora.delete(m);
    m.largar(via, s, 0);
  }
  const atras = [66, 92].map((z) => ({ forma: { tipo: 'caixa' as const, x: 0, z, rumo: 0, hx: 0.8, hz: 2 }, vx: 0, vz: 0, jogador: true }));
  let [passaram, junto] = [0, 0];
  for (let k = 0; k < 60 / PASSO_RUA && !passaram; k++) {
    // depois de passarem, o que estava atrás do outro sai do caminho
    t.estorvos = a.atravessa.size || junto ? [] : atras;
    t.avancar(PASSO_RUA + 1e-9);
    if (encostados(caixa(a), caixa(b), 0)) junto += PASSO_RUA;
    if (a.pose.z > b.pose.z + 5) passaram = t.tempo;
  }
  expect(passaram).toBeGreaterThan(0);
  expect(passaram).toBeLessThan(MOFA);
  expect(junto).toBeLessThan(6);
});

/** Quem joga nunca fica preso mais que isto, em segundos, por causa do trânsito. */
const PRESO = 30;

describe('dez minutos num cruzamento, com quem joga passando por ele', () => {
  const ONDE: [string, P2][] = [['Rua Paraná', [-1026, -746]], ['Avenida Brasil', [-371, -75]], ['Rua Araribóia', [-109, 184]], ['Rua José Leonardi', [-1040, -1112]]];

  it.each(ONDE.flatMap(([nome, onde]) => [1, 2, 3, 4, 5].map((n) => [nome, n, onde] as const)))('%s, sorteio %i: ninguém mofa', (nome, semente, onde) => {
    const r = passarPeloCruzamento(semente, onde);
    process.stdout.write(`CRUZAMENTO ${nome} ${semente}: ele parou no máximo ${r.pior.toFixed(0)} s, os outros ${r.dosOutros.toFixed(0)} s, ${r.voltas} viagens, ${r.vezes} vezes passaram um pelo outro, ${r.junto.toFixed(1)} s um dentro do outro à vista dele (${[...r.pares].join(', ')})\n`);
    expect(r.problemas).toEqual([]);
    expect(r.pior).toBeLessThan(PRESO);
    expect(r.voltas).toBeGreaterThan(2);
    // é a última saída, não o jeito de andar
    expect(r.vezes).toBeLessThan(4);
  }, 180_000);
});
