import { CORES, type CorDeCarro } from './escala';

/** Quem volta sempre ao restaurante. O carro e a placa são os mesmos toda vez, e a cara está em `clientela.ts`. */
export interface Fregues {
  id: string;
  dono: string;
  cor: CorDeCarro;
  /** Id da ficha. */
  modelo: string;
  /** O que diz ao entregar a chave, e o que diz quando quer o carro de volta. */
  chega: readonly string[];
  pede: readonly string[];
  /** Gorjeta de quem saiu contente, em reais. */
  base: number;
  /** Quanto espera, comparado com os outros. */
  calma: number;
}

export const FREGUESES: readonly Fregues[] = [
  {
    id: 'marlene', dono: 'Dona Marlene', cor: CORES.vermelho, modelo: 'hatch91', base: 13, calma: 1.15,
    chega: ['Você de novo! Cuida bem dele, meu anjo.', 'Hoje eu vim só pela moqueca. E pela fofoca.'],
    pede: ['Já comi, já falei mal de todo mundo. Pode trazer.', 'Meu carro, meu anjo. Sem pressa, mas hoje.'],
  },
  {
    id: 'nonato', dono: 'Seu Nonato', cor: CORES.verde, modelo: 'lumiar4', base: 15, calma: 0.9,
    chega: ['Hoje não tem queijo. Tem peixe. Vai ligeiro.', 'Se sentir um cheiro, é o queijo. O carro está bem.'],
    pede: ['O peixe ficou no carro. Eu sei. Corre.', 'Lembrei do queijo de novo. Traz pra mim?'],
  },
  {
    id: 'celia', dono: 'Dra. Célia', cor: CORES.azul, modelo: 'norte', base: 16, calma: 0.85,
    chega: ['Ainda tenho plantão hoje. Deixa ele num lugar fácil.', 'Quarenta minutos. Vou comer salada, juro.'],
    pede: ['A salada tinha torresmo. Não conta pra ninguém. Meu carro?', 'Me chamaram no plantão. É pra ontem.'],
  },
  {
    id: 'osvaldo', dono: 'Seu Osvaldo', cor: CORES.bege, modelo: 'hatch91', base: 18, calma: 1.1,
    chega: ['Esse carro nunca pegou chuva. Nem vai pegar hoje.', 'Anotei a quilometragem. É mania, não é desconfiança.'],
    pede: ['Vai começar a novela. Reprise também conta.', 'Pode trazer. Vou conferir a quilometragem, viu?'],
  },
  {
    id: 'rita', dono: 'Rita do 302', cor: CORES.vinho, modelo: 'lumiar4', base: 12, calma: 1,
    chega: ['Se alguém perguntar, eu não vim.', 'É rapidinho. Rapidinho de restaurante, umas duas horas.'],
    pede: ['Meu ex entrou aí dentro. Traz o carro, por favor.', 'Oi! O vinho. O carro, não a garrafa. De novo.'],
  },
  {
    id: 'juninho', dono: 'Juninho', cor: CORES.amarelo, modelo: 'quadradinho', base: 11, calma: 1,
    chega: ['Troquei o som. Não mexe, que agora tem botão demais.', 'Primeiro encontro hoje. Se der certo, a gorjeta dobra. Mentira.'],
    pede: ['Ela riu da minha piada. Traz o carro antes que passe.', 'E aí, chefe? A rádio está igual, né? Né?'],
  },
  {
    id: 'lurdes', dono: 'Dona Lurdes', cor: CORES.branco, modelo: 'picolo', base: 14, calma: 0.95,
    chega: ['Não corre, meu filho. Nem em pensamento.', 'O banco está no lugar certo. Deixa ele lá.'],
    pede: ['Já é tarde. Para mim, depois do almoço já é tarde.', 'Meu filho, meu carro. E põe um casaco.'],
  },
  {
    id: 'ademir', dono: 'Tio Ademir', cor: CORES.cinza, modelo: 'carreto', base: 14, calma: 1.1,
    chega: ['Hoje é só um caldinho. Pode deixar no fundo.', 'Vim só comer um pastel. Dessa vez é verdade.'],
    pede: ['O caldinho tinha oito acompanhamentos. Meu carro, rápido.', 'Onze de novo. Traz meu carro antes do doze.'],
  },
  {
    id: 'fatima', dono: 'Professora Fátima', cor: CORES.prata, modelo: 'vertice', base: 13, calma: 1,
    chega: ['Tem quarenta provas no banco de trás. Se sumir uma, eu agradeço.', 'Estaciona direitinho, que eu dou nota.'],
    pede: ['Corrigi três provas na sobremesa. Preciso ir embora.', 'Vamos lá, valendo nota: meu carro na porta.'],
  },
  {
    id: 'tiao', dono: 'Tião da Oficina', cor: CORES.preto, modelo: 'cerrado', base: 17, calma: 0.9,
    chega: ['Se fizer um barulho estranho, é normal. Se parar, me chama.', 'A segunda arranha um pouco. Nas mãos dos outros.'],
    pede: ['Escutei ele daqui. Está ótimo. Pode trazer.', 'O guincho não vai se consertar sozinho. Meu carro, amigo.'],
  },
];

/** O que se passou lá dentro entre um cliente e outro. */
export const ENQUANTO_ISSO: readonly string[] = [
  'Um cafezinho depois', 'Duas saideiras de guaraná depois', 'Um parabéns desafinado depois', 'Meia lasanha depois', 'Uma discussão sobre a conta depois',
  'Um pudim dividido em cinco depois', 'Dez minutos de despedida na porta depois', 'Uma foto com todo mundo piscando depois', 'Três voltas no bufê depois', 'Um “só mais um pedacinho” depois',
];
