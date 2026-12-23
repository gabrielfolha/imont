import { carregarCarro, catalogo } from '../garagem/catalogo';
import type { Comeco } from '../historia/comeco';
import { type ConsultaCidade, carregarCidade } from './consulta';
import type { Indice } from './formato';
import { aquecerFrota } from './frota-parada';
import { Gerador } from './gerador';

/** O que a cidade precisa ter em mãos para abrir, fora a física. */
export interface Adiantado {
  indice: Indice;
  gerador: Gerador;
  mapas: ConsultaCidade;
  /** De onde a vida do personagem continua; nulo na cidade experimental. */
  comeco: Comeco | null;
  onde: { x: number; z: number; rumo: number };
}

/**
 * Baixa de uma vez tudo o que a abertura da cidade usa, junto com a física: pedidos um depois do outro, cada arquivo
 * esperava o anterior chegar. `historia` traz de onde a vida do personagem continua; sem ela, o carro
 * nasce no centro. As fotos ficam de fora: vêm por último e não seguram nem o menu nem o carro.
 */
export async function adiantar(base: string, historia: Promise<typeof import('../historia/comeco')> | null): Promise<Adiantado> {
  // primeiro o que tem conta para fazer depois de chegar: o índice, o relevo e quem levanta os blocos
  const buscar = (arquivo: string) => fetch(`${base}${arquivo}`, { priority: 'high' });
  const vemIndice = buscar('indice.json').then((r) => r.json() as Promise<Indice>);
  const relevo = buscar('relevo.bin').then((r) => r.arrayBuffer());
  relevo.catch(() => undefined);
  const gerador = new Gerador(base, vemIndice);
  const [indice, dia] = await Promise.all([vemIndice, historia]);
  // ?cidade&x=..&z=..&rumo=.. começa em outro ponto (para testar)
  const consulta = new URLSearchParams(location.search);
  const pedido = (de: { x: number; z: number; rumo?: number }) => {
    const numero = (nome: 'x' | 'z' | 'rumo') => (consulta.has(nome) ? Number(consulta.get(nome)) : (de[nome] ?? 0));
    return { x: numero('x'), z: numero('z'), rumo: numero('rumo') };
  };
  const perto = pedido(dia?.pertoDeOnde(indice) ?? indice.partida);
  gerador.adiantar(perto.x, perto.z, indice.lado);
  const vemCidade = carregarCidade(base, perto, { indice, relevo });
  // entrar em qualquer carro da rua pede o modelo inteiro dele à mão, e o trânsito usa a versão leve de todos
  const frota = Promise.all([aquecerFrota(), ...catalogo.map((c) => carregarCarro(c.id).catch(() => null))]);
  const mapas = await vemCidade;
  const { restaurante } = mapas.lotes;
  // o restaurante é medido pela rua em frente, que pode estar longe de onde ele acorda
  if (restaurante) await mapas.garantir(restaurante.x, restaurante.z);
  const comeco = dia?.ondeComecar(mapas) ?? null;
  await frota;
  return { indice, gerador, mapas, comeco, onde: pedido(comeco?.carro ?? indice.partida) };
}
