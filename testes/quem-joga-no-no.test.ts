import { describe, expect, it } from 'vitest';
import { encostados } from '../src/pessoas/mente/transito-perto';
import { montarBairro } from '../src/transito/bairro';
import type { P2 } from '../src/transito/linha';
import type { Motorista } from '../src/transito/motorista';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { QuemJoga, daGente, encostar } from './apoio-jogador';
import { caixa } from './apoio-transito';

/** Uma rua de mão dupla de 8,8 m, sem farol, que chega a um cruzamento; quem joga vem dele, na mão dele. */
function boca(semente = 1) {
  const nos = [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 120 }, { id: 'c', x: 0, z: 240 }, { id: 'd', x: -120, z: 120 }, { id: 'e', x: 120, z: 120 }];
  const rua = { pista: 8.8, calcada: 2 };
  const t = new Transito(montarBairro(nos, [{ id: 'r', de: 'a', ate: 'b', ...rua }, { id: 'c', de: 'b', ate: 'c', ...rua }, { id: 'd', de: 'd', ate: 'b', ...rua }, { id: 'e', de: 'b', ate: 'e', ...rua }]), semente);
  t.entradas.escondido = t.entradas.foraDaTela = () => false;
  const vem = t.rede.vias.get('r:ida')!;
  const vias = [...t.rede.vias.values()];
  const reto = vias.find((v) => v.passa?.vira === 0 && v.depois.includes('r:volta'))!;
  const linha = [reto, t.rede.vias.get('r:volta')!].flatMap(({ linha: l }) => Array.from({ length: Math.floor(l.total) }, (_, i): P2 => {
    const p = l.em(i);
    return [p.x, p.z];
  }));
  return { t, vem, linha, reto };
}

function por(t: Transito, s: number, lado = 0): Motorista {
  const m = t.por();
  t.entradas.fora.delete(m);
  m.largar('r:ida', s, 0);
  // vira à esquerda, por cima do caminho de quem joga
  m.guia = (depois) => depois.find((d) => t.rede.vias.get(d)!.passa?.vira === 1);
  m.rota.length = 1;
  m.planejar();
  if (lado) Object.assign(m, { lado, querLado: lado, contorna: s + 14 });
  return m;
}

describe('quem joga na mão dele, na boca do cruzamento, com o trânsito de nariz para ele', () => {
  it.each([1, 2, 3])('um na contramão, outro ao lado na mão certa e fila atrás: em 30 s ele passa (sorteio %i)', (semente) => {
    const { t, vem, linha, reto } = boca(semente);
    const fim = vem.linha.total;
    const eu = new QuemJoga(t, linha, 5, 4.6);
    // ele já está no cruzamento: o nariz do que veio pela contramão está a 5 m do dele, e o do que vem na mão certa a 7 m
    eu.s = reto.linha.total - 5 + 0.9 - 2.05;
    const torto = por(t, fim - 0.9, 2.9);
    const certo = por(t, fim - 2.9);
    // a fila não tem para onde voltar: há um carro largado atrás dela
    // e o que vinha atrás do da contramão levou uma batida: está solto ali
    const batido = por(t, fim - 5.7, 2.9);
    const tentarSeguir = encostar(t, batido);
    const fila = [batido, ...[7.2, 12.4, 17.6].map((d) => por(t, fim - d))];
    const l = vem.linha.em(fim - 24.6);
    const largado = { forma: { tipo: 'caixa' as const, x: l.x, z: l.z, rumo: 0, hx: 0.9, hz: 2.1 }, vx: 0, vz: 0, jogador: false };
    let [saiu, junto] = [0, 0];
    for (let k = 0; k < 90 / PASSO_RUA && !saiu; k++) {
      eu.passo();
      tentarSeguir();
      t.estorvos = [largado, ...daGente(t, [eu.visto])];
      t.avancar(PASSO_RUA + 1e-9);
      for (const m of [torto, certo, ...fila]) if (encostados(caixa(m), eu.visto.forma as ReturnType<typeof caixa>, 0)) junto += PASSO_RUA;
      if (eu.s > 40) saiu = t.tempo;
    }
    process.stdout.write(`BOCA ${semente}: ele saiu aos ${saiu.toFixed(0)} s, parou no máximo ${eu.pior.toFixed(0)} s\n`);
    expect(junto).toBe(0);
    expect(saiu).toBeGreaterThan(0);
    expect(eu.pior).toBeLessThan(30);
  });

  it('para passar por quem parou na faixa dele, ninguém entra na mão de quem joga que vem perto', () => {
    const { t, vem } = boca();
    const [m, parou] = [por(t, 44), por(t, 54)];
    const [p, q] = [vem.linha.em(52), t.rede.vias.get('r:volta')!.linha];
    const dele = q.em(q.achar(p.x, p.z + 12).s);
    const ele = { forma: { tipo: 'caixa' as const, x: dele.x, z: dele.z, rumo: Math.PI, hx: 0.87, hz: 2.05 }, vx: 0, vz: 0 };
    // levou uma batida e ficou ali
    t.soltar(parou, { ...parou.pose, vx: 0, vz: 0 });
    let [foi, depois] = [0, 0];
    for (let k = 0; k < 90 / PASSO_RUA; k++) {
      // aos 45 s quem joga vai embora
      const vem = t.tempo < 45;
      t.estorvos = daGente(t, vem ? [ele] : []);
      t.avancar(PASSO_RUA + 1e-9);
      if (vem) foi = Math.max(foi, m.lado);
      else if (m.pose.z > parou.pose.z + 5) depois ||= t.tempo;
    }
    process.stdout.write(`MÃO DELE: foi ${foi.toFixed(1)} m para a esquerda com ele ali, e passou aos ${depois.toFixed(0)} s\n`);
    expect(foi).toBeLessThan(1);
    expect(depois).toBeGreaterThan(45);
  });
});
