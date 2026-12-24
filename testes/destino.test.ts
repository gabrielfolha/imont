import { describe, expect, it } from 'vitest';
import type { FichaCarro } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import { sorteio } from '../src/mapa/sorteio';
import { type Forma2, distancia, formaDoCarro } from '../src/pessoas/mente/plano';
import { ConsultaCidade, dentroDoContorno } from '../src/real/consulta';
import { calcadaPerto, carroLivre, encostam, vagaPerto } from '../src/real/destino';
import type { Bloco } from '../src/real/formato';
import { vistoDeCima } from '../src/real/hora-da-guia';
import { carrosParados as daRua } from '../src/real/parados';
import { cidadeDaHistoria } from './apoio-historia';
import { cidadeSobPedido, gerar } from './apoio-real';

const cidade = cidadeSobPedido();
const L = cidade.indice.lado;
const grafo = cidadeDaHistoria().ruas;
const fichas: FichaCarro[] = catalogo.map((c) => c.ficha);
const postes = new Map<string, Forma2[]>();

/** O que o jogo teria em volta deste ponto: os blocos, os carros parados e o que está em pé na calçada. */
function emVolta(x: number, z: number): { mapas: ConsultaCidade; coisas: Forma2[] } {
  const [i, j] = [Math.floor(x / L), Math.floor(z / L)];
  cidade.emVoltaDe(i, j);
  const blocos: Bloco[] = [];
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const bloco = cidade.blocos.get(`${a}_${b}`);
    if (bloco) blocos.push(bloco);
  }
  const mapas = new ConsultaCidade(cidade.indice, cidade.relevo, blocos);
  const k = `${i}_${j}`;
  if (cidade.blocos.has(k) && !postes.has(k)) postes.set(k, gerar(cidade, i, j).soltas.coisas.map((s): Forma2 => ({ tipo: 'circulo', x: s.x, z: s.z, r: s.nome === 'arvore' ? 0.45 : 0.3 })));
  const parados = mapas.vias.filter((v) => v.estacoes.some((e) => Math.hypot(e.x - x, e.z - z) < 180)).flatMap(daRua);
  return { mapas, coisas: [...(postes.get(k) ?? []), ...parados.map((c): Forma2 => vistoDeCima(c))] };
}

/** Destinos espalhados pela cidade inteira: a beira de uma rua qualquer, sempre os mesmos. */
function destinos(n: number): { x: number; z: number }[] {
  const r = sorteio(1225);
  const lista = [...grafo.ligadas].filter((i) => grafo.via(i).tipo !== 'rodovia' && grafo.via(i).tipo !== 'servico');
  return Array.from({ length: n }, () => {
    const peca = lista[Math.floor(r() * lista.length)]!;
    const lado = r() < 0.5 ? 1 : -1;
    return grafo.ponto({ peca, s: grafo.pecas[peca]!.s0 + grafo.pecas[peca]!.tamanho * r(), fora: lado * grafo.via(peca).g });
  });
}

describe('ir direto para um lugar', () => {
  it('em 240 destinos: carro no asfalto, fora de prédio, na mão certa e sem tocar em nada; pessoa na calçada', () => {
    let [carros, pessoas, pior, soma] = [0, 0, 0, 0];
    const lista = destinos(240);
    lista.forEach((alvo, n) => {
      const { mapas, coisas } = emVolta(alvo.x, alvo.z);
      const ficha = fichas[n % fichas.length]!;
      const onde = `destino ${n}`;
      const vaga = vagaPerto(mapas, coisas, ficha, alvo);
      if (vaga) {
        carros++;
        const longe = Math.hypot(vaga.x - alvo.x, vaga.z - alvo.z);
        [pior, soma] = [Math.max(pior, longe), soma + longe];
        const caixa = formaDoCarro(ficha, vaga.x, vaga.z, vaga.rumo);
        const [s, c] = [Math.sin(vaga.rumo), Math.cos(vaga.rumo)];
        for (const l of [-caixa.hx, 0, caixa.hx]) for (const q of [-caixa.hz, 0, caixa.hz]) {
          const [x, z] = [caixa.x + l * c + q * s, caixa.z - l * s + q * c];
          const r = mapas.ruaPerto(x, z)!;
          expect(r.onde, onde).toBe('pista');
          expect(mapas.prediosPerto(x, z, 1).some((p) => dentroDoContorno(x, z, p.contorno)), onde).toBe(false);
          // no chão: a altura ali é a do asfalto da rua, e não um buraco nem um telhado
          expect(Math.abs(mapas.altura(x, z) - r.y), onde).toBeLessThan(1.5);
        }
        for (const o of coisas) expect(encostam(caixa, o, 0.3), onde).toBe(false);
        // na mão certa e alinhado: na mão única, o sentido dela; na dupla, à direita do eixo
        const r = mapas.ruaPerto(vaga.x, vaga.z, (v) => v.tipo !== 'servico' && v.tipo !== 'rodovia')!;
        const torto = Math.abs(Math.atan2(Math.sin(vaga.rumo - r.rumo), Math.cos(vaga.rumo - r.rumo)));
        if (r.via.maoUnica) expect(torto, onde).toBeLessThan(0.15);
        else {
          expect(Math.min(torto, Math.PI - torto), onde).toBeLessThan(0.15);
          const indo = torto < Math.PI / 2 ? 1 : -1;
          // `lado` 1 é a esquerda de quem segue as estações
          if (r.distancia > 0.2) expect(r.lado * indo, onde).toBe(-1);
        }
      }
      const pe = calcadaPerto(mapas, coisas, alvo);
      if (pe) {
        pessoas++;
        expect(mapas.prediosPerto(pe.x, pe.z, 1).some((p) => dentroDoContorno(pe.x, pe.z, p.contorno)), onde).toBe(false);
        for (const o of coisas) expect(distancia(o, pe.x, pe.z).d, onde).toBeGreaterThan(0.35);
        expect(mapas.ruaPerto(pe.x, pe.z), onde).not.toBeNull();
      }
    });
    console.log(`carro em ${carros}/${lista.length} (média ${(soma / carros).toFixed(1)} m, pior ${pior.toFixed(0)} m); a pé em ${pessoas}/${lista.length}`);
    expect(carros).toBeGreaterThanOrEqual(230);
    expect(pessoas).toBeGreaterThanOrEqual(230);
  }, 180_000);

  it('com o lugar tomado, para mais adiante sem encostar', () => {
    const alvo = destinos(1)[0]!;
    const { mapas, coisas } = emVolta(alvo.x, alvo.z);
    const ficha = fichas[0]!;
    const a = vagaPerto(mapas, coisas, ficha, alvo)!;
    const tomado = formaDoCarro(ficha, a.x, a.z, a.rumo);
    expect(carroLivre(mapas, [...coisas, tomado], ficha, a)).toBe(false);
    const b = vagaPerto(mapas, [...coisas, tomado], ficha, alvo)!;
    expect(encostam(formaDoCarro(ficha, b.x, b.z, b.rumo), tomado, 0.3)).toBe(false);
  });
});
