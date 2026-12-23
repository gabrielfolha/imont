/**
 * Um mundo só: o jogo abre direto na cidade, com o menu novo (Continuar ou Jogar, Garagem, Ajustes, Teclas e Créditos) e
 * guardando onde o carro ficou. Fica desligado até a cidade ter a casa do personagem e o restaurante: para trocar o jogo
 * de todo mundo, basta mudar esta linha. `?mundo` no endereço liga só para quem abriu assim.
 */
const LIGADO: boolean = false;

export const MUNDO_UNICO = LIGADO || new URLSearchParams(globalThis.location?.search ?? '').has('mundo');
