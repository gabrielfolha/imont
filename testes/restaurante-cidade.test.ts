import { describe, expect, it } from 'vitest';
import { catalogo } from '../src/garagem/catalogo';
import { TURNOS } from '../src/jogo/turno/escala';
import { chegada } from '../src/jogo/turno/lugar';
import { ateAFaixa, nascentes, ruaAfora } from '../src/jogo/turno/rua';
import { Sitio } from '../src/jogo/turno/sitio';
import { Turno } from '../src/jogo/turno/turno';
import { PORTOES } from '../src/lugares/restaurante/medidas';
import { RestauranteNaCidade } from '../src/lugares/restaurante/na-cidade';
import { ConsultaCidade } from '../src/real/consulta';
import { lerCidade } from './apoio-real';
import { provar } from './rota-turno';

const { indice, relevo, blocos } = lerCidade();
const cidade = new ConsultaCidade(indice, relevo, blocos.values());
const casa = new RestauranteNaCidade(cidade, cidade.lotes.restaurante!);
const sitio = new Sitio(casa, casa.lugar);
const garagem = catalogo.map((c) => c.ficha);

describe('o restaurante dentro da cidade', () => {
  it('fica de frente para a rua, e nos dois portões a calçada desce até o chão do lote', () => {
    expect(casa.frente.guia).toBeGreaterThan(2);
    expect(casa.frente.guia).toBeLessThan(6);
    for (const { x0, x1 } of Object.values(PORTOES)) for (let x = x0; x <= x1; x += 0.4) expect(Math.abs(casa.frente.calcada(x)), `x ${x}`).toBeLessThan(0.05);
  });

  it('o cliente tem de onde vir e para onde ir pela rua', () => {
    const ate = chegada(garagem[0]!, [], casa.frente);
    // ele aparece antes do portão de saída, e a curva da entrada já pega a pista reta
    const de = nascentes(sitio)[0]!;
    expect(PORTOES.saida.x0 - de[0]).toBeGreaterThan(6);
    for (const [x, z] of ateAFaixa(sitio, de)) expect(sitio.rodavel(x, z), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
    expect(ruaAfora(sitio, ate)!.x - ate.x).toBeGreaterThan(15);
  });

  it('com um carro parado mais adiante, quem vai embora passa ao lado dele', () => {
    const ate = chegada(garagem[0]!, [], casa.frente);
    const parado = { ...ate, x: ate.x + 25, z: -casa.frente.guia - 1.1 };
    const fim = ruaAfora(sitio, ate, [parado])!;
    expect(fim.x).toBeGreaterThan(parado.x + 5);
    expect(parado.z - fim.z).toBeGreaterThan(2);
  });

  it.each(TURNOS.map((t) => [t.id, t] as const))('%s tem saída do começo ao fim, com o carro dele parado em frente', (_id, escala) => {
    const meu = { ...chegada(garagem[1]!, [], casa.frente), x: -27 };
    const t = new Turno(escala, garagem, sitio, [meu]);
    console.log(`${escala.id}: ${provar(t)} viagens`);
  });
});
