/**
 * Um mundo só: o jogo abre direto na cidade, com o menu novo (Continuar ou Jogar, Garagem, Ajustes, Teclas e Créditos) e
 * guardando onde o carro ficou. Para voltar o jogo de todo mundo às fases, basta mudar esta linha; `?mundo` continua valendo.
 */
const LIGADO: boolean = true;
/** Endereços que pedem outra coisa: a cidade sem a vida do personagem, o turno no mapa dele e as fases antigas, que não estão no menu. */
const OUTROS = ['cidade', 'turno', 'fases'];

/** O que abre com esta consulta no endereço é o mundo único? */
export function abreOMundo(busca: string): boolean {
  const consulta = new URLSearchParams(busca);
  return consulta.has('mundo') || (LIGADO && !OUTROS.some((o) => consulta.has(o)));
}

export const MUNDO_UNICO = abreOMundo(globalThis.location?.search ?? '');
