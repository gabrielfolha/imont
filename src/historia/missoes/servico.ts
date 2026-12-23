import type { Missao } from '../tipos';
import { cansaDeEsperar, porEstado } from './moldes';

/** Trabalho: o que o Seu Ivo e a Marli inventam fora do turno. */
export const SERVICO: readonly Missao[] = [
  {
    id: 'brilho-de-noivo', nome: 'Brilho de noivo', de: 'ivo', dificuldade: 3, pede: { feitas: ['primeira-corrida'] },
    convite: 'O Doutor Valmor tá almoçando e quer o carro lavado antes do cafezinho. É o carro DELE. Você sabe como ele é.',
    lugares: { restaurante: { marco: 'restaurante' }, lavagem: { marco: 'lavagem' }, bira: { marco: 'borracharia' } },
    carros: { doutor: { dono: 'Doutor Valmor', cor: '#23466b' } },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: 'O carro do doutor está na frente do {lugar:restaurante}',
        entra: [{ destino: 'restaurante' }, { poeCarro: 'doutor', em: 'restaurante' }],
        acontece: [{ quando: { volante: 'doutor' }, faz: [{ sujeira: 0.7 }, { de: 'ivo', recado: 'Pegou a chave? Então respira. Agora solta o ar. Agora vai.' }, { cena: 'lavar' }] }],
      },
      lavar: {
        assunto: 'Levar o carro do doutor na {lugar:lavagem}',
        entra: [{ destino: 'lavagem' }],
        acontece: [
          {
            quando: { e: [{ passou: 15 }, { nao: { marca: 'perguntou' } }] },
            faz: [{ marca: 'perguntou' }, {
              pergunta: 'Você tá com o carro do Valmor?! Passa aqui na {lugar:bira}! Só quero sentar nele. Um minuto. Eu lavo a mão.', de: 'bira', prazo: 25, senao: 'nao',
              opcoes: [
                { id: 'bira', texto: 'Um minuto, Bira', faz: [{ destino: ['lavagem', 'bira'] }, { de: 'bira', recado: 'TÔ LAVANDO A MÃO.' }] },
                { id: 'nao', texto: 'Nem pensar', faz: [{ de: 'bira', recado: 'Tá. Vou sonhar, então.' }] },
              ],
            }],
          },
          { quando: { e: [{ marca: 'escolheu:bira' }, { carro: 'doutor', perto: 'bira', raio: 30 }, { parado: 4 }] }, faz: [{ marca: 'foto' }, { diz: 'bira', fala: 'Olha esse banco! Tira uma foto minha! Agora uma séria!' }, { relacao: 'bira', soma: 8 }, { destino: 'lavagem' }] },
          { quando: { e: [{ carro: 'doutor', perto: 'lavagem', raio: 30 }, { parado: 1.5 }] }, faz: [{ diz: 'lavador', fala: '@lavagem.oi' }, { cena: 'espuma' }] },
        ],
      },
      espuma: {
        assunto: 'Espuma por todo lado',
        acontece: [
          { quando: { e: [{ carro: 'doutor', longe: 'lavagem', raio: 40 }] }, faz: [{ diz: 'lavador', fala: 'Ô! Ainda tá com sabão! SABÃO!' }, { marca: 'sabao' }, { cena: 'devolver' }] },
          { quando: { passou: 9 }, faz: [{ sujeira: 0 }, { dinheiro: -15, por: 'Lavagem' }, { diz: 'lavador', fala: '@lavagem.pronto' }, { cena: 'devolver' }] },
        ],
      },
      devolver: {
        assunto: 'Devolver o carro do doutor no {lugar:restaurante}, limpo',
        entra: [{ destino: 'restaurante' }],
        acontece: [
          { quando: { atrasou: 1.8 }, faz: [{ marca: 'tarde' }, { de: 'ivo', recado: 'Ele pediu o cafezinho. Agora pediu outro. Agora tá olhando pra porta.' }] },
          {
            quando: { e: [{ carro: 'doutor', perto: 'restaurante', raio: 32 }, { ou: [{ aPe: true }, { parado: 3 }] }] },
            faz: [{ julga: [
              { quando: { bateu: 1 }, faz: [{ fim: 'riscado' }] },
              { quando: { ou: [{ marca: 'sabao' }, { sujo: 0.3 }] }, faz: [{ fim: 'sujo' }] },
              { quando: { marca: 'foto' }, faz: [{ fim: 'foto' }] },
              { quando: { marca: 'tarde' }, faz: [{ fim: 'tarde' }] },
              { faz: [{ fim: 'brilho' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      brilho: { titulo: 'Dava para pentear o cabelo', texto: 'O doutor se olhou na porta e gostou dos dois: do carro e dele.', nota: 3, dinheiro: 60, relacao: { ivo: 8, valmor: 12 } },
      tarde: { titulo: 'Três cafezinhos depois', texto: 'Brilhando e atrasado. O doutor não vai dormir hoje, de tanto café.', nota: 2, dinheiro: 40, relacao: { ivo: 3, valmor: 2 } },
      foto: { titulo: 'A foto', texto: 'O carro voltou perfeito. A foto do Bira no banco também: ele postou.', nota: 1, dinheiro: 30, relacao: { ivo: -2, valmor: -4 }, lembra: 'foto-do-bira' },
      sujo: { titulo: 'Lavou onde?', texto: 'O doutor passou o dedo na porta e mostrou o dedo. O indicador.', nota: 1, dinheiro: 20, relacao: { ivo: -4, valmor: -6 } },
      riscado: { titulo: 'O risco novo', texto: 'O doutor conhece cada centímetro. Achou em quatro segundos.', nota: 0, dinheiro: -40, relacao: { ivo: -8, valmor: -14 }, lembra: 'riscou-o-doutor' },
    },
  },
  {
    id: 'quebra-cabeca', nome: 'Quebra-cabeça', de: 'ivo', dificuldade: 4, pede: { feitas: ['brilho-de-noivo'] },
    convite: 'O carro da noiva ficou preso na {rua:rua}. Tem um na frente, um atrás e um do lado. As chaves tão comigo. A paciência dela, não.',
    lugares: { rua: { de: 'salao', metros: [250, 800] }, salao: { marco: 'salao' } },
    carros: {
      noiva: { dono: 'A noiva', cor: '#e4e1d8', desvio: [0, 0] },
      frente: { dono: 'O padrinho', modelo: 'hatch91', cor: '#94302a', desvio: [4.75, 0] },
      atras: { dono: 'A florista', modelo: 'hatch91', cor: '#2e5d57', desvio: [-4.7, 0] },
      lado: { dono: 'O fotógrafo', modelo: 'hatch91', cor: '#c79a2c', desvio: [0.4, 2.15] },
    },
    comeca: 'ver',
    cenas: {
      ver: {
        assunto: 'Quatro carros e uma noiva na {rua:rua}',
        entra: [{ destino: 'rua' }, { poeCarro: 'noiva', em: 'rua' }, { poeCarro: 'frente', em: 'rua' }, { poeCarro: 'atras', em: 'rua' }, { poeCarro: 'lado', em: 'rua' }],
        acontece: [
          { quando: { perto: 'rua', raio: 30 }, faz: [{ de: 'ivo', recado: 'Qualquer chave, qualquer ordem. Só não me conta como foi.' }] },
          { quando: { carro: 'lado', longe: 'rua', raio: 9 }, faz: [{ marca: 'mexeu' }, { de: 'ivo', recado: 'O fotógrafo viu o carro dele andando. Tá fotografando.' }] },
          { quando: { carro: 'noiva', longe: 'rua', raio: 14 }, faz: [{ de: 'ivo', recado: 'SAIU? O dela? Traz pro {lugar:salao}! Tão tocando a música pela terceira vez!' }, { cena: 'levar' }] },
        ],
      },
      levar: {
        assunto: 'O carro da noiva para o {lugar:salao}',
        entra: [{ destino: 'salao' }],
        acontece: [
          { quando: { atrasou: 2 }, faz: [{ marca: 'tarde' }, { de: 'ivo', recado: 'O padre sentou. O noivo sentou. O noivo deitou.' }] },
          {
            quando: { e: [{ carro: 'noiva', perto: 'salao', raio: 32 }, { parado: 2 }] },
            faz: [{ julga: [
              { quando: { bateu: 3 }, faz: [{ fim: 'bate-bate' }] },
              { quando: { bateu: 1 }, faz: [{ fim: 'encostou' }] },
              { quando: { ou: [{ carro: 'frente', longe: 'rua', raio: 60 }, { carro: 'atras', longe: 'rua', raio: 60 }, { carro: 'lado', longe: 'rua', raio: 60 }] }, faz: [{ fim: 'espalhou' }] },
              { quando: { marca: 'tarde' }, faz: [{ fim: 'tarde' }] },
              { faz: [{ fim: 'casou' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      casou: { titulo: 'Casou na hora', texto: 'Quatro carros, zero arranhões, uma noiva. Você ganhou um bem-casado.', nota: 3, dinheiro: 70, relacao: { ivo: 14 }, lembra: 'bem-casado' },
      tarde: { titulo: 'Noiva atrasa mesmo', texto: 'Ninguém reparou. Só o noivo, que já tinha tirado a gravata.', nota: 2, dinheiro: 50, relacao: { ivo: 6 } },
      espalhou: { titulo: 'Cadê meu carro?', texto: 'A noiva casou. O padrinho, a florista e o fotógrafo ainda estão procurando onde você deixou.', nota: 1, dinheiro: 35, relacao: { ivo: 0 } },
      encostou: { titulo: 'Beijo de para-choque', texto: 'Encostou de leve. No casamento, beijo estava liberado.', nota: 1, dinheiro: 30, relacao: { ivo: -2 } },
      'bate-bate': { titulo: 'Bate-bate', texto: 'Cada um saiu com uma lembrancinha da festa na lataria.', nota: 0, dinheiro: 5, relacao: { ivo: -10 }, lembra: 'bate-bate' },
    },
  },
  {
    id: 'meio-dia-no-centro', nome: 'Meio-dia no centro', de: 'ivo', dificuldade: 3, pede: { feitas: ['ovos-na-sacola', 'no-cheiro'] },
    convite: 'Preciso que esse envelope entre no banco antes de fechar. É meio-dia, o centro tá lotado. Para onde der. Mas entra no banco A PÉ, tá?',
    lugares: { banco: { marco: 'banco' } },
    coisas: { envelope: 'documento' },
    carros: {
      a: { dono: 'Cliente do banco', modelo: 'hatch91', cor: '#6d7276', desvio: [-10.6, 0] },
      b: { dono: 'Cliente do banco', modelo: 'hatch91', cor: '#b4b8ba', desvio: [-5.4, 0] },
      c: { dono: 'Gerente', cor: '#5a2230', desvio: [5.4, 0] },
      d: { dono: 'Cliente do banco', modelo: 'hatch91', cor: '#b79a63', desvio: [10.6, 0] },
    },
    comeca: 'ir',
    cenas: {
      ir: {
        assunto: 'O envelope do Seu Ivo no {lugar:banco}, antes de fechar',
        entra: [{ poe: 'envelope' }, { destino: 'banco' }, { poeCarro: 'a', em: 'banco' }, { poeCarro: 'b', em: 'banco' }, { poeCarro: 'c', em: 'banco' }, { poeCarro: 'd', em: 'banco' }],
        acontece: [
          { quando: { atrasou: 3.2 }, faz: [{ de: 'ivo', recado: 'Fechou. O guarda me deu tchauzinho pela porta de vidro.' }, { fim: 'fechou' }] },
          { quando: { atrasou: 2 }, faz: [{ de: 'ivo', recado: 'Faltam dez minutos. O gerente já tá com a chave na mão.' }] },
          // desceu do carro: o jeito que ele ficou é o que vai contar
          { quando: { e: [{ aPe: true }, { parou: 'garagem' }] }, faz: [{ marca: 'garagem' }] },
          { quando: { e: [{ aPe: true }, { parou: ['torto', 'calcada', 'faixa', 'meio', 'esquina'] }] }, faz: [{ marca: 'torto' }] },
          { quando: { e: [{ aPe: true }, { longe: 'banco', raio: 130 }] }, faz: [{ marca: 'caminhada' }, { de: 'ivo', recado: 'Me disseram que você tá vindo a pé do bairro vizinho. É promessa?' }] },
          { quando: { aPePerto: 'banco', raio: 6 }, faz: [{ tira: 'envelope' }, { marca: 'entregou' }, { cena: 'voltar' }] },
        ],
      },
      voltar: {
        assunto: 'Envelope entregue. Agora é voltar para o carro',
        entra: [{ destino: [] }, { de: 'ivo', recado: 'Entrou! O gerente ligou. Disse que você tava suado.' }],
        acontece: [
          { quando: { marca: 'garagem' }, faz: [{ de: 'neide', recado: 'Tem um homem de pijama do lado do teu carro, de braço cruzado. Só pra você saber.' }] },
          {
            quando: { aPe: false },
            faz: [{ julga: [
              { quando: { marca: 'garagem' }, faz: [{ diz: 'vizinho', fala: '@vizinho.garagem' }, { fim: 'garagem' }] },
              { quando: { marca: 'torto' }, faz: [{ fim: 'torto' }] },
              { quando: { bateu: 1 }, faz: [{ fim: 'encostou' }] },
              { quando: { marca: 'caminhada' }, faz: [{ fim: 'caminhada' }] },
              { faz: [{ fim: 'vaga' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      vaga: { titulo: 'Achou vaga ao meio-dia', texto: 'No centro. Perto. Sem briga. O Seu Ivo não acreditou e pediu foto.', nota: 3, dinheiro: 30, relacao: { ivo: 10 }, lembra: 'vaga-ao-meio-dia' },
      caminhada: { titulo: 'Fez um passeio', texto: 'Entregou, com mais passos do que quilômetros.', nota: 2, dinheiro: 22, relacao: { ivo: 5 } },
      torto: { titulo: 'Criativo', texto: 'O envelope entrou. O carro ficou num lugar que ainda não tem nome.', nota: 1, dinheiro: 18, relacao: { ivo: 1 } },
      encostou: { titulo: 'Assinou o para-choque', texto: 'O envelope chegou e o para-choque do lado também recebeu um carimbo.', nota: 1, dinheiro: 12, relacao: { ivo: -1 } },
      garagem: { titulo: 'O homem de pijama', texto: 'Ele tinha dentista. Agora tem um inimigo.', nota: 1, dinheiro: 15, relacao: { ivo: 0 }, lembra: 'homem-de-pijama' },
      fechou: { titulo: 'Banco fechado', texto: 'O envelope volta amanhã. Você também.', nota: 0, relacao: { ivo: -8 } },
    },
  },
  {
    id: 'bolo-da-marli', nome: 'Três andares', de: 'marli', dificuldade: 4, pede: { feitas: ['ovos-na-sacola', 'primeira-corrida'] },
    convite: 'Soube dos ovos. Agora é sério: um bolo de três andares, com noivinhos em cima. Se um noivinho cair, eu caio junto.',
    lugares: { confeitaria: { marco: 'confeitaria' }, salao: { marco: 'salao' } },
    coisas: { bolo: 'bolo' },
    pessoas: { marli: { temperamento: 'medroso', humor: 0.8, puxaAssunto: false } },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: 'O bolo está pronto na {lugar:confeitaria}',
        entra: [{ destino: 'confeitaria' }],
        acontece: [
          {
            quando: { e: [{ perto: 'confeitaria', raio: 28 }, { parado: 1.5 }] },
            faz: [{
              pergunta: 'Ele tá aqui. Lindo. Vai sozinho com você ou eu vou junto, segurando e sofrendo?', de: 'marli',
              opcoes: [
                { id: 'sozinho', texto: 'Pode deixar comigo', faz: [{ poe: 'bolo' }, { diz: 'marli', fala: 'Vai devagar. Se ouvir um "ploc", não olha pra trás.' }, { cena: 'levar' }] },
                { id: 'junto', texto: 'Vem junto', faz: [{ espera: 'marli', em: 'confeitaria', com: ['bolo'] }, { marca: 'junto' }] },
              ],
            }],
          },
          { quando: { marca: 'entrou:marli' }, faz: [{ diz: 'marli', fala: 'Fui. Não fala comigo, eu tô equilibrando.' }, { cena: 'levar' }] },
        ],
      },
      levar: {
        assunto: 'O bolo para o {lugar:salao}, em pé',
        entra: [{ destino: 'salao' }, { desce: 'marli', em: 'salao' }],
        acontece: [
          {
            quando: { ou: [{ marca: 'desceu:marli' }, { e: [{ nao: { marca: 'junto' } }, { ou: [{ aPePerto: 'salao', raio: 9 }, { e: [{ perto: 'salao', raio: 30 }, { parado: 4 }] }] }] }] },
            faz: [
              porEstado('bolo', [
                [0.95, [{ diz: 'marli', fala: 'Tá em pé. TÁ EM PÉ! Os noivinhos nem piscaram!' }, { fim: 'em-pe' }]],
                [0.7, [{ diz: 'marli', fala: 'Se a gente encostar ele na parede, ninguém nota.' }, { fim: 'torto' }]],
                [0.3, [{ diz: 'marli', fala: 'Cadê o segundo andar? E o terceiro?' }, { fim: 'terreo' }]],
                [0, [{ diz: 'marli', fala: 'Tá... servido.' }, { fim: 'crepe' }]],
              ]),
            ],
          },
          { quando: { atrasou: 2.2 }, faz: [{ de: 'marli', recado: 'Os convidados tão olhando pra mesa. A mesa tá vazia. Eles tão olhando pra mim.' }] },
        ],
      },
    },
    sempre: [
      { quando: { coisa: 'bolo', max: 0.95 }, faz: [{ de: 'marli', recado: 'Senti uma fisgada no coração. O segundo andar mexeu?' }] },
      { quando: { coisa: 'bolo', max: 0.6 }, faz: [{ de: 'nanda', recado: 'Mano, tem glacê no vidro do teu carro. Pelo lado de DENTRO.' }] },
    ],
    finais: {
      'em-pe': { titulo: 'Em pé', texto: 'Três andares, dois noivinhos, nenhuma lágrima. A Marli te deu o cartão dela.', nota: 3, dinheiro: 55, relacao: { marli: 14 }, lembra: 'bolo-em-pe' },
      torto: { titulo: 'Leve inclinação', texto: 'Virou bolo italiano: a torre. Os convidados acharam que era o tema.', nota: 2, dinheiro: 35, relacao: { marli: 3 } },
      terreo: { titulo: 'Bolo térreo', texto: 'Saiu com três andares e chegou com um. Largo.', nota: 1, dinheiro: 10, relacao: { marli: -8 } },
      crepe: { titulo: 'Crepe', texto: 'Foi servido de colher. A noiva riu. A Marli não.', nota: 0, relacao: { marli: -16 }, lembra: 'crepe-de-noiva' },
    },
  },
  {
    id: 'chave-no-bolso', nome: 'A chave no bolso', de: 'ivo', dificuldade: 2, pede: { feitas: ['brilho-de-noivo'] },
    convite: 'O Doutor Valmor quer ir embora e a chave do carro dele sumiu. Você viu? Bota a mão no bolso antes de responder.',
    lugares: { restaurante: { marco: 'restaurante' } },
    coisas: { chave: 'documento' },
    comeca: 'bolso',
    cenas: {
      bolso: {
        assunto: 'Tem uma chave no seu bolso. Não é sua',
        entra: [
          { poe: 'chave' }, { destino: 'restaurante' },
          {
            pergunta: 'E aí? Tá contigo?', de: 'ivo', prazo: 40, senao: 'mudo',
            opcoes: [
              { id: 'verdade', texto: 'Tá comigo. Desculpa, tô indo', faz: [{ relacao: 'ivo', soma: 4 }, { de: 'ivo', recado: 'Pelo menos é honesto. Vou servir mais uma sobremesa pra ele. Corre.' }] },
              { id: 'mentira', texto: 'Que chave? Nunca vi chave', faz: [{ de: 'ivo', recado: 'Estranho. Vou procurar no lixo, então. Com a mão. Obrigado.' }] },
              { id: 'mudo', texto: '(não responder)', faz: [{ de: 'ivo', recado: 'Você visualizou. EU SEI que você visualizou.' }] },
            ],
          },
        ],
        acontece: [
          { quando: { e: [{ marca: 'escolheu:mentira' }, { passou: 25 }] }, faz: [{ de: 'ivo', recado: 'Já virei dois sacos de lixo. Achei três garfos e a minha juventude.' }] },
          { quando: { atrasou: 1.5 }, faz: [{ marca: 'tarde' }, { de: 'ivo', recado: 'Terceira sobremesa. Ele tá pedindo a receita. Ele tá pedindo a CADEIRA.' }] },
          { quando: { atrasou: 2.8 }, faz: [{ de: 'valmor', recado: 'Fui a pé. Foi saudável. Não me procure.' }, { fim: 'foi-embora' }] },
          {
            quando: { e: [{ perto: 'restaurante', raio: 34 }, { parado: 2.5 }] },
            faz: [{ tira: 'chave' }, { julga: [
              { quando: { marca: 'escolheu:mentira' }, faz: [{ julga: [{ quando: { marca: 'tarde' }, faz: [{ fim: 'pego' }] }, { faz: [{ fim: 'vaso' }] }] }] },
              { quando: { marca: 'tarde' }, faz: [{ fim: 'sobremesas' }] },
              { faz: [{ fim: 'honesto' }] },
            ] }],
          },
        ],
      },
    },
    finais: {
      honesto: { titulo: 'Honesto e rápido', texto: 'O doutor riu, pagou o seu café e contou os dedos antes de pegar a chave.', nota: 3, dinheiro: 20, relacao: { ivo: 8, valmor: 6 } },
      sobremesas: { titulo: 'Três sobremesas', texto: 'O doutor recuperou a chave e ganhou dois quilos.', nota: 2, dinheiro: 5, relacao: { ivo: 2, valmor: 1 } },
      vaso: { titulo: 'Estava no vaso', texto: 'Você "achou" a chave no vaso da entrada. O vaso é de plástico e o Seu Ivo não é bobo.', nota: 2, relacao: { ivo: -3, valmor: 4 }, lembra: 'mentiu-da-chave' },
      pego: { titulo: 'Pego na mentira', texto: 'O Seu Ivo cheira a lixo e viu a chave na sua mão.', nota: 0, relacao: { ivo: -12 }, lembra: 'mentiu-da-chave' },
      'foi-embora': { titulo: 'O doutor foi a pé', texto: 'Seis quadras de sapato social. Ele contou os passos para descontar da gorjeta.', nota: 0, dinheiro: -10, relacao: { ivo: -6, valmor: -8 } },
    },
  },
  {
    id: 'marmita-que-sobrou', nome: 'A marmita que sobrou', de: 'ivo', dificuldade: 2, pede: { feitas: ['no-cheiro'], turnos: 1 },
    convite: 'Sobrou três marmitas do almoço, e jogar comida fora dá azar. Uma é do Juca, uma é do Tio Remendo. A terceira tem teu nome, em lápis.',
    lugares: { restaurante: { marco: 'restaurante' }, lavagem: { marco: 'lavagem' }, borracharia: { marco: 'borracharia' }, bira: { de: 'restaurante', metros: [250, 900] }, casa: { casa: true } },
    coisas: { marmitas: 'marmita' },
    comeca: 'pegar',
    cenas: {
      pegar: {
        assunto: 'O Seu Ivo na porta do {lugar:restaurante}, com três marmitas',
        entra: [{ destino: 'restaurante' }, { espera: 'ivo', em: 'restaurante' }],
        acontece: [
          { quando: { e: [{ perto: 'restaurante', raio: 32 }, { parado: 2.5 }] }, faz: [{ diz: 'ivo', fala: 'Deitada ela vaza, em pé ela tomba. É que nem cliente.' }, { some: 'ivo' }, { poe: 'marmitas' }, { cena: 'rodar' }] },
          ...cansaDeEsperar('ivo', 200, 480, { fim: 'geladeira' }),
        ],
      },
      rodar: {
        assunto: 'Uma no {lugar:lavagem}, uma na {lugar:borracharia}. A ordem é sua',
        entra: [{ destino: ['lavagem', 'borracharia'] }],
        acontece: [
          { quando: { e: [{ perto: 'lavagem', raio: 30 }, { parado: 2.5 }] }, faz: [{ marca: 'juca' }, { diz: 'lavador', fala: 'Marmita do Ivo! Hoje eu lavo até o garfo.' }, { julga: [{ quando: { nao: { marca: 'remendo' } }, faz: [{ destino: 'borracharia' }] }] }] },
          { quando: { e: [{ perto: 'borracharia', raio: 30 }, { parado: 2.5 }] }, faz: [{ marca: 'remendo' }, { diz: 'borracheiro', fala: 'Feijão, arroz e bife. Isso sim é calibragem.' }, { julga: [{ quando: { nao: { marca: 'juca' } }, faz: [{ destino: 'lavagem' }] }] }] },
          {
            quando: { passou: 9 },
            faz: [{
              pergunta: 'Fiquei sabendo que tem uma marmita com teu nome em lápis. Lápis apaga, né?', de: 'bira', prazo: 25, senao: 'minha',
              opcoes: [
                { id: 'bira', texto: 'Tá bom. Leva a minha', faz: [{ de: 'bira', recado: 'Já tô com a borracha na mão. Na {rua:bira}!' }] },
                { id: 'nanda', texto: 'Essa é da Nanda, que tá estudando', faz: [{ de: 'nanda', recado: 'Li "marmita" e larguei o livro. Tô no portão.' }] },
                { id: 'minha', texto: 'Nem vem. Essa é minha', faz: [{ de: 'bira', recado: 'Egoísmo dá azia. Só avisando.' }] },
              ],
            }],
          },
          {
            quando: { e: [{ marca: 'juca' }, { marca: 'remendo' }] },
            faz: [{ julga: [
              { quando: { coisa: 'marmitas', max: 0.5 }, faz: [{ diz: 'ivo', fala: 'O Juca me ligou. Mexido não era o prato do dia.' }, { fim: 'mexido' }] },
              { quando: { marca: 'escolheu:bira' }, faz: [{ cena: 'bira' }] },
              { quando: { marca: 'escolheu:nanda' }, faz: [{ cena: 'nanda' }] },
              { faz: [{ fim: 'capo' }] },
            ] }],
          },
        ],
      },
      bira: {
        assunto: 'A sua marmita agora é do Bira, na {rua:bira}',
        entra: [{ destino: 'bira' }, { espera: 'bira', em: 'bira' }],
        acontece: [{ quando: { e: [{ perto: 'bira', raio: 30 }, { parado: 2.5 }] }, faz: [{ diz: 'bira', fala: 'Você é um irmão. Um irmão magro, mas um irmão.' }, { fim: 'apagou' }] }],
      },
      nanda: {
        assunto: 'A Nanda está no portão, com o garfo',
        entra: [{ destino: 'casa' }, { espera: 'nanda', em: 'casa' }],
        acontece: [{ quando: { e: [{ perto: 'casa', raio: 30 }, { parado: 2.5 }] }, faz: [{ diz: 'nanda', fala: 'Estudei três ossos hoje. Um deles era deste frango.' }, { fim: 'estudos' }] }],
      },
    },
    sempre: [
      { quando: { coisa: 'marmitas', max: 0.9 }, faz: [{ de: 'ivo', recado: 'Tá sentindo cheiro de molho? É a tampa. Era a tampa.' }] },
    ],
    finais: {
      apagou: { titulo: 'Lápis apaga', texto: 'O Bira almoçou a tua janta. Diz que te deve uma. Já são onze.', nota: 3, dinheiro: 12, relacao: { ivo: 6, bira: 12, borracheiro: 4 } },
      estudos: { titulo: 'Bolsa de estudos', texto: 'A Nanda comeu e decorou o esqueleto inteiro. Do frango.', nota: 3, dinheiro: 12, relacao: { ivo: 6, nanda: 12, borracheiro: 4 } },
      capo: { titulo: 'Jantar no capô', texto: 'Comeu olhando o morro. O garfo era de plástico, a vista não.', nota: 2, dinheiro: 12, relacao: { ivo: 6, bira: -2, borracheiro: 4 } },
      mexido: { titulo: 'Virou mexido', texto: 'Arroz, feijão e tapete. Comeram assim mesmo, em silêncio.', nota: 1, dinheiro: 4, relacao: { ivo: -4 } },
      geladeira: { titulo: 'Foi para a geladeira', texto: 'O Seu Ivo esperou, esperou e jantou as três. Dormiu sentado.', nota: 0, relacao: { ivo: -5 } },
    },
  },
];
