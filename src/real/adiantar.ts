import { carregarCarro, catalogo } from '../garagem/catalogo';
import type { ItemGaragem } from '../carros';
import type { Comeco } from '../historia/comeco';
import { lerOpcoes } from '../jogo/ajustes';
import { type ConsultaCidade, carregarCidade } from './consulta';
import type { Indice } from './formato';
import { aquecerFrota } from './frota-parada';
import { Gerador } from './gerador';

/** O que a cidade precisa ter em mãos para abrir, fora a física. */
export interface Adiantado {
  indice: Indice;
  gerador: Gerador;
  mapas: ConsultaCidade;
  /** O carro do jogador. */
  carro: ItemGaragem;
  /** De onde a vida do personagem continua; nulo na cidade experimental. */
  comeco: Comeco | null;
  onde: { x: number; z: number; rumo: number };
}

/**
 * Baixa de uma vez tudo o que a abertura da cidade usa, junto com a física: pedidos um depois do outro, cada arquivo
 * esperava o anterior chegar. As fotos ficam de fora: vêm por último e não seguram nem o menu nem o carro.
 */
export async function adiantar(base: string, historia: Promise<typeof import('../historia/comeco')> | null): Promise<Adiantado> {
  // entrar em qualquer carro da rua pede o modelo inteiro dele à mão, e o trânsito usa a versão leve de todos
  const frota = Promise.all([aquecerFrota(), ...catalogo.map((c) => carregarCarro(c.id).catch(() => null))]);
  const meu = carregarCarro(lerOpcoes().carro);
  const indice = (await (await fetch(`${base}indice.json`)).json()) as Indice;
  const gerador = new Gerador(indice, base);
  const dia = await historia;
  // ?cidade&x=..&z=..&rumo=.. começa em outro ponto (para testar)
  const consulta = new URLSearchParams(location.search);
  const pedido = (de: { x: number; z: number; rumo?: number }) => {
    const numero = (nome: 'x' | 'z' | 'rumo') => (consulta.has(nome) ? Number(consulta.get(nome)) : (de[nome] ?? 0));
    return { x: numero('x'), z: numero('z'), rumo: numero('rumo') };
  };
  const perto = pedido(dia?.pertoDeOnde(indice) ?? indice.partida);
  gerador.adiantar(perto.x, perto.z, indice.lado);
  const mapas = await carregarCidade(base, perto, indice);
  const { restaurante } = mapas.lotes;
  // o restaurante é medido pela rua em frente, que pode estar longe de onde ele acorda
  if (restaurante) await mapas.garantir(restaurante.x, restaurante.z);
  const comeco = dia?.ondeComecar(mapas) ?? null;
  await frota;
  return { indice, gerador, mapas, carro: await meu, comeco, onde: pedido(comeco?.carro ?? indice.partida) };
}
