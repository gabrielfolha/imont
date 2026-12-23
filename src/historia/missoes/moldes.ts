import type { Acontecimento, Cena, Condicao, Efeito, Final, Missao, RegraLugar, Temperamento } from '../tipos';

/** Peças que se repetem nas missões. As geradas usam as mesmas. */

/** Fim de viagem pela estrela: fala do passageiro e o final de cada nota. */
export const julgarCorrida = (quem: string): Efeito[] => [
  { paga: 'corrida', de: quem },
  {
    julga: [
      { quando: { marca: 'estrelas', min: 5 }, faz: [{ diz: quem, fala: '@corrida.fim.5' }, { fim: 'cinco' }] },
      { quando: { marca: 'estrelas', min: 4 }, faz: [{ diz: quem, fala: '@corrida.fim.4' }, { fim: 'quatro' }] },
      { quando: { marca: 'estrelas', min: 3 }, faz: [{ diz: quem, fala: '@corrida.fim.3' }, { fim: 'tres' }] },
      { quando: { marca: 'estrelas', min: 2 }, faz: [{ diz: quem, fala: '@corrida.fim.2' }, { fim: 'duas' }] },
      { faz: [{ diz: quem, fala: '@corrida.fim.1' }, { fim: 'uma' }] },
    ],
  },
];

export const FINAIS_CORRIDA: Readonly<Record<string, Final>> = {
  cinco: { titulo: 'Cinco estrelas', texto: 'Corrida redonda. O aplicativo mandou até figurinha.', nota: 3 },
  quatro: { titulo: 'Quatro estrelas', texto: 'Foi bem. A quinta estrela ficou numa esquina.', nota: 2 },
  tres: { titulo: 'Três estrelas', texto: 'Chegou. Ninguém vai escrever sobre isso.', nota: 1 },
  duas: { titulo: 'Duas estrelas', texto: 'O passageiro desceu e abraçou um poste.', nota: 1 },
  uma: { titulo: 'Uma estrela', texto: 'O aplicativo perguntou se está tudo bem com você.', nota: 0 },
  desistiu: { titulo: 'Desceu no caminho', texto: 'Preferiu ir a pé. Com frio e tudo.', nota: 0 },
  demorou: { titulo: 'Corrida perdida', texto: 'Cansou de esperar e foi com outro.', nota: 0 },
};

/** Ninguém aguenta tudo: com o humor no chão o passageiro desce assim que o carro para. */
export const desisteDaCorrida = (quem: string): Acontecimento[] => [
  { quando: { e: [{ abordo: quem }, { humor: quem, max: 0.04 }, { nao: { marca: 'basta' } }] }, faz: [{ marca: 'basta' }, { diz: quem, fala: 'Chega. Para onde der, que eu desço.' }] },
  { quando: { e: [{ marca: 'basta' }, { abordo: quem }, { parado: 1.2 }] }, faz: [{ fim: 'desistiu' }] },
];

/** Esperar na calçada: primeiro reclama, depois vai embora. Quem mora longe tem o tempo da viagem, com folga. */
export const cansaDeEsperar = (quem: string, reclama: number, embora: number, fim: Efeito): Acontecimento[] => [
  { quando: { e: [{ passou: reclama }, { atrasou: 1.3 }] }, faz: [{ de: quem, recado: '@espera.longa' }] },
  { quando: { e: [{ passou: embora }, { atrasou: 2.2 }] }, faz: [{ de: quem, recado: '@demora.fim' }, fim] },
];

export interface PedidoCorrida {
  id: string;
  nome: string;
  convite: string;
  dificuldade: Missao['dificuldade'];
  passageiro: { nome: string; temperamento: Temperamento; humor?: number };
  origem: RegraLugar;
  destino: RegraLugar;
  tarifa: number;
  pede?: Missao['pede'];
  /** Outros lugares, cenas e acontecimentos da viagem. */
  lugares?: Missao['lugares'];
  viagem?: readonly Acontecimento[];
  cenas?: Missao['cenas'];
  finais?: Missao['finais'];
  sempre?: readonly Acontecimento[];
  /** Fala ao entrar; sem isto, a do temperamento. */
  oi?: string;
  /** Troca o desfecho comum (pela estrela). */
  chegada?: readonly Acontecimento[];
  coisas?: Missao['coisas'];
  com?: readonly string[];
  /** Falso: ao chegar, quem faz descer é a missão. */
  desceSozinho?: false;
}

/** Corrida de aplicativo: buscar alguém e levar. O temperamento é quem manda na viagem. */
export function corrida(p: PedidoCorrida): Missao {
  const quem = 'passageiro';
  const chegada: readonly Acontecimento[] = p.chegada ?? [{ quando: { marca: `desceu:${quem}` }, faz: julgarCorrida(quem) }];
  const viagem: Cena = {
    assunto: 'Levar {nome:passageiro} até {lugar:destino}',
    entra: [{ destino: 'destino' }, ...(p.desceSozinho === false ? [] : [{ desce: quem, em: 'destino' }])],
    acontece: [...chegada, ...(p.viagem ?? [])],
  };
  return {
    id: p.id, nome: p.nome, de: 'chamarrao', convite: p.convite, dificuldade: p.dificuldade, tarifa: p.tarifa, ...(p.pede && { pede: p.pede }), ...(p.coisas && { coisas: p.coisas }),
    lugares: { origem: p.origem, destino: p.destino, ...p.lugares },
    pessoas: { [quem]: p.passageiro },
    comeca: 'buscar',
    cenas: {
      buscar: {
        assunto: 'Buscar {nome:passageiro} em {lugar:origem}',
        entra: [{ destino: 'origem' }, { espera: quem, em: 'origem', ...(p.com && { com: p.com }) }, { de: quem, recado: '@espera.oi' }],
        acontece: [
          { quando: { marca: `entrou:${quem}` }, faz: [{ diz: quem, fala: p.oi ?? `@corrida.${p.passageiro.temperamento}.oi` }, { cena: 'viagem' }] },
          ...cansaDeEsperar(quem, 170, 330, { fim: 'demorou' }),
        ],
      },
      viagem,
      ...p.cenas,
    },
    sempre: [...(p.sempre ?? []), ...desisteDaCorrida(quem)],
    finais: { ...FINAIS_CORRIDA, ...p.finais },
  };
}

/** Faixas de "quanto sobrou", da melhor para a pior, para julgar uma entrega. */
export const porEstado = (coisa: string, faixas: readonly (readonly [min: number, faz: readonly Efeito[]])[]): Efeito => ({ julga: faixas.map(([min, faz]) => ({ quando: { coisa, min } as Condicao, faz })) });
