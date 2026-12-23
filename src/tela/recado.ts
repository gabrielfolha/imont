import type { Motivo, Queixa } from '../jogo/incomodo';

const ONDE: Readonly<Record<Motivo, string>> = {
  garagem: 'o carro está tapando a garagem',
  prende: 'o carro prendeu o de outra pessoa',
  rua: 'o carro está trancando a rua',
  calcada: 'o carro está em cima da calçada',
  vaga: 'o carro ficou no meio do caminho',
};

/** O que o jogador lê quando alguém reclama. Quem só olhou não fala nada. */
export function recadoDe({ motivo, reacao, carro }: Queixa): string {
  if (reacao === 'olha') return '';
  const placa = carro.identidade.placa;
  if (reacao === 'buzina') return `Buzinaram: ${ONDE[motivo]} (${placa})`;
  if (reacao === 'aparece') return `Tem gente esperando: ${ONDE[motivo]} (${placa})`;
  return `Estão reclamando alto: ${ONDE[motivo]} (${placa})`;
}
