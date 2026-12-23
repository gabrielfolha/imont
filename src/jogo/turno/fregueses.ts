import type { Cuidado } from './cuidado';
import { CORES, type CorDeCarro } from './escala';

/** Quem volta sempre ao restaurante. O carro e a placa são os mesmos toda vez, e a cara está em `clientela.ts`. */
export interface Fregues {
  id: string;
  dono: string;
  cor: CorDeCarro;
  /** Id da ficha. */
  modelo: string;
  /** O que diz ao entregar a chave: quando não vai demorar, quando vai longe, e quando não conta nada. */
  chega: { rapido: string; demora: string; solto: readonly string[] };
  /** O que diz quando quer o carro de volta. */
  pede: readonly string[];
  /** Gorjeta de quem saiu contente, em reais. */
  base: number;
  /** Quanto espera, comparado com os outros. */
  calma: number;
}

export const FREGUESES: readonly Fregues[] = [
  {
    id: 'marlene', dono: 'Dona Marlene', cor: CORES.vermelho, modelo: 'hatch91', base: 13, calma: 1.15,
    chega: {
      rapido: 'Vim só buscar uma fofoca. É rapidinho, meu anjo.', demora: 'Aniversário da minha sogra. Vai longe, meu anjo.',
      solto: ['Você de novo! Cuida bem dele, meu anjo.', 'Hoje eu vim só pela moqueca. E pela fofoca.'],
    },
    pede: ['Já comi, já falei mal de todo mundo. Pode trazer.', 'Meu carro, meu anjo. Sem pressa, mas hoje.'],
  },
  {
    id: 'nonato', dono: 'Seu Nonato', cor: CORES.verde, modelo: 'lumiar4', base: 15, calma: 0.9,
    chega: {
      rapido: 'Vim só entregar um queijo na cozinha. Já volto.', demora: 'Hoje tem roda de samba. Pode guardar lá no fundo.',
      solto: ['Hoje não tem queijo. Tem peixe. Vai ligeiro.', 'Se sentir um cheiro, é o queijo. O carro está bem.'],
    },
    pede: ['O peixe ficou no carro. Eu sei. Corre.', 'Lembrei do queijo de novo. Traz pra mim?'],
  },
  {
    id: 'celia', dono: 'Dra. Célia', cor: CORES.azul, modelo: 'norte', base: 16, calma: 0.85,
    chega: {
      rapido: 'Uma salada e já volto. É rapidinho, tenho plantão.', demora: 'Folga, enfim. Só saio daqui quando fecharem a cozinha.',
      solto: ['Vim comer salada. Se me vir com um torresmo, não viu.', 'Se o meu celular tocar no carro, deixa tocar.'],
    },
    pede: ['A salada tinha torresmo. Não conta pra ninguém. Meu carro?', 'Me chamaram no plantão. É pra ontem.'],
  },
  {
    id: 'osvaldo', dono: 'Seu Osvaldo', cor: CORES.bege, modelo: 'hatch91', base: 18, calma: 1.1,
    chega: {
      rapido: 'Só um cafezinho. Nem vou sentar.', demora: 'Vou ler o cardápio inteiro. Pode sentar, que demora.',
      solto: ['Trinta anos de carro e nenhum risco. Ainda.', 'Anotei a quilometragem. É mania, não é desconfiança.'],
    },
    pede: ['Já li o cardápio inteiro, até o telefone da gráfica. Meu carro?', 'Pode trazer. Vou conferir a quilometragem, viu?'],
  },
  {
    id: 'rita', dono: 'Rita do 302', cor: CORES.vinho, modelo: 'lumiar4', base: 12, calma: 1,
    chega: {
      rapido: 'Só vim devolver um pote. É rapidinho.', demora: 'É rapidinho. Rapidinho de restaurante, umas duas horas.',
      solto: ['Se alguém perguntar, eu não vim.', 'Mesa para uma. E sem comentário, por favor.'],
    },
    pede: ['Meu ex entrou aí dentro. Traz o carro, por favor.', 'Oi! O vinho. O carro, não a garrafa. De novo.'],
  },
  {
    id: 'juninho', dono: 'Juninho', cor: CORES.amarelo, modelo: 'quadradinho', base: 11, calma: 1,
    chega: {
      rapido: 'É rapidinho, nem dá tempo de mexer no som. Nem mexe.', demora: 'Primeiro encontro. Se der certo, demora. Se der muito certo, demora mais.',
      solto: ['Troquei o som. Não mexe, que agora tem botão demais.', 'Não mexe no som, que eu demorei pra achar essa rádio.'],
    },
    pede: ['Ela riu da minha piada. Traz o carro antes que passe.', 'E aí, chefe? A rádio está igual, né? Né?'],
  },
  {
    id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', base: 14, calma: 0.95,
    chega: {
      rapido: 'Vou só tomar uma sopinha e já volto, meu filho.', demora: 'Hoje tem bingo, vai longe. O banco está no lugar certo, deixa ele lá.',
      solto: ['Não corre, meu filho. Nem em pensamento.', 'O banco está no lugar certo. Deixa ele lá.'],
    },
    pede: ['Já é tarde. Para mim, depois do almoço já é tarde.', 'Meu filho, meu carro. E põe um casaco.'],
  },
  {
    id: 'ademir', dono: 'Tio Ademir', cor: CORES.cinza, modelo: 'carreto', base: 14, calma: 1.1,
    chega: {
      rapido: 'Só vim pagar o fiado. Já volto, que é pouca coisa.', demora: 'Vim só comer um pastel. Eu sempre digo isso, e sempre saio por último.',
      solto: ['Se perguntarem do fiado, eu não vim.', 'Esse porta-malas só fecha com jeito. Não abre, então.'],
    },
    pede: ['O caldinho tinha oito acompanhamentos. Meu carro, rápido.', 'Onze de novo. Traz meu carro antes do doze.'],
  },
  {
    id: 'fatima', dono: 'Professora Fátima', cor: CORES.prata, modelo: 'vertice', base: 13, calma: 1,
    chega: {
      rapido: 'Só tenho o recreio. É rapidinho.', demora: 'Reunião de professores: vai longe. Estaciona direitinho, que eu dou nota.',
      solto: ['Tem quarenta provas no banco de trás. Se sumir uma, eu agradeço.', 'Estaciona direitinho, que eu dou nota.'],
    },
    pede: ['Corrigi três provas na sobremesa. Preciso ir embora.', 'Vamos lá, valendo nota: meu carro na porta.'],
  },
  {
    id: 'tiao', dono: 'Tião da Oficina', cor: CORES.preto, modelo: 'cerrado', base: 17, calma: 0.9,
    chega: {
      rapido: 'Deixei um motor aberto na oficina. Engulo e já volto.', demora: 'Fechei a oficina mais cedo. Hoje eu só saio com a sobremesa.',
      solto: ['Se fizer um barulho estranho, é normal. Se parar, me chama.', 'A segunda arranha um pouco. Nas mãos dos outros.'],
    },
    pede: ['Escutei ele daqui. Está ótimo. Pode trazer.', 'O guincho não vai se consertar sozinho. Meu carro, amigo.'],
  },
];

/** O que dizem quando o carro pede cuidado. */
export const COM_CUIDADO: Readonly<Record<Cuidado, readonly string[]>> = {
  macio: ['Tem um bolo de três andares no banco de trás. Vai macio.', 'O bebê conforto está sem o bebê, mas com vinte ovos.', 'Tem uma panela de feijão no chão do carro. Sem freada brusca, por favor.'],
  coberto: ['Deixa na sombra? Tem um peixe no porta-malas.', 'Se puder, embaixo da laje. Esse painel já rachou duas vezes no sol.', 'Na sombra, por favor. Tem sorvete, e eu não vou explicar.'],
};

/** O que se passou lá dentro entre um cliente e outro. */
export const ENQUANTO_ISSO: readonly string[] = [
  'Um cafezinho depois', 'Duas saideiras de guaraná depois', 'Um parabéns desafinado depois', 'Meia lasanha depois', 'Uma discussão sobre a conta depois',
  'Um pudim dividido em cinco depois', 'Dez minutos de despedida na porta depois', 'Uma foto com todo mundo piscando depois', 'Três voltas no bufê depois', 'Um “só mais um pedacinho” depois',
];
