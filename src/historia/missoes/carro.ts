import type { Missao } from '../tipos';

/** O carro dele: tanque, pneu e a farinha no morro. */
export const CARRO: readonly Missao[] = [
  {
    id: 'no-cheiro', nome: 'No cheiro', de: 'bira', dificuldade: 1,
    convite: 'Vi teu carro passando com o ponteiro da gasolina deitado. Aposto dez pilas que você não chega no posto.',
    lugares: { posto: { marco: 'posto' } },
    comeca: 'procurar',
    cenas: {
      procurar: {
        assunto: 'O tanque está no cheiro. O posto mais perto é o {lugar:posto}',
        entra: [
          { destino: 'posto' }, { tanquePara: 'posto', folga: 1.4 },
          {
            pergunta: 'Dez pilas. Fechado?', de: 'bira', prazo: 30, senao: 'covarde',
            opcoes: [{ id: 'aposta', texto: 'Fechado. Separa a nota', faz: [{ de: 'bira', recado: 'Já separei. Tô até me despedindo dela.' }] }, { id: 'covarde', texto: 'Não aposto com amigo', faz: [{ de: 'bira', recado: 'Medo. Entendi.' }] }],
          },
        ],
        acontece: [
          { quando: { marca: 'secou' }, faz: [{ cena: 'empurrar' }] },
          {
            quando: { marca: 'abasteceu' },
            faz: [
              { julga: [{ quando: { marca: 'escolheu:aposta' }, faz: [{ dinheiro: 10, por: 'Aposta com o Bira' }, { de: 'bira', recado: 'Não acredito. Foi descida até aí, né? Toma tuas dez.' }] }] },
              { julga: [{ quando: { marca: 'posto:cheio' }, faz: [{ fim: 'cheio' }] }, { faz: [{ fim: 'vinte' }] }] },
            ],
          },
          { quando: { rodou: 260 }, faz: [{ de: 'bira', recado: 'Dica de graça: pé leve. Cada arrancada é um gole.' }] },
        ],
      },
      empurrar: {
        assunto: 'Acabou no meio do caminho. O Bira diz que está vindo',
        entra: [{ julga: [{ quando: { marca: 'escolheu:aposta' }, faz: [{ dinheiro: -10, por: 'Aposta com o Bira' }] }] }],
        acontece: [
          { quando: { marca: 'abasteceu' }, faz: [{ fim: 'empurrou' }] },
          { quando: { tanque: { min: 0.1 } }, faz: [{ fim: 'galao' }] },
        ],
      },
    },
    finais: {
      cheio: { titulo: 'Tanque cheio, bolso vazio', texto: 'Chegou no posto rezando e saiu devendo. Mas saiu rodando.', nota: 3, relacao: { bira: 4 } },
      vinte: { titulo: 'Vinte de cada vez', texto: 'O frentista contou as gotas em voz alta.', nota: 2, relacao: { bira: 2 } },
      empurrou: { titulo: 'No muque', texto: 'Chegou na bomba empurrando. O frentista bateu palma e cobrou igual.', nota: 2, relacao: { bira: 5 } },
      galao: { titulo: 'O galão da vergonha', texto: 'O galão chegou, e o Bira apareceu só para a foto. A foto já é figurinha.', nota: 0, relacao: { bira: 3 }, lembra: 'figurinha-do-galao' },
    },
  },
  {
    id: 'puxando-pra-direita', nome: 'Puxando pra direita', de: 'nanda', dificuldade: 2, pede: { feitas: ['no-cheiro'] },
    convite: 'Mano, passei do lado do teu carro e tem um pneu com cara de sono. O da frente. Vai ver isso antes que ele deite.',
    lugares: { borracharia: { marco: 'borracharia' } },
    comeca: 'murcho',
    cenas: {
      murcho: {
        assunto: 'Um pneu murcho e a {lugar:borracharia} do outro lado',
        entra: [{ destino: 'borracharia' }, { pneu: 'dd', em: 0.42 }],
        acontece: [
          { quando: { passou: 18 }, faz: [{ de: 'nanda', recado: 'Ele tá puxando pro lado da calçada, né? É o pneu te pedindo pra parar.' }] },
          { quando: { correndo: 58 }, faz: [{ marca: 'aro' }, { de: 'borracheiro', recado: 'Ouvi um pneu gritando lá do centro. É o teu? Vem devagar, que aro custa caro.' }] },
          { quando: { e: [{ rodou: 2600 }, { atrasou: 1.5 }] }, faz: [{ marca: 'aro' }, { de: 'borracheiro', recado: 'Já rodou bastante murcho, hein. O pneu tá virando chiclete.' }] },
          { quando: { marca: 'aro', min: 2 }, faz: [{ de: 'borracheiro', recado: 'Escutei o estalo daqui. Fica aí que eu vou com o estepe e com a conta.' }, { pneu: 'todos', em: 1 }, { dinheiro: -45, por: 'Estepe do Tio Remendo' }, { fim: 'deitou' }] },
          {
            quando: { marca: 'calibrou' },
            faz: [{ julga: [
              { quando: { ou: [{ marca: 'escolheu:duro' }, { marca: 'posto:duro' }] }, faz: [{ fim: 'pipoca' }] },
              { quando: { marca: 'aro' }, faz: [{ dinheiro: -30, por: 'Desentortar o aro' }, { fim: 'aro' }] },
              { faz: [{ fim: 'certo' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      certo: { titulo: 'Na medida', texto: 'O carro anda reto de novo. Quem puxa para o lado agora é só o motorista.', nota: 3, relacao: { nanda: 4, borracheiro: 6 } },
      aro: { titulo: 'O aro sofreu', texto: 'Calibrou, mas o aro veio oval. O Tio Remendo martelou com pena.', nota: 1, relacao: { borracheiro: 2 } },
      deitou: { titulo: 'O pneu deitou', texto: 'Dormiu de vez, no meio da rua. O Tio Remendo veio de moto, com o estepe no ombro.', nota: 0, relacao: { borracheiro: -3, nanda: -3 } },
      pipoca: { titulo: 'Pipoca', texto: 'Pneu duro que nem pedra: cada buraco agora é uma notícia.', nota: 1, relacao: { borracheiro: 1 }, lembra: 'pneu-pipoca' },
    },
  },
  {
    id: 'farinha-no-morro', nome: 'Farinha no morro', de: 'padeiro', dificuldade: 4, pede: { feitas: ['puxando-pra-direita', 'primeira-corrida'] },
    convite: 'O caminhão da farinha não subiu a ladeira. Teu carro sobe? São dez sacos. Tem pão de graça no fim e emoção no meio.',
    lugares: { pe: { ladeira: 'pe' }, alto: { ladeira: 'alto' } },
    coisas: { farinha: 'farinha' },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: 'Dez sacos de farinha no pé da {rua:pe}',
        entra: [{ destino: 'pe' }],
        acontece: [
          {
            quando: { e: [{ perto: 'pe', raio: 26 }, { parado: 1.5 }] },
            faz: [{
              pergunta: 'Encostou bem. Ponho os dez sacos ou só cinco? Com dez ele senta atrás e fica olhando pro céu.', de: 'padeiro',
              opcoes: [
                { id: 'dez', texto: 'Põe os dez', faz: [{ poe: 'farinha' }, { diz: 'padeiro', fala: 'Trezentos e oitenta quilos. Se ele descer de costas, eu não tava aqui.' }, { cena: 'subir' }] },
                { id: 'cinco', texto: 'Cinco, que eu tenho amor ao carro', faz: [{ poe: 'farinha' }, { peso: 190 }, { marca: 'metade' }, { diz: 'padeiro', fala: 'Cinco. Prudente. Meio pão pra você.' }, { cena: 'subir' }] },
              ],
            }],
          },
        ],
      },
      subir: {
        assunto: 'A farinha para o alto da {rua:alto}',
        entra: [{ destino: 'alto' }],
        acontece: [
          { quando: { voltou: 0.8 }, faz: [{ diz: 'padeiro', fala: 'Tá descendo! TÁ DESCENDO! Freio de mão, homem de Deus!' }] },
          { quando: { voltou: 6 }, faz: [{ diz: 'padeiro', fala: 'Desse jeito a gente chega na padaria do bairro de baixo.' }] },
          { quando: { coisa: 'farinha', max: 0.9 }, faz: [{ diz: 'padeiro', fala: 'Um saco abriu. Tá nevando no banco de trás.' }] },
          {
            quando: { e: [{ perto: 'alto', raio: 22 }, { parado: 1.5 }] },
            faz: [{ tira: 'farinha' }, { julga: [
              { quando: { ou: [{ bateu: 1 }, { coisa: 'farinha', max: 0.5 }] }, faz: [{ fim: 'nevou' }] },
              { quando: { voltou: 6 }, faz: [{ fim: 'ioio' }] },
              { quando: { marca: 'metade' }, faz: [{ fim: 'metade' }] },
              { quando: { voltou: 0.8 }, faz: [{ fim: 'segunda' }] },
              { faz: [{ fim: 'primeira' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      primeira: { titulo: 'De primeira', texto: 'Dez sacos morro acima sem voltar um palmo. O Chico bateu palma com a mão cheia de farinha.', nota: 3, dinheiro: 45, relacao: { padeiro: 14 }, lembra: 'rei-da-ladeira' },
      segunda: { titulo: 'De segunda', texto: 'Subiu, desceu um pouquinho, subiu. O carro ficou com cheiro de embreagem e pão.', nota: 2, dinheiro: 35, relacao: { padeiro: 8 } },
      metade: { titulo: 'Meia fornada', texto: 'Cinco sacos em segurança. Hoje a cidade come pão francês pequeno.', nota: 2, dinheiro: 22, relacao: { padeiro: 4 } },
      ioio: { titulo: 'Ioiô', texto: 'Chegou, depois de ir e voltar mais que o caminhão. Que também não subiu.', nota: 1, dinheiro: 15, relacao: { padeiro: 1 } },
      nevou: { titulo: 'Nevou no morro', texto: 'Farinha no banco, no teto e no cachorro do vizinho. Ficou bonito.', nota: 0, dinheiro: 5, relacao: { padeiro: -6 }, lembra: 'nevou' },
    },
  },
];
