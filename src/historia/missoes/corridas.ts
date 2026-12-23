import type { Missao } from '../tipos';
import { corrida, julgarCorrida } from './moldes';

/** Aplicativo Chamarrão: cada passageiro é um jeito diferente de dirigir. */
export const CORRIDAS: readonly Missao[] = [
  corrida({
    id: 'primeira-corrida', nome: 'Atrasado desde terça', dificuldade: 2, tarifa: 14, pede: { feitas: ['ovos-na-sacola'] },
    convite: 'Bem-vindo ao Chamarrão! Sua primeira corrida: Gilmar, com pressa. O aplicativo não se responsabiliza pelo Gilmar.',
    passageiro: { nome: 'Gilmar', temperamento: 'apressado', humor: 0.82 }, origem: { marco: 'padaria' }, destino: { de: 'origem', metros: [450, 1200] },
    oi: 'Vai, vai! É entrevista de emprego. A vaga é de porteiro e eu tô atrasado pra abrir a porta.',
    viagem: [{ quando: { atrasou: 1.35 }, faz: [{ marca: 'tarde' }, { diz: 'passageiro', fala: 'Pronto, contrataram outro. O outro veio de bicicleta.' }, { humor: 'passageiro', soma: -0.35 }] }],
    chegada: [
      { quando: { e: [{ marca: 'desceu:passageiro' }, { nao: { marca: 'tarde' } }, { humor: 'passageiro', min: 0.5 }] }, faz: [{ diz: 'passageiro', fala: 'Três minutos de sobra! Vou usar pra pentear o cabelo.' }, { paga: 'corrida', de: 'passageiro' }, { fim: 'contratado' }] },
      { quando: { marca: 'desceu:passageiro' }, faz: julgarCorrida('passageiro') },
    ],
    finais: { contratado: { titulo: 'Contratado', texto: 'O Gilmar virou porteiro. Mandou uma foto da porta.', nota: 3, dinheiro: 5, lembra: 'gilmar-porteiro' } },
  }),
  corrida({
    id: 'dona-de-reza', nome: 'Vinte é um sonho', dificuldade: 2, tarifa: 13, pede: { feitas: ['primeira-corrida'] },
    convite: 'Nova corrida: Dona Lurdinha. Observação da passageira: "motorista calmo, carro calmo, rua calma".',
    passageiro: { nome: 'Dona Lurdinha', temperamento: 'medroso' }, origem: { marco: 'farmacia' }, destino: { de: 'origem', metros: [450, 1200] },
    viagem: [
      {
        quando: { passou: 12 },
        faz: [{
          pergunta: 'Você se importa se eu rezar em voz alta?', de: 'passageiro', prazo: 20, senao: 'silencio',
          opcoes: [
            { id: 'reza', texto: 'Reza por mim também', faz: [{ humor: 'passageiro', soma: 0.12 }, { diz: 'passageiro', fala: 'Já comecei por você. Achei mais urgente.' }] },
            { id: 'silencio', texto: 'Prefiro o rádio', faz: [{ humor: 'passageiro', soma: -0.06 }, { diz: 'passageiro', fala: 'Então vou rezar baixinho. E de olho aberto.' }] },
          ],
        }],
      },
    ],
  }),
  corrida({
    id: 'fofoca-no-caminho', nome: 'Desvio da fofoca', dificuldade: 2, tarifa: 16, pede: { feitas: ['primeira-corrida'] },
    convite: 'Nova corrida: Solange. Nota dos motoristas sobre ela: "leve água". Pra você, no caso.',
    passageiro: { nome: 'Solange', temperamento: 'falante' }, origem: { marco: 'salao' }, destino: { de: 'origem', metros: [500, 1300] },
    lugares: { fofoca: { de: 'origem', metros: [250, 900] } },
    viagem: [
      {
        quando: { e: [{ passou: 14 }, { nao: { marca: 'perguntou' } }] },
        faz: [
          { marca: 'perguntou' },
          {
            pergunta: 'Dá uma passadinha na {rua:fofoca}? É só pra ver se o carro do Aristides ainda tá na frente da casa da Jussara.', de: 'passageiro', prazo: 22, senao: 'reto',
            opcoes: [
              { id: 'fofoca', texto: 'Agora eu também quero saber', faz: [{ cena: 'fofoca' }] },
              { id: 'reto', texto: 'Só sigo o mapa, senhora', faz: [{ humor: 'passageiro', soma: -0.1 }, { diz: 'passageiro', fala: 'Que pena. Você tinha cara de quem gosta de cultura.' }] },
            ],
          },
        ],
      },
    ],
    cenas: {
      fofoca: {
        assunto: 'Passar devagar na {rua:fofoca}, sem dar na vista',
        entra: [{ destino: 'fofoca' }],
        acontece: [
          { quando: { e: [{ perto: 'fofoca', raio: 20 }, { nao: { correndo: 26 } }] }, faz: [{ marca: 'viu' }, { diz: 'passageiro', fala: 'TÁ LÁ! Com o farol ligado e tudo! Vai, vai, disfarça, vai!' }, { humor: 'passageiro', soma: 0.25 }, { dinheiro: 6, por: 'Desvio da fofoca' }, { cena: 'viagem' }] },
          { quando: { e: [{ perto: 'fofoca', raio: 14 }, { correndo: 40 }] }, faz: [{ diz: 'passageiro', fala: 'Devagar! Não deu pra ver nem a cor!' }], repete: 15 },
          { quando: { passou: 220 }, faz: [{ diz: 'passageiro', fala: 'Deixa. A Jussara deve ter visto a gente rodando.' }, { cena: 'viagem' }] },
        ],
      },
    },
    chegada: [
      { quando: { e: [{ marca: 'desceu:passageiro' }, { marca: 'viu' }, { humor: 'passageiro', min: 0.6 }] }, faz: [{ paga: 'corrida', de: 'passageiro' }, { diz: 'passageiro', fala: 'Cinco estrelas e você nunca me viu, tá?' }, { fim: 'cumplice' }] },
      { quando: { marca: 'desceu:passageiro' }, faz: julgarCorrida('passageiro') },
    ],
    finais: { cumplice: { titulo: 'Cúmplice', texto: 'Agora você sabe do Aristides. Não tem volta.', nota: 3, lembra: 'sabe-do-aristides' } },
  }),
  corrida({
    id: 'plantao-dobrado', nome: 'Plantão dobrado', dificuldade: 3, tarifa: 18, pede: { feitas: ['dona-de-reza'] },
    convite: 'Nova corrida: Edson, saindo do plantão. Não acordar. Sério, está em letra maiúscula: NÃO ACORDAR.',
    passageiro: { nome: 'Edson', temperamento: 'sonolento', humor: 0.85 }, origem: { marco: 'hospital' }, destino: { de: 'origem', metros: [500, 1300] },
    // quem dorme não desce sozinho: chegou, é com o motorista
    desceSozinho: false,
    viagem: [{ quando: { passou: 6 }, faz: [{ diz: 'passageiro', fala: 'Zzz...' }] }],
    chegada: [
      { quando: { e: [{ perto: 'destino', raio: 34 }, { parado: 0.7 }] }, faz: [{ cena: 'chegou' }] },
    ],
    cenas: {
      chegou: {
        assunto: 'Chegou. Ele continua dormindo',
        entra: [{
          pergunta: 'Zzz... mais cinco minutinhos, enfermeira...', de: 'passageiro',
          opcoes: [
            { id: 'espera', texto: 'Deixar dormir um pouco', faz: [{ marca: 'esperou' }] },
            { id: 'buzina', texto: 'Dar uma buzinada', faz: [{ marca: 'acordou' }, { humor: 'passageiro', soma: -0.3 }, { diz: 'passageiro', fala: 'CÓDIGO AZUL! Ah. É a minha casa.' }] },
            { id: 'cafe', texto: 'Falar "café" bem baixinho', faz: [{ marca: 'acordou' }, { humor: 'passageiro', soma: 0.1 }, { diz: 'passageiro', fala: 'Onde? Cadê? Forte ou fraco?' }] },
          ],
        }],
        acontece: [
          { quando: { e: [{ marca: 'esperou' }, { passou: 18 }] }, faz: [{ marca: 'acordou' }, { humor: 'passageiro', soma: 0.25 }, { diz: 'passageiro', fala: 'Você ficou me esperando acordar? Ninguém nunca fez isso. Nem no meu casamento.' }] },
          { quando: { marca: 'acordou' }, faz: [{ desce: 'passageiro', em: 'destino' }] },
          {
            quando: { marca: 'desceu:passageiro' },
            faz: [{ julga: [
              { quando: { e: [{ marca: 'esperou' }, { humor: 'passageiro', min: 0.76 }] }, faz: [{ paga: 'corrida', de: 'passageiro' }, { fim: 'anjo' }] },
              { faz: julgarCorrida('passageiro') },
            ] }],
          },
        ],
      },
    },
    finais: { anjo: { titulo: 'Anjo do volante', texto: 'Ele dormiu a corrida toda e mais um pouco. Você tem um amigo no pronto-socorro.', nota: 3, dinheiro: 8, lembra: 'amigo-no-plantao' } },
  }),
];
