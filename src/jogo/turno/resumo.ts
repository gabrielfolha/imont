import type { Fechamento } from './turno';

const MANCHETE = { 3: 'O dono já perguntou se você pode vir amanhã.', 2: 'Deu para o lanche. Com calma, dá para o jantar.', 1: 'O dono anotou o seu nome. Não disse em qual lista.' } as const;

const um = <T>(l: readonly T[], n: number): T => l[n % l.length]!;

const CONTENTE = ['e disse que volta. Eles sempre dizem.', 'e elogiou o jeito que você fecha a porta.', 'e ainda acenou da esquina.'] as const;
const LIMPO = ['Nenhum raspão. A lataria da cidade agradece.', 'Nenhum raspão. Tem gente que não acredita.'] as const;

/** O fim do turno em poucas linhas, como quem conta para um amigo: nada de nota, nem de lista de erros. */
export function resumo(f: Fechamento): { manchete: string; linhas: string[] } {
  const { servicos, toques, tempo, estrelas } = f;
  const porValor = [...servicos].sort((a, b) => b.conta.valor - a.conta.valor);
  const [melhor] = porValor;
  // o pior só é assunto se o cliente descontou alguma coisa
  const pior = porValor.reverse().find(({ conta }) => conta.linhas.some(([, v], i) => i > 0 && v < 0));
  const desconto = pior?.conta.linhas.slice(1).filter(([, v]) => v < 0).map(([texto]) => texto.toLowerCase()).join(', ');
  const carros = servicos.length === 1 ? 'Um carro devolvido' : `${servicos.length} carros devolvidos`;
  return {
    manchete: MANCHETE[estrelas],
    linhas: [
      `${carros} em ${Math.max(1, Math.round(tempo / 60))} minutos. Você lembra de todos. Eles não lembram do seu nome.`,
      ...(melhor && melhor.conta.valor > 0 ? [`${melhor.dono} deixou R$ ${melhor.conta.valor} ${um(CONTENTE, servicos.length + melhor.conta.valor)}`] : []),
      ...(pior && desconto ? [`${pior.dono} vai contar por aí: ${desconto}.`] : []),
      toques === 0 ? um(LIMPO, servicos.length) : toques === 1 ? 'Um raspão. "Já estava assim" colou uma vez.' : `${toques} raspões. "Já estava assim" não cola tantas vezes.`,
    ],
  };
}
