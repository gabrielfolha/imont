import { describe, expect, it } from 'vitest';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Multidao } from '../src/pessoas/mente/multidao';
import { Estorvos } from '../src/pessoas/mente/plano';
import { Caminhos } from '../src/pessoas/mente/rede';
import { ConsultaCidade } from '../src/real/consulta';
import { Visao } from '../src/real/visao';
import { type BairroReal, bairroReal } from '../src/transito/cidade';
import { type EventoTransito, PASSO_RUA, Transito } from '../src/transito/transito';
import { lerCidade } from './apoio-real';
import { caixa, encostam } from './apoio-transito';

const { indice, relevo, blocos } = lerCidade();
const cidade = new ConsultaCidade(indice, relevo, blocos.values());
const b: BairroReal = bairroReal(cidade);
const ONIBUS = { comprimento: 12.8, largura: 2.54, balanco: 2.9, entreEixos: 6, arranca: 0.95, freia: 1.5 };

describe('ruas da cidade', () => {
  it('as faixas de carro ficam no asfalto, emendam umas nas outras e seguem a mão da rua', () => {
    for (const v of b.vias.values()) {
      expect(v.depois.length, v.id).toBeGreaterThan(0);
      // no fim da rua sem saída a volta leva à outra faixa
      if (!v.retorno) for (const d of v.depois) {
        const [a, c] = [v.linha.em(v.linha.total), b.vias.get(d)!.linha.em(0)];
        expect(Math.hypot(a.x - c.x, a.z - c.z), `${v.id} > ${d}`).toBeLessThan(0.05);
      }
      if (v.passa) continue;
      const m = v.linha.em(v.linha.total / 2);
      const r = cidade.ruaPerto(m.x, m.z, (q) => q.tipo !== 'servico')!;
      expect(r.onde, v.id).toBe('pista');
      expect(r.distancia + 1, v.id).toBeLessThan(r.via.g);
      if (v.linha.total <= 12) continue;
      const segue = Math.cos(m.rumo - cidade.sentidoEm(m.x, m.z)!);
      // na mão dupla estreita, com carro parado dos dois lados, o trânsito vai por cima do eixo: ali não há lado, e valem as duas mãos
      expect(!r.via.maoUnica && r.distancia < 0.3 ? Math.abs(segue) : segue, v.id).toBeGreaterThan(0.95);
    }
  });

  it('quem anda a pé fica na calçada e chega de uma esquina a outra pelas faixas', () => {
    for (const p of b.aPe.passeios) {
      for (const [x, , z] of p.pontos) expect(cidade.ruaPerto(x, z, (q) => q.tipo !== 'servico')!.onde, p.id).not.toBe('pista');
    }
    const c = new Caminhos(b.aPe);
    const de = c.achar(indice.partida.x, indice.partida.z);
    const alcanca = b.aPe.passeios.filter((p) => c.ir(de, { passeio: p.id, metros: 0.01 })).length;
    expect(alcanca / b.aPe.passeios.length).toBeGreaterThan(0.6);
    expect(b.aPe.passeios.length).toBeGreaterThan(b.vias.size / 4);
  });
});

describe('trânsito na cidade', () => {
  it('ninguém anda numa rua que não se liga a nenhuma outra', () => {
    for (const v of b.vias.values()) if (v.retorno) expect(b.vias.get(v.depois[0]!)!.retorno, v.id).toBeUndefined();
  });

  it.each([5, 6, 7])('dez minutos com carros e ônibus, sorteio %i: ninguém bate, ninguém encalha e os ônibus param nos pontos', (semente) => {
    const t = new Transito(b, semente);
    for (let i = 0; i < 40; i++) t.por();
    const onibus = b.linhas.slice(0, 3).map((l) => t.porOnibus(ONIBUS, [l]));
    t.espalhar();
    const eventos: EventoTransito[] = [];
    t.ouvintes.add((e) => eventos.push(e));
    const andou = t.motoristas.map(() => 0);
    const parado = t.motoristas.map(() => 0);
    const pontos = onibus.map(() => new Set<string>());
    let [batidas, maior] = [0, 0];
    for (let i = 0; i < 600 / PASSO_RUA; i++) {
      const antes = t.motoristas.map((m) => m.s);
      t.avancar(PASSO_RUA + 1e-9);
      t.motoristas.forEach((m, k) => {
        if (!t.naRua(m)) return;
        andou[k]! += Math.max(0, m.s - antes[k]!);
        parado[k] = m.v < 0.05 ? parado[k]! + PASSO_RUA : 0;
        maior = Math.max(maior, parado[k]!);
      });
      onibus.forEach((o, k) => o.linha!.aberto && pontos[k]!.add(o.trecho(o.s).via.id));
      if (i % 5) continue;
      const formas = t.motoristas.filter((m) => t.naRua(m)).map(caixa);
      formas.forEach((f, x) => formas.slice(x + 1).forEach((g) => encostam(f, g) && batidas++));
    }
    expect(batidas).toBe(0);
    expect(maior).toBeLessThan(100);
    expect(Math.min(...andou)).toBeGreaterThan(600);
    for (const p of pontos) expect(p.size).toBeGreaterThan(0);
  }, 60_000);
});

describe('vida em volta de quem joga', () => {
  it('carros e gente acompanham o passeio pela cidade, e ninguém surge nem some à vista', () => {
    const t = new Transito(b, 9);
    for (let i = 0; i < 16; i++) t.por();
    const onibus = t.porOnibus(ONIBUS, b.linhas);
    const gente = new Multidao(b.aPe, new Estorvos([]), 9);
    const visao = new Visao((x, z, r) => cidade.prediosPerto(x, z, r), (x, z) => cidade.altura(x, z));
    const voltas = new Set<readonly string[]>();
    const aVista: string[] = [];
    let mudancas = 0;
    const guia = new Transito(b, 21);
    const eu = guia.por();
    guia.espalhar();
    const olhar = () => {
      const { x, z, rumo } = eu.pose;
      t.entradas.foco = { x, z, perto: 45, longe: 135 };
      gente.foco = { x, z, raio: 55 };
      visao.apontar(x - Math.sin(rumo) * 6, z - Math.cos(rumo) * 6, rumo, 0.7);
      return { x, z };
    };
    olhar();
    const arredor = gente.acompanharFoco(visao.escondido, (p) => {
      mudancas++;
      if (!visao.escondido(p.x, p.z)) aVista.push(`pessoa ${p.id} surge a ${Math.hypot(p.x - gente.foco!.x, p.z - gente.foco!.z).toFixed(0)} m, em ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    });
    t.entradas.escondido = visao.escondido;
    t.espalhar();
    for (let i = 0; i < 24; i++) {
      const [x, z, rumo] = arredor.lugar(gente.foco!, true) ?? [0, 0, 0];
      gente.por(sortearAparencia(i), x, z, rumo);
    }
    let [carrosPerto, gentePerto, vezes] = [0, 0, 0];
    for (let i = 0; i < 300 / PASSO_RUA; i++) {
      guia.avancar(PASSO_RUA + 1e-9);
      const { x, z } = olhar();
      const antes = t.motoristas.map((m) => t.naRua(m) && m.em(m.s - m.veiculo.comprimento / 2));
      t.avancar(PASSO_RUA + 1e-9);
      gente.avancar(PASSO_RUA, []);
      t.motoristas.forEach((m, k) => {
        if (t.naRua(m) === !!antes[k]) return;
        const p = antes[k] || m.em(m.s - m.veiculo.comprimento / 2);
        mudancas++;
        if (Math.hypot(p.x - x, p.z - z) < 270 && !visao.escondido(p.x, p.z)) aVista.push(`${m === onibus ? 'ônibus' : 'carro'} ${m.id} ${antes[k] ? 'some' : 'surge'} a ${Math.hypot(p.x - x, p.z - z).toFixed(0)} m, em ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
        if (m === onibus && t.naRua(m)) voltas.add(m.linha!.vias);
      });
      if (i % 30) continue;
      vezes++;
      carrosPerto += t.motoristas.filter((m) => t.naRua(m) && Math.hypot(m.pose.x - x, m.pose.z - z) < 135).length;
      gentePerto += gente.pessoas.filter((p) => Math.hypot(p.x - x, p.z - z) < 77).length;
    }
    expect(aVista).toEqual([]);
    expect(mudancas).toBeGreaterThan(20);
    expect(carrosPerto / vezes).toBeGreaterThan(9);
    expect(gentePerto / vezes).toBeGreaterThan(17);
  });
});
