/** O código da sala: longo e sorteado, vai depois do # do endereço, que o navegador nunca manda a servidor nenhum. */

/** Bytes sorteados: 18 dão 144 bits, e viram 24 letras. */
const BYTES = 18;
const FORMATO = /^[A-Za-z0-9_-]{24}$/;

const emLetras = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

export const sortear = (bytes = BYTES): string => emLetras(crypto.getRandomValues(new Uint8Array(bytes)));

/** O código no fim de um endereço, ou nulo se ali não há um inteiro. */
export function codigoDe(endereco: string): string | null {
  const c = /[#&]sala=([^&]*)/.exec(endereco)?.[1] ?? '';
  return FORMATO.test(c) ? c : null;
}

export const enderecoDa = (codigo: string, aqui: string): string => `${aqui.replace(/#.*$/, '')}#sala=${codigo}`;

export interface Chaves {
  /** O nome por que os retransmissores juntam as pessoas. Dele não se volta ao código. */
  sala: string;
  /** Cifra a combinação entre os dois lados: quem só vê o nome da sala não entra. */
  senha: string;
}

/** Nome e senha saem do mesmo código por contas diferentes: quem conhece um não chega ao outro. */
export async function chavesDe(codigo: string): Promise<Chaves> {
  const conta = async (para: string) => emLetras(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${para}:${codigo}`))));
  return { sala: (await conta('sala')).slice(0, 32), senha: await conta('senha') };
}
