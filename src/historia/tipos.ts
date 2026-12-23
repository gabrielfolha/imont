/*
 * COMO ESCREVER UMA MISSÃO
 *
 * Uma missão é só dado: cenas com acontecimentos, cada um com uma condição (`quando`) e o que ele faz (`faz`).
 * Nada aqui manda o jogador fazer: um personagem pede, o mapa do celular marca o lugar e o mundo reage ao que ele fez.
 *
 *   - Em cada cena os acontecimentos são olhados na ordem; cada um vale uma vez (ou de tempos em tempos, com `repete`).
 *   - `sempre` vale em todas as cenas: passageiro reclamando, tanque vazio, batida.
 *   - `{ cena: 'x' }` troca de cena e o que vinha depois na lista não acontece.
 *   - `{ fim: 'x' }` acaba a missão no final `x`; `julga` escolhe o final pelo que o jogador fez.
 *   - Texto que começa com @ vem do banco de falas (src/historia/falas), que não repete enquanto houver outra.
 *   - Entre chaves entram valores do momento: {rua:mercado} é a rua do lugar, {nome:nanda} o nome, {conta:ovos} quantos sobraram.
 *
 * Tudo é JSON: o andamento salvo no navegador guarda a cena, as marcas e o estado das coisas, e continua de onde parou.
 */


/** Lugares inventados que a cidade oferece: quem os desenha é o ramo dos marcos. */
export type TipoMarco = 'mercado' | 'posto' | 'padaria' | 'farmacia' | 'lavagem' | 'borracharia' | 'confeitaria' | 'restaurante' | 'banco' | 'escola' | 'hospital' | 'salao';

/** Como achar um lugar na cidade real sem escrever coordenada: a missão vale em qualquer pedaço de mapa carregado. */
export type RegraLugar =
  | { marco: TipoMarco }
  /** A casa inventada do personagem. */
  | { casa: true }
  /** Um ponto junto à guia, a tantos metros de rua (dirigindo) de outro lugar. */
  | { de: string; metros: readonly [de: number, ate: number] }
  /** O pé e o alto da rua mais íngreme que dá para subir de carro. */
  | { ladeira: 'pe' | 'alto' }
  /** Perto do miolo da cidade. */
  | { centro: true };

/** Ponto resolvido na cidade: onde o carro para e onde a pessoa espera. */
export interface Lugar {
  /** O carro, junto à guia, no sentido da mão. */
  x: number;
  z: number;
  rumo: number;
  /** Na calçada, em frente. */
  porta: { x: number; z: number };
  /** Rua de verdade, para a conversa. */
  rua: string;
  /** Nome inventado do lugar, quando tem. */
  nome?: string;
}

/** Como o carro ficou parado, visto pelo mundo e não por uma vaga marcada. */
export type Parada = 'guia' | 'torto' | 'meio' | 'calcada' | 'garagem' | 'faixa' | 'esquina' | 'contramao' | 'forada';

export type RodaNome = 'de' | 'dd' | 'te' | 'td';

export type Condicao =
  /** O carro está a menos de `raio` metros (25) do lugar. */
  | { perto: string; raio?: number }
  | { longe: string; raio: number }
  /** O jogador, a pé, a menos de `raio` metros (6) da porta do lugar. */
  | { aPePerto: string; raio?: number }
  | { aPe: boolean }
  /** Segundos com o carro parado, sem interrupção. */
  | { parado: number }
  /** O carro está parado de algum destes jeitos. */
  | { parou: Parada | readonly Parada[] }
  /** Segundos nesta cena e na missão inteira. */
  | { passou: number }
  | { durou: number }
  /** Uma marca posta por esta missão, ou `global:x` por qualquer outra. */
  | { marca: string; min?: number }
  /** Quanto resta de uma coisa, de 0 (perdida) a 1 (inteira). */
  | { coisa: string; min?: number; max?: number }
  /** A pessoa ou a coisa está dentro do carro. */
  | { abordo: string }
  | { humor: string; min?: number; max?: number }
  /** Batidas desde o começo da missão. */
  | { bateu: number }
  /** Litros no tanque do carro em uso. */
  | { tanque: { min?: number; max?: number } }
  /** O pneu mais fora do ponto. */
  | { pneu: 'murcho' | 'certo' | 'cheio' }
  /** km/h agora. */
  | { correndo: number }
  /** Metros que o carro desceu de costas numa ladeira, na pior vez. */
  | { voltou: number }
  /** Metros rodados na missão. */
  | { rodou: number }
  /** Passou do tempo previsto até o destino marcado, tantas vezes ele (mais 20 s de tolerância). */
  | { atrasou: number }
  | { carro: string; perto: string; raio?: number }
  | { carro: string; longe: string; raio: number }
  /** Ao volante deste carro. `meu` é o do personagem. */
  | { volante: string }
  | { dinheiro: number }
  | { sujo: number }
  | { e: readonly Condicao[] }
  | { ou: readonly Condicao[] }
  | { nao: Condicao };

export interface Opcao {
  /** Vira a marca `escolheu:<id>`. */
  id: string;
  texto: string;
  faz?: readonly Efeito[];
}

export type Efeito =
  /** Fala de quem está ali do lado. */
  | { diz: string; fala: string }
  /** Mensagem no celular. */
  | { de: string; recado: string }
  /** Pergunta com respostas prontas. Sem resposta em `prazo` segundos, vale `senao` (ou nada). */
  | { pergunta: string; de: string; opcoes: readonly Opcao[]; prazo?: number; senao?: string }
  | { cena: string }
  /** O que fica marcado no mapa do celular; vazio tira a marca. O relógio de `atrasou` recomeça aqui. */
  | { destino: string | readonly string[] }
  /** O lugar `troca` passa a ser onde é o `por`: mudou o endereço, e tudo que dependia dele muda junto. */
  | { troca: string; por: string }
  | { marca: string; soma?: number }
  /** A pessoa espera na calçada do lugar e entra sozinha quando o carro para por perto. */
  | { espera: string; em: string; com?: readonly string[] }
  /** Quem está no carro desce assim que ele parar perto do lugar. */
  | { desce: string; em: string }
  | { some: string }
  | { poe: string }
  | { tira: string }
  /** Tira um tanto de uma coisa, de 0 a 1. */
  | { gasta: string; quanto: number }
  | { humor: string; soma: number }
  | { relacao: string; soma: number }
  /** Reais: positivo entra, negativo sai. */
  | { dinheiro: number; por: string }
  | { paga: 'corrida'; de: string }
  /** Litros com que o tanque fica. */
  | { tanque: number }
  /** Deixa no tanque só o que dá para chegar ao lugar, com esta folga (1 é a conta certa). */
  | { tanquePara: string; folga: number }
  /** Pressão em relação à recomendada: 1 é certo. */
  | { pneu: RodaNome | 'todos'; em: number }
  | { peso: number }
  | { sujeira: number }
  | { poeCarro: string; em: string }
  | { tiraCarro: string }
  | { julga: readonly { quando?: Condicao; faz: readonly Efeito[] }[] }
  | { fim: string };

export interface Acontecimento {
  quando: Condicao;
  faz: readonly Efeito[];
  /** Pode acontecer de novo depois destes segundos. Sem isto, uma vez por cena. */
  repete?: number;
}

export interface Cena {
  /** O que o celular mostra enquanto ela dura: o assunto, não as instruções. */
  assunto: string;
  /** Feito ao entrar na cena. */
  entra?: readonly Efeito[];
  acontece: readonly Acontecimento[];
}

export type TipoCoisa = 'ovos' | 'bolo' | 'panela' | 'louca' | 'farinha' | 'planta' | 'aquario' | 'gaita' | 'pinhao' | 'televisao' | 'documento' | 'compras' | 'maionese' | 'marmita';

export type Temperamento = 'apressado' | 'medroso' | 'falante' | 'sonolento' | 'desconfiado' | 'enjoado' | 'entendido' | 'calado' | 'gente-boa';

export interface PessoaDaMissao {
  /** Id do elenco, ou os dados de alguém que só existe nesta missão. */
  nome?: string;
  temperamento?: Temperamento;
  /** Humor em que chega, de 0 a 1. Sem isto, 0,8. */
  humor?: number;
  /** Fala enquanto anda, conforme o temperamento. */
  puxaAssunto?: boolean;
}

export interface CarroDaMissao {
  dono: string;
  /** Id da garagem; sem isto, o carro do jogador. */
  modelo?: string;
  cor?: string;
  /** Metros à frente (e à esquerda) do lugar em que ele fica e giro em relação à mão da rua. */
  desvio?: readonly [frente: number, esquerda: number, giro?: number];
}

export interface Final {
  titulo: string;
  texto: string;
  /** 0 deu ruim, 1 passou, 2 bom, 3 caprichado. */
  nota: 0 | 1 | 2 | 3;
  dinheiro?: number;
  relacao?: Readonly<Record<string, number>>;
  /** Marca que fica para as próximas missões. */
  lembra?: string;
}

export interface Missao {
  id: string;
  nome: string;
  /** Quem pede. */
  de: string;
  /** A mensagem que chega no celular. */
  convite: string;
  /** 1 a 5. */
  dificuldade: 1 | 2 | 3 | 4 | 5;
  /** O que precisa ter acontecido antes. */
  pede?: {
    feitas?: readonly string[];
    marca?: string;
    relacao?: Readonly<Record<string, number>>;
    /** Só nestes dias da semana: 0 é segunda e 6 é domingo. */
    dias?: readonly number[];
    /** Quantos turnos ele já fez no Panela Torta. */
    turnos?: number;
  };
  lugares: Readonly<Record<string, RegraLugar>>;
  coisas?: Readonly<Record<string, TipoCoisa>>;
  /** Gente do elenco (o id é o dela) ou que só existe nesta missão. */
  pessoas?: Readonly<Record<string, PessoaDaMissao>>;
  carros?: Readonly<Record<string, CarroDaMissao>>;
  cenas: Readonly<Record<string, Cena>>;
  comeca: string;
  sempre?: readonly Acontecimento[];
  finais: Readonly<Record<string, Final>>;
  /** Preço combinado de uma corrida, em reais. */
  tarifa?: number;
  /** Sorteio dos lugares; sem isto, sai do id. */
  semente?: number;
}

/** O que a história lê do mundo a cada passo. Quem preenche é a ligação com o jogo. */
export interface Leitura {
  dt: number;
  x: number;
  y: number;
  z: number;
  rumo: number;
  /** Para a frente, em m/s. */
  velocidade: number;
  acelerador: number;
  marcha: string;
  freioMao: boolean;
  /** Batidas desde que o mundo começou e a velocidade da última, em m/s. */
  toques: number;
  pancada: number;
  /** Solavanco para cima e para baixo, em m/s², sem a gravidade. */
  pulo: number;
  /** Onde o jogador está, quando fora do carro. */
  pe: { x: number; z: number } | null;
  /** Id do carro que ele dirige ou dirigiu por último. `meu` é o do personagem. */
  carro: string;
  /** Onde estão os carros da missão. */
  carros: Readonly<Record<string, { x: number; z: number; rumo: number }>>;
  /** Litros no tanque do carro em uso. */
  tanque: number;
  /** Pressão de cada pneu do carro em uso, em relação à recomendada. */
  pressao: readonly [number, number, number, number];
  /** Gente que ainda está passando pela porta do carro: só vai a bordo quando sentar. */
  passando?: readonly string[];
}

/** O que a história pede ao mundo. Tudo que é estado contínuo (gente na calçada, destino) o mundo lê do motor. */
export interface MundoDaHistoria {
  /** Libras em relação à pressão certa, num pneu do carro do personagem. */
  porPressao(roda: RodaNome | 'todos', relacao: number): void;
  /** Litros no tanque do carro do personagem. */
  porTanque(litros: number): void;
  /** O mesmo, com a conta feita em metros: só o que dá para andar isso. */
  porTanquePara(metros: number): void;
  /** Quilos a mais no carro. */
  porPeso(kg: number): void;
  porCarro(id: string, carro: CarroDaMissao, onde: { x: number; z: number; rumo: number }): void;
  tirarCarro(id: string): void;
}

/** Mundo que aceita tudo e não faz nada, para testes e para peças que ainda não existem. */
export const MUNDO_VAZIO: MundoDaHistoria = { porPressao: () => undefined, porPeso: () => undefined, porTanque: () => undefined, porTanquePara: () => undefined, porCarro: () => undefined, tirarCarro: () => undefined };
