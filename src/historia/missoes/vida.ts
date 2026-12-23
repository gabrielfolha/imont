import type { Acontecimento, Missao, Parada, RegraLugar } from '../tipos';

/** O que vale em qualquer missão e também sem nenhuma: a cidade atende e a vizinhança comenta. */

const reclama = (parou: Parada, fala: string, depois: number): Acontecimento => ({ quando: { e: [{ parou }, { parado: depois }] }, faz: [{ diz: 'vizinho', fala }], repete: 25 });

export const COMUM: { lugares: Readonly<Record<string, RegraLugar>>; sempre: readonly Acontecimento[] } = {
  lugares: { _posto: { marco: 'posto' }, _borracharia: { marco: 'borracharia' } },
  sempre: [
    {
      quando: { e: [{ tanque: { max: 0 } }, { nao: { marca: 'semgota' } }] },
      faz: [{ marca: 'semgota' }, { marca: 'secou' }, { de: 'bira', recado: '@bira.seco' }],
      repete: 5,
    },
    {
      quando: { e: [{ marca: 'semgota' }, { parado: 12 }] },
      faz: [{ marca: 'semgota', soma: -1 }, { tanque: 10 }, { dinheiro: -40, por: 'Socorro do Bira' }, { diz: 'bira', fala: '@bira.chegou' }],
      repete: 5,
    },
    {
      quando: { e: [{ perto: '_posto', raio: 16 }, { parado: 1.5 }, { volante: 'meu' }, { tanque: { max: 38 } }, { nao: { marca: 'semgota' } }] },
      faz: [
        { julga: [{ quando: { tanque: { max: 5 } }, faz: [{ diz: 'frentista', fala: '@posto.seco' }] }] },
        {
          pergunta: '@posto.oi', de: 'frentista', prazo: 25, senao: 'nada',
          opcoes: [
            { id: 'cheio', texto: 'Completa', faz: [{ abastece: 'cheio' }, { marca: 'abasteceu' }, { diz: 'frentista', fala: '@posto.cheio' }] },
            { id: 'vinte', texto: 'Põe vinte reais', faz: [{ abastece: 20 }, { marca: 'abasteceu' }, { diz: 'frentista', fala: '@posto.pouco' }] },
            { id: 'nada', texto: 'Só parei para olhar' },
          ],
        },
      ],
      repete: 60,
    },
    {
      quando: { e: [{ perto: '_borracharia', raio: 16 }, { parado: 1.5 }, { volante: 'meu' }, { nao: { pneu: 'certo' } }] },
      faz: [
        {
          pergunta: '@pneu.oi', de: 'borracheiro', prazo: 25, senao: 'deixa',
          opcoes: [
            { id: 'certo', texto: 'Na medida do manual', faz: [{ pneu: 'todos', em: 1 }, { marca: 'calibrou' }, { dinheiro: -5, por: 'Calibragem' }, { diz: 'borracheiro', fala: '@pneu.certo' }] },
            { id: 'duro', texto: 'Enche bem, que dura mais', faz: [{ pneu: 'todos', em: 1.42 }, { marca: 'calibrou' }, { dinheiro: -5, por: 'Calibragem' }, { diz: 'borracheiro', fala: '@pneu.cheio' }] },
            { id: 'mole', texto: 'Mais mole, que é macio', faz: [{ pneu: 'todos', em: 0.62 }, { marca: 'calibrou' }, { dinheiro: -5, por: 'Calibragem' }, { diz: 'borracheiro', fala: '@pneu.murcho' }] },
            { id: 'deixa', texto: 'Deixa como está' },
          ],
        },
      ],
      repete: 60,
    },
    // a notícia corre: o mecânico fica sabendo antes de você descer
    { quando: { e: [{ bateu: 1 }, { parado: 2 }] }, faz: [{ de: 'bira', recado: '@bira.batida' }] },
    reclama('garagem', '@vizinho.garagem', 14),
    reclama('calcada', '@vizinho.calcada', 18),
    reclama('faixa', '@vizinho.faixa', 10),
    reclama('meio', '@vizinho.meio', 16),
    reclama('contramao', '@vizinho.contramao', 20),
  ],
};

/** A cidade sem missão: nada para fazer, tudo funcionando. */
export const VIDA: Missao = {
  id: 'vida', nome: 'Pela cidade', de: 'nanda', convite: '', dificuldade: 1, lugares: {}, comeca: 'solta',
  cenas: { solta: { assunto: 'Nada marcado', acontece: [] } },
  finais: {},
};
