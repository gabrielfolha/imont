/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { invasao } from '../src/real/cruzamentos';
import { lerBloco } from '../src/real/formato';
import { gerarBloco } from '../src/real/gerar';
import { carrosParados, ladosComVaga } from '../src/real/parados';
import { lerRuas } from '../src/real/ruas';
import { gerar, lerCidade } from './apoio-real';

const cidade = lerCidade();
/**
 * Área de asfalto (e dos outros pisos de pista) do bloco, em m². É área e não contagem de triângulos: a calçada corta a
 * rua em fileiras onde muda o dono dela, e o dono pode ser um prédio do bloco vizinho; a fileira a mais divide o mesmo
 * asfalto em mais triângulos sem mudar a forma.
 */
const asfalto = (g: ReturnType<typeof gerarBloco>): number => {
  let area = 0;
  for (const m of g.malhas) {
    if (m.nome !== 'asfalto' && m.nome !== 'paralelepipedo' && m.nome !== 'bloquete') continue;
    const p = m.posicoes;
    for (let t = 0; t < m.indices.length; t += 3) {
      const [a, b, c] = [m.indices[t]! * 3, m.indices[t + 1]! * 3, m.indices[t + 2]! * 3];
      const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
      const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
      area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
  }
  return area;
};

describe('rodovia não é lugar de estacionar', () => {
  // o grafo da cidade inteira, lido do disco como o jogo lê pela rede
  const ruas = lerRuas(JSON.parse(readFileSync(fileURLToPath(new URL('../public/cidade/ruas.json', import.meta.url)), 'utf8')));
  const deEstrada = (nome: string) => /^Rodovia\b/i.test(nome);
  const lateral = (nome: string) => /\bVia Lateral\b/i.test(nome);

  it('toda via com nome de rodovia é rodovia: sem calçada e sem vaga', () => {
    const estradas = ruas.vias.filter((v) => deEstrada(v.nome));
    expect(estradas.length).toBeGreaterThan(40);
    for (const v of estradas) {
      expect(v.tipo, `${v.nome}, trecho ${v.trecho}`).toBe('rodovia');
      expect(v.vagas, `${v.nome}, trecho ${v.trecho}`).toEqual([]);
    }
  });

  it('nenhuma rodovia do grafo tem vaga, e a via lateral também não', () => {
    for (const v of ruas.vias) if (v.tipo === 'rodovia' || lateral(v.nome)) expect(v.vagas, `${v.nome}, trecho ${v.trecho}`).toEqual([]);
    expect(ruas.vias.some((v) => lateral(v.nome))).toBe(true);
  });

  it('nos blocos, peça de rodovia ou de via lateral não tem lado com vaga nem carro parado', () => {
    // os blocos em volta de um pedaço da rodovia do sul e da via lateral, lidos direto do disco
    const pasta = fileURLToPath(new URL('../public/cidade/', import.meta.url));
    const alvo = ruas.vias.filter((v) => deEstrada(v.nome) || lateral(v.nome));
    const chaves = new Set(alvo.flatMap((v) => v.pontos.map(([x, z]) => `${Math.floor(x / 200)}_${Math.floor(z / 200)}`)));
    let pecas = 0;
    for (const k of [...chaves].filter((q) => cidade.indice.blocos.includes(q) || existsSync(`${pasta}b_${q}.json`)).slice(0, 60)) {
      const b = lerBloco(JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8')), cidade.indice.lado);
      for (const v of b.vias) {
        if (v.tipo !== 'rodovia' && !lateral(v.nome)) continue;
        pecas++;
        expect(ladosComVaga(v), `${v.nome}, bloco ${k}`).toEqual([]);
        expect(carrosParados(v), `${v.nome}, bloco ${k}`).toEqual([]);
      }
    }
    expect(pecas).toBeGreaterThan(50);
  });
});

describe('ruas da cidade: o que nunca pode acontecer', () => {
  it('nenhuma parte falha ao gerar os blocos do centro', () => {
    for (const k of cidade.indice.blocos) {
      const [i, j] = k.split('_').map(Number) as [number, number];
      expect(gerar(cidade, i, j).avisos, `bloco ${k}`).toEqual([]);
    }
  });

  it('um bloco gerado sem os vizinhos sai com a rua inteira e sem exceção', () => {
    // (no jogo o obreiro sempre entrega os vizinhos que existem: a rua não muda ao dirigir; aqui é o caso extremo)
    // é o caso da rua comprida de que só se conhece um pedaço: a calçada pode não saber medir, a rua não pode sumir
    for (const [k, b] of cidade.blocos) {
      const completo = gerar(cidade, b.i, b.j);
      const sozinho = gerarBloco(b.i, b.j, cidade.indice.lado, [b], cidade.relevo.altura, []);
      const [so, tudo] = [asfalto(sozinho), asfalto(completo)];
      expect(tudo, `bloco ${k}`).toBeGreaterThan(100);
      // a mesma pista, a menos de dois milésimos (as fileiras a mais mexem na área de um remendo de curva, não na rua)
      expect(Math.abs(so - tudo) / tudo, `bloco ${k}: ${so.toFixed(1)} m² sozinho, ${tudo.toFixed(1)} m² com os vizinhos`).toBeLessThan(0.002);
    }
  });

  it('o bico do canteiro e a calçada da esquina não entram na faixa de quem cruza', () => {
    // o defeito que fazia o carro pular: a ponta entre duas pistas coladas avançava até 3 m no cruzamento.
    // A medida olha o miolo da pista (sem o último metro junto à guia) de cada rua, da boca para dentro; as bocas
    // desencontradas de um cruzamento largo ainda acusam perto de 2 m sem haver nada no caminho.
    let pior = { metros: 0, x: 0, z: 0 };
    for (const b of cidade.blocos.values()) {
      for (const c of b.cruzamentos) {
        const q = invasao(c);
        if (q.metros > pior.metros) pior = q;
      }
    }
    console.log(`maior entrada de esquina em faixa no centro: ${pior.metros.toFixed(2)} m em (${pior.x.toFixed(0)}, ${pior.z.toFixed(0)})`);
    expect(pior.metros).toBeLessThan(2.2);
  });

  it('no cruzamento comum, o bico fecha reto de uma boca à outra', () => {
    // Rua Guarani com Rua Pedro Ramires de Mello, no caminho de casa ao trabalho
    const todos = [...cidade.blocos.values()].flatMap((b) => b.cruzamentos);
    const c = todos.reduce((m, q) => (Math.hypot(q.x - 98, q.z - 73) < Math.hypot(m.x - 98, m.z - 73) ? q : m));
    expect(Math.hypot(c.x - 98, c.z - 73)).toBeLessThan(25);
    expect(invasao(c).metros).toBeLessThan(0.3);
  });
});
