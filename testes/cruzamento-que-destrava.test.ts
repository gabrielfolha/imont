import { describe, expect, it } from 'vitest';
import { encostados } from '../src/pessoas/mente/transito-perto';
import type { Pessoa } from '../src/pessoas/mente/pessoa';
import { montarBairro } from '../src/transito/bairro';
import type { P2 } from '../src/transito/linha';
import type { Motorista } from '../src/transito/motorista';
import type { Via } from '../src/transito/rede';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { MOFA, QuemJoga, Relogio } from './apoio-jogador';
import { caixa } from './apoio-transito';
import { cidadeViva } from './apoio-vida';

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
/** Metros de rua antes e depois do cruzamento, no caminho de quem joga. */
const [ANTES, DEPOIS] = [70, 40];

describe('dez minutos num cruzamento, com quem joga passando por ele', () => {
  const ONDE: [string, P2][] = [['Rua Paraná', [-1026, -746]], ['Avenida Brasil', [-371, -75]], ['Rua Araribóia', [-109, 184]], ['Rua José Leonardi', [-1040, -1112]]];

  it.each(ONDE.flatMap(([nome, onde]) => [1, 2, 3, 4, 5].map((n) => [nome, n, onde] as const)))('%s, sorteio %i: ninguém mofa', (nome, semente, [cx, cz]) => {
    const c = cidadeViva({ x: cx, z: cz, semente, minutos: 10.3 * 60 });
    const { transito: t } = c;
    const vias = [...t.rede.vias.values()];
    const retos = vias.filter((v) => v.passa?.vira === 0 && Math.hypot(v.linha.em(0).x - cx, v.linha.em(0).z - cz) < 30);
    const via = retos[semente % retos.length]!;
    const caminho = [via];
    const soma = (de: number, ate?: number) => caminho.slice(de, ate).reduce((s, v) => s + v.linha.total, 0);
    const reta = (l: readonly Via[]) => l.filter((v) => !caminho.includes(v)).sort((a, b) => Math.abs(a.passa?.vira ?? 0) - Math.abs(b.passa?.vira ?? 0))[0];
    for (let v; soma(0, caminho.indexOf(via)) < ANTES && (v = reta(vias.filter((q) => q.depois.includes(caminho[0]!.id)))); ) caminho.unshift(v);
    for (let v; soma(caminho.indexOf(via) + 1) < DEPOIS && (v = reta(caminho.at(-1)!.depois.map((d) => t.rede.vias.get(d)!))); ) caminho.push(v);
    const linha = caminho.flatMap((v: Via) => Array.from({ length: Math.ceil(v.linha.total / 1.5) }, (_, i): P2 => {
      const p = v.linha.em(i * 1.5);
      return [p.x, p.z];
    }));
    const eu = new QuemJoga(t, linha, 8);
    eu.sinais = caminho.flatMap((v, i) => (v.passa?.grupo ? [{ s: soma(0, i), via: v }] : []));
    const r = new Relogio(t);
    let [ha, pior, vezes] = [0, 0, 0];
    const juntos = new Set<Motorista>();
    const caidos = new Map<Pessoa, number>();
    for (let k = 0; k < 600 / PASSO_RUA; k++) {
      const { x, z, rumo } = eu.visto.forma;
      if (k % 6 === 0) c.mover(x, z, rumo);
      // ele recomeça o caminho quando não há ninguém ali
      const fora = k < 300 || (eu.s === 0 && t.motoristas.some((m) => t.naRua(m) && Math.hypot(m.pose.x - x, m.pose.z - z) < 8));
      if (!fora) eu.passo();
      c.passo(PASSO_RUA, fora ? [] : [eu.visto]);
      r.olhar();
      // sem o corpo desenhado, é o teste que levanta quem ele atropelou
      for (const p of c.multidao.pessoas) {
        if (!p.caida) caidos.delete(p);
        else if (t.tempo - (caidos.get(p) ?? caidos.set(p, t.tempo).get(p)!) > 6) p.levantar(c.multidao, 'atropelada');
      }
      // atrás de quem espera o sinal, ele também espera por ele
      const daFrente = t.motoristas.find((m) => t.naRua(m) && !m.naVaga && Math.hypot(m.pose.x - x - Math.sin(rumo) * 5, m.pose.z - z - Math.cos(rumo) * 5) < 2.5);
      ha = fora || eu.v > 0.1 ? 0 : ha + (eu.noSinal || daFrente?.comRazao ? 0 : PASSO_RUA);
      pior = Math.max(pior, ha);
      for (const m of t.motoristas) {
        if (m.atravessa.size && !juntos.has(m)) vezes += 0.5;
        if (m.atravessa.size) juntos.add(m);
        else juntos.delete(m);
      }
    }
    process.stdout.write(`CRUZAMENTO ${nome} ${semente}: ele parou no máximo ${pior.toFixed(0)} s, os outros ${r.pior.toFixed(0)} s, ${eu.voltas} viagens, ${vezes} vezes passaram um pelo outro\n`);
    expect(r.problemas).toEqual([]);
    expect(pior).toBeLessThan(PRESO);
    expect(eu.voltas).toBeGreaterThan(2);
    // é a última saída, não o jeito de andar
    expect(vezes).toBeLessThan(4);
  }, 180_000);
});
