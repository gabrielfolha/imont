import { AVULSAS } from './avulsas';
import { PASSAGEIROS } from './passageiros';
import { PATRAO } from './patrao';
import { SERVICOS } from './servicos';

/** O banco inteiro: cada chave tem jeitos diferentes de dizer a mesma coisa. */
export const FALAS: Readonly<Record<string, readonly string[]>> = { ...PASSAGEIROS, ...SERVICOS, ...PATRAO, ...AVULSAS };

/**
 * Uma fala da chave. Não repete enquanto houver outra que ainda não saiu, nem emenda a última da volta passada.
 * `usadas` vai para o progresso salvo.
 */
export function falar(chave: string, usadas: Record<string, number[]>, sorte: () => number = Math.random): string {
  const l = FALAS[chave];
  if (!l) throw new Error(`Não há fala para ${chave}`);
  let ja = usadas[chave] ?? [];
  if (ja.length >= l.length) ja = l.length > 1 ? ja.slice(-1) : [];
  const livres = l.map((_, i) => i).filter((i) => !ja.includes(i));
  const i = livres[Math.floor(sorte() * livres.length)] ?? 0;
  usadas[chave] = [...ja, i];
  return l[i]!;
}
falar.tem = (chave: string): boolean => chave in FALAS;
