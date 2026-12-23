import type { Ruas } from './ruas';
import type { Parada } from './tipos';

/** Faixa de pedestre pintada na ponta da rua: até onde ela vai, em metros (como em src/real/pintura.ts). */
const FAIXA_ATE = 3.7;
const ESQUINA = 5;

/** Tudo que se pode dizer de um carro parado ali. Não é regra nem multa: é o que o vizinho comenta da janela. */
export function avaliarParada(ruas: Ruas, x: number, z: number, rumo: number, carro: { largura: number; comprimento: number }): Set<Parada> {
  const saida = new Set<Parada>();
  const r = ruas.perto(x, z);
  if (!r || r.longe > 9) return saida.add('forada');
  const via = ruas.via(r.peca);
  const { tamanho, s0 } = ruas.pecas[r.peca]!;
  const giro = rumo - ruas.eixo(r.peca, r.s).rumo;
  const sentido = Math.cos(giro) >= 0 ? 1 : -1;
  const lado = r.fora >= 0 ? 1 : -1;
  const vao = via.g - Math.abs(r.fora) - carro.largura / 2;
  const calcada = via.calcada[lado > 0 ? 0 : 1];
  if (calcada > 0 && vao < -0.2) saida.add('calcada');
  if (Math.abs(Math.sin(giro)) > 0.3) saida.add('torto');
  if (vao > 0.75) saida.add('meio');
  if (saida.size === 0) saida.add('guia');
  if (via.maoUnica ? sentido < 0 : lado === sentido && Math.abs(r.fora) > 0.8) saida.add('contramao');
  const meio = carro.comprimento / 2;
  if (vao < 1.4 && via.rebaixos.some((g) => g.lado === lado && Math.abs(r.s + s0 - g.s) < g.largura / 2 + meio - 0.6)) saida.add('garagem');
  via.pontas.forEach((p, i) => {
    if (!p.cruzamento) return;
    const d = (i === 0 ? r.s : tamanho - r.s) - meio;
    if (p.faixaPedestre && d < FAIXA_ATE) saida.add('faixa');
    if (d < ESQUINA) saida.add('esquina');
  });
  return saida;
}
