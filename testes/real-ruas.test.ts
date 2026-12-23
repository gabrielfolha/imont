import { describe, expect, it } from 'vitest';
import { invasao } from '../src/real/cruzamentos';
import { gerarBloco } from '../src/real/gerar';
import { gerar, lerCidade } from './apoio-real';

const cidade = lerCidade();
const asfalto = (g: ReturnType<typeof gerarBloco>) => g.malhas.filter((m) => m.nome === 'asfalto' || m.nome === 'paralelepipedo' || m.nome === 'bloquete').reduce((s, m) => s + m.indices.length / 3, 0);

describe('ruas da cidade: o que nunca pode acontecer', () => {
  it('nenhuma parte falha ao gerar os blocos do centro', () => {
    for (const k of cidade.indice.blocos) {
      const [i, j] = k.split('_').map(Number) as [number, number];
      expect(gerar(cidade, i, j).avisos, `bloco ${k}`).toEqual([]);
    }
  });

  it('um bloco gerado sem os vizinhos sai com a rua inteira e sem exceção', () => {
    // é o caso da rua comprida de que só se conhece um pedaço: a calçada pode não saber medir, a rua não pode sumir
    for (const [k, b] of cidade.blocos) {
      const completo = gerar(cidade, b.i, b.j);
      const sozinho = gerarBloco(b.i, b.j, cidade.indice.lado, [b], cidade.relevo.altura, []);
      expect(asfalto(sozinho), `bloco ${k}`).toBe(asfalto(completo));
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
