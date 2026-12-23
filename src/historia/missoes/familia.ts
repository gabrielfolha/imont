import type { Missao } from '../tipos';
import { cansaDeEsperar, porEstado } from './moldes';

/** A família: ovos, feijão e a paz entre duas senhoras. */
export const FAMILIA: readonly Missao[] = [
  {
    id: 'ovos-na-sacola', nome: 'Ovos na sacola', de: 'nanda', dificuldade: 1,
    convite: 'Mano, terminei o mercado e tô com trinta ovos na mão. TRINTA. Vem me buscar e dirige que nem gente.',
    lugares: { mercado: { marco: 'mercado' }, casa: { casa: true }, padaria: { marco: 'padaria' } },
    coisas: { ovos: 'ovos' },
    pessoas: { nanda: { puxaAssunto: false } },
    comeca: 'buscar',
    cenas: {
      buscar: {
        assunto: 'A Nanda está no {lugar:mercado}, com trinta ovos',
        entra: [{ destino: 'mercado' }, { espera: 'nanda', em: 'mercado', com: ['ovos'] }],
        acontece: [
          { quando: { marca: 'entrou:nanda' }, faz: [{ diz: 'nanda', fala: 'Oi. Os ovos vão no meu colo. Se quebrar, vai no teu.' }, { cena: 'levar' }] },
          ...cansaDeEsperar('nanda', 150, 330, { fim: 'a-pe' }),
        ],
      },
      levar: {
        assunto: 'Nanda e os ovos para casa',
        entra: [{ destino: 'casa' }, { desce: 'nanda', em: 'casa' }],
        acontece: [
          {
            quando: { marca: 'desceu:nanda' },
            faz: [
              porEstado('ovos', [
                [1, [{ diz: 'nanda', fala: 'Trinta. Contei duas vezes. Quem é você e o que fez com meu irmão?' }, { fim: 'inteiros' }]],
                [0.8, [{ diz: 'nanda', fala: 'Sobraram {conta:ovos}. Dá uma omelete de desculpas.' }, { fim: 'quase' }]],
                [0.35, [{ diz: 'nanda', fala: '{conta:ovos} ovos e uma sacola que eu não vou abrir.' }, { fim: 'omelete' }]],
                [0, [{ diz: 'nanda', fala: 'Isso não é mais bandeja. É sopa.' }, { fim: 'gemada' }]],
              ]),
            ],
          },
          {
            quando: { e: [{ passou: 9 }, { nao: { marca: 'perguntou' } }] },
            faz: [
              { marca: 'perguntou' },
              {
                pergunta: 'Já que a gente tá na rua: passa na {lugar:padaria}? Tem pão saindo agora. O cheiro me chamou pelo nome.', de: 'nanda', prazo: 22, senao: 'direto',
                opcoes: [{ id: 'pao', texto: 'Bora pegar pão', faz: [{ cena: 'padaria' }] }, { id: 'direto', texto: 'Direto pra casa', faz: [{ diz: 'nanda', fala: 'Tá bom, general.' }] }],
              },
            ],
          },
        ],
      },
      padaria: {
        assunto: 'Pão quente na {lugar:padaria}',
        entra: [{ destino: 'padaria' }],
        acontece: [
          { quando: { e: [{ perto: 'padaria', raio: 32 }, { parado: 5 }] }, faz: [{ diz: 'nanda', fala: 'Pronto! Peguei seis. Agora são cinco, eu tava com fome.' }, { marca: 'pao' }, { relacao: 'nanda', soma: 4 }, { dinheiro: -9, por: 'Pão quente' }, { cena: 'levar' }] },
          { quando: { passou: 260 }, faz: [{ diz: 'nanda', fala: 'Deixa o pão. Já esfriou, e eu também.' }, { cena: 'levar' }] },
        ],
      },
    },
    sempre: [
      { quando: { coisa: 'ovos', max: 0.97 }, faz: [{ diz: 'nanda', fala: 'Ouvi um croc.' }] },
      { quando: { coisa: 'ovos', max: 0.72 }, faz: [{ diz: 'nanda', fala: 'Outro croc. Outro. Isso é uma escola de samba.' }] },
      { quando: { coisa: 'ovos', max: 0.4 }, faz: [{ diz: 'nanda', fala: 'Tá pingando no meu tênis, mano.' }] },
      { quando: { e: [{ abordo: 'nanda' }, { correndo: 62 }] }, faz: [{ diz: 'nanda', fala: 'O ovo não tem cinto de segurança!' }], repete: 20 },
    ],
    finais: {
      inteiros: { titulo: 'Nenhum croc', texto: 'Trinta ovos, trinta sobreviventes. A Nanda contou para a rua toda.', nota: 3, dinheiro: 20, relacao: { nanda: 12 }, lembra: 'ovos-inteiros' },
      quase: { titulo: 'Baixas aceitáveis', texto: 'Chegaram {conta:ovos} de {total:ovos}. O resto virou história.', nota: 2, dinheiro: 10, relacao: { nanda: 5 } },
      omelete: { titulo: 'Omelete no banco', texto: 'Foram {perdeu:ovos} ovos no caminho. O estofado agora tem proteína.', nota: 1, relacao: { nanda: -4 } },
      gemada: { titulo: 'Gemada', texto: 'A sacola chegou. O conteúdo é assunto delicado.', nota: 0, relacao: { nanda: -10 }, lembra: 'banco-de-ovo' },
      'a-pe': { titulo: 'Foi a pé', texto: 'A Nanda voltou andando, com trinta ovos e nenhuma pressa de te perdoar.', nota: 0, relacao: { nanda: -12 } },
    },
  },
  {
    id: 'feijao-da-vo', nome: 'Feijão da vó', de: 'vo', dificuldade: 3, pede: { feitas: ['ovos-na-sacola'] },
    convite: 'Meu filho, fiz feijão pra Neide, que tá gripada. A panela tá cheia até a boca. Leva pra mim? Quente, viu.',
    lugares: { vo: { de: 'casa', metros: [200, 700] }, neide: { de: 'vo', metros: [350, 1100] }, bira: { marco: 'borracharia' } },
    coisas: { feijao: 'panela' },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: 'A panela está com a vó, na {rua:vo}',
        entra: [{ destino: 'vo' }, { espera: 'vo', em: 'vo' }],
        acontece: [
          { quando: { e: [{ perto: 'vo', raio: 32 }, { parado: 2.5 }] }, faz: [{ diz: 'vo', fala: 'Põe no chão do carro e não corre. Feijão é que nem gente velha: balançou, derrama.' }, { some: 'vo' }, { poe: 'feijao' }, { cena: 'levar' }] },
          ...cansaDeEsperar('vo', 200, 480, { fim: 'esfriou' }),
        ],
      },
      levar: {
        assunto: 'Feijão quente para a Dona Neide, na {rua:neide}',
        entra: [{ destino: 'neide' }],
        acontece: [
          {
            quando: { passou: 14 },
            faz: [{
              pergunta: 'Senti o cheiro daqui. É o feijão da tua vó? Te dou vinte pilas por um prato.', de: 'bira', prazo: 25, senao: 'fiel',
              opcoes: [
                { id: 'prato', texto: 'Um prato só', faz: [{ gasta: 'feijao', quanto: 0.15 }, { dinheiro: 20, por: 'Prato de feijão' }, { relacao: 'bira', soma: 4 }, { diz: 'bira', fala: 'Chorei. Escreve aí que eu chorei.' }] },
                { id: 'fiel', texto: 'É da Neide, Bira', faz: [{ de: 'bira', recado: 'Respeito. Com fome, mas respeito.' }] },
              ],
            }],
          },
          { quando: { atrasou: 1.7 }, faz: [{ marca: 'morno' }, { de: 'neide', recado: 'A Zefa disse que o feijão saiu faz tempo. Ele parou pra tirar foto?' }] },
          {
            quando: { ou: [{ aPePerto: 'neide', raio: 9 }, { e: [{ perto: 'neide', raio: 30 }, { parado: 4 }] }] },
            faz: [{ julga: [
              { quando: { coisa: 'feijao', max: 0.3 }, faz: [{ diz: 'neide', fala: 'Uma panela suja. Que gentileza.' }, { fim: 'seco' }] },
              { quando: { marca: 'escolheu:prato' }, faz: [{ diz: 'neide', fala: 'Tá faltando. Eu conheço a Zefa, ela enche até a boca.' }, { fim: 'provado' }] },
              { quando: { coisa: 'feijao', max: 0.79 }, faz: [{ diz: 'neide', fala: 'Veio mais caldo no tapete do que na panela, né?' }, { fim: 'caldo' }] },
              { quando: { marca: 'morno' }, faz: [{ diz: 'neide', fala: 'Morno. Mas é da Zefa, então perdoo.' }, { fim: 'morno' }] },
              { faz: [{ diz: 'neide', fala: 'Tá até fumegando! Entra, toma um chimarrão.' }, { fim: 'quentinho' }] },
            ] }],
          },
        ],
      },
    },
    sempre: [
      { quando: { coisa: 'feijao', max: 0.94 }, faz: [{ de: 'vo', recado: 'Tive um pressentimento. A tampa tá bem posta?' }] },
      { quando: { coisa: 'feijao', max: 0.6 }, faz: [{ de: 'nanda', recado: 'Por que o teu carro tá cheirando a almoço lá da esquina?' }] },
    ],
    finais: {
      quentinho: { titulo: 'Fumegando', texto: 'A Neide sarou só com o cheiro. A vó já marcou a próxima entrega.', nota: 3, dinheiro: 15, relacao: { vo: 12, neide: 8 } },
      morno: { titulo: 'Morno', texto: 'Chegou inteiro e sem pressa. O feijão não reclamou.', nota: 2, dinheiro: 8, relacao: { vo: 5, neide: 2 } },
      provado: { titulo: 'Alguém provou', texto: 'Faltou um prato, sobrou desconfiança. A Neide já ligou para a vó.', nota: 1, relacao: { vo: -4, neide: -3 } },
      caldo: { titulo: 'Tapete temperado', texto: 'Chegaram {conta:feijao} conchas de {total:feijao}. O carro vai cheirar a domingo até março.', nota: 1, relacao: { vo: -3 }, lembra: 'carro-de-feijao' },
      seco: { titulo: 'Só a panela', texto: 'A Dona Neide ganhou uma panela para lavar.', nota: 0, relacao: { vo: -10, neide: -6 }, lembra: 'carro-de-feijao' },
      esfriou: { titulo: 'Esfriou', texto: 'A vó desistiu e almoçou o feijão. Sozinha. Olhando a janela.', nota: 0, relacao: { vo: -8 } },
    },
  },
  {
    id: 'duas-do-bingo', nome: 'Duas do bingo', de: 'vo', dificuldade: 3, pede: { feitas: ['feijao-da-vo'] },
    convite: 'Acabou o bingo. Eu e a Neide queremos carona. Eu não falo com ela desde a cartela sete. Ela sabe por quê.',
    lugares: { bingo: { marco: 'salao' }, casavo: { de: 'bingo', metros: [350, 1000] }, casaneide: { de: 'bingo', metros: [350, 1000] } },
    pessoas: { vo: { temperamento: 'medroso', humor: 0.7, puxaAssunto: false }, neide: { temperamento: 'desconfiado', humor: 0.7, puxaAssunto: false } },
    comeca: 'buscar',
    cenas: {
      buscar: {
        assunto: 'A vó e a Dona Neide saindo do bingo',
        entra: [{ destino: 'bingo' }, { espera: 'vo', em: 'bingo' }, { espera: 'neide', em: 'bingo' }],
        acontece: [
          {
            quando: { e: [{ marca: 'entrou:vo' }, { marca: 'entrou:neide' }] },
            faz: [{ diz: 'vo', fala: 'Diz pra essa senhora que a minha rua é a {rua:casavo}.' }, { diz: 'neide', fala: 'Diz pra essa outra que a minha é a {rua:casaneide}. E que eu tenho pressa.' }, { cena: 'levar' }],
          },
          ...cansaDeEsperar('vo', 200, 420, { fim: 'taxi' }),
        ],
      },
      levar: {
        assunto: 'Vó na {rua:casavo}, Neide na {rua:casaneide}. Quem primeiro?',
        entra: [{ destino: ['casavo', 'casaneide'] }, { desce: 'vo', em: 'casavo' }, { desce: 'neide', em: 'casaneide' }],
        acontece: [
          { quando: { passou: 10 }, faz: [{ diz: 'vo', fala: 'Tem gente que marca o número antes de cantar.' }] },
          { quando: { passou: 18 }, faz: [{ diz: 'neide', fala: 'Tem gente que não enxerga nem com lupa.' }] },
          { quando: { e: [{ passou: 30 }, { humor: 'vo', min: 0.6 }, { humor: 'neide', min: 0.6 }] }, faz: [{ marca: 'paz' }, { diz: 'vo', fala: 'Ele dirige bem, né?' }, { diz: 'neide', fala: 'Dirige. Puxou a senhora.' }, { diz: 'vo', fala: 'Neide... quer levar um pedaço de cuca?' }] },
          { quando: { e: [{ marca: 'desceu:neide' }, { nao: { marca: 'desceu:vo' } }] }, faz: [{ diz: 'vo', fala: 'Deixou ela primeiro. Anotei.' }, { marca: 'neide-antes' }, { destino: 'casavo' }, { humor: 'vo', soma: -0.08 }] },
          { quando: { e: [{ marca: 'desceu:vo' }, { nao: { marca: 'desceu:neide' } }] }, faz: [{ diz: 'neide', fala: 'A vó primeiro, claro. Eu sou só a visita.' }, { marca: 'vo-antes' }, { destino: 'casaneide' }, { humor: 'neide', soma: -0.08 }] },
          {
            quando: { e: [{ marca: 'desceu:vo' }, { marca: 'desceu:neide' }] },
            faz: [{ julga: [
              { quando: { ou: [{ humor: 'vo', max: 0.25 }, { humor: 'neide', max: 0.25 }] }, faz: [{ fim: 'susto' }] },
              { quando: { marca: 'paz' }, faz: [{ fim: 'pazes' }] },
              { quando: { marca: 'vo-antes' }, faz: [{ fim: 'vo-primeiro' }] },
              { faz: [{ fim: 'neide-primeiro' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      pazes: { titulo: 'Paz no banco de trás', texto: 'Três anos de briga acabaram numa viagem sem tranco. A cuca foi dividida.', nota: 3, dinheiro: 25, relacao: { vo: 15, neide: 15 }, lembra: 'paz-no-bingo' },
      'vo-primeiro': { titulo: 'Família em primeiro', texto: 'A vó adorou. A Neide já contou para a rua inteira.', nota: 2, dinheiro: 15, relacao: { vo: 8, neide: -5 } },
      'neide-primeiro': { titulo: 'Visita em primeiro', texto: 'A Neide te chamou de cavalheiro. A vó te chamou pelo nome completo.', nota: 2, dinheiro: 15, relacao: { vo: -5, neide: 8 } },
      susto: { titulo: 'Unidas pelo susto', texto: 'Concordaram numa coisa, enfim: nunca mais entrar neste carro.', nota: 0, relacao: { vo: -8, neide: -8 } },
      taxi: { titulo: 'Foram a pé', texto: 'Uma em cada calçada, no mesmo passo.', nota: 0, relacao: { vo: -6, neide: -4 } },
    },
  },
  {
    id: 'domingo-de-maionese', nome: 'Domingo de maionese', de: 'vo', dificuldade: 2, pede: { feitas: ['ovos-na-sacola'], dias: [6] },
    convite: 'Domingo, meu filho! Tem churrasco na Neide e eu fiz a maionese. Me busca? Ela não pode pegar sol. A maionese. Eu já peguei.',
    lugares: { vo: { de: 'casa', metros: [200, 700] }, neide: { de: 'vo', metros: [350, 1100] } },
    coisas: { maionese: 'maionese' },
    pessoas: { vo: { temperamento: 'medroso', humor: 0.85, puxaAssunto: false } },
    comeca: 'buscar',
    cenas: {
      buscar: {
        assunto: 'A vó e a maionese, na {rua:vo}',
        entra: [{ destino: 'vo' }, { espera: 'vo', em: 'vo', com: ['maionese'] }],
        acontece: [
          { quando: { marca: 'entrou:vo' }, faz: [{ diz: 'vo', fala: 'Vai no meu colo. Se virar, eu viro junto.' }, { cena: 'levar' }] },
          ...cansaDeEsperar('vo', 200, 420, { fim: 'carona' }),
        ],
      },
      levar: {
        assunto: 'Churrasco da Dona Neide, na {rua:neide}',
        entra: [{ destino: 'neide' }, { desce: 'vo', em: 'neide' }],
        acontece: [
          {
            quando: { marca: 'desceu:vo' },
            faz: [{ julga: [
              { quando: { coisa: 'maionese', max: 0.5 }, faz: [{ diz: 'neide', fala: 'Trouxe a travessa. E a maionese, vem depois?' }, { fim: 'estofado' }] },
              { quando: { marca: 'sol' }, faz: [{ diz: 'neide', fala: 'Tá morna. Ninguém come. Dá pro Bira.' }, { fim: 'morna' }] },
              { quando: { marca: 'escolheu:verdade' }, faz: [{ diz: 'neide', fala: 'Já avisei todo mundo das passas. Vieram de pinça.' }, { fim: 'passas' }] },
              { quando: { coisa: 'maionese', min: 0.85 }, faz: [{ diz: 'neide', fala: 'Que beleza! Tem... passas. Zefa, a gente conversou.' }, { fim: 'repetiram' }] },
              { faz: [{ diz: 'neide', fala: 'Faltou um canto. Foi o motorista ou foi a curva?' }, { fim: 'beirada' }] },
            ] }],
          },
          {
            quando: { passou: 11 },
            faz: [{
              pergunta: 'Fala baixo, que ela tá do teu lado: a maionese deste ano tem passas?', de: 'neide', prazo: 24, senao: 'segredo',
              opcoes: [
                { id: 'verdade', texto: 'Tem. Muitas', faz: [{ relacao: 'neide', soma: 4 }, { humor: 'vo', soma: -0.15 }, { diz: 'vo', fala: 'Com quem você tá falando de passas? Dedo-duro.' }] },
                { id: 'segredo', texto: 'Que passas?', faz: [{ relacao: 'vo', soma: 4 }, { diz: 'vo', fala: 'Isso. Elas vão descobrir na boca, que nem todo ano.' }] },
              ],
            }],
          },
          { quando: { atrasou: 1.7 }, faz: [{ marca: 'sol' }, { diz: 'vo', fala: 'A maionese tá suando. Quando ela sua, já era.' }] },
        ],
      },
    },
    sempre: [
      { quando: { coisa: 'maionese', max: 0.93 }, faz: [{ diz: 'vo', fala: 'Escorregou uma batata. Eu comi. Segue.' }] },
      { quando: { coisa: 'maionese', max: 0.6 }, faz: [{ diz: 'vo', fala: 'Tem maionese no meu brinco, meu filho.' }] },
      { quando: { e: [{ abordo: 'vo' }, { correndo: 60 }] }, faz: [{ diz: 'vo', fala: 'O churrasco é de tarde! De TARDE!' }], repete: 20 },
    ],
    finais: {
      repetiram: { titulo: 'Repetiram', texto: 'Acabou antes da carne. As passas ficaram na beira de cada prato, em fila.', nota: 3, dinheiro: 15, relacao: { vo: 12, neide: 4 }, lembra: 'maionese-de-domingo' },
      passas: { titulo: 'Vieram de pinça', texto: 'Todo mundo sabia das passas. A vó desconfia de alguém. Alguém dirigia.', nota: 2, dinheiro: 5, relacao: { vo: -4, neide: 6 } },
      beirada: { titulo: 'Faltou um canto', texto: 'Chegaram {conta:maionese} porções de {total:maionese}. O tapete almoçou primeiro.', nota: 2, dinheiro: 5, relacao: { vo: 4 } },
      morna: { titulo: 'Pegou sol', texto: 'Ninguém arriscou, só o Bira. O Bira faltou na segunda.', nota: 1, relacao: { vo: -4, bira: -2 } },
      estofado: { titulo: 'Maionese de estofado', texto: 'A travessa chegou limpa. O banco, nem tanto.', nota: 0, relacao: { vo: -10, neide: -3 }, lembra: 'carro-de-maionese' },
      carona: { titulo: 'Foi de carona', texto: 'O Bira buscou a vó. Comeu metade no caminho e levou a fama.', nota: 0, relacao: { vo: -8, bira: 3 } },
    },
  },
];
