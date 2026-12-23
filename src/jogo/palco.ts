import type { FichaCarro } from '../carros';
import { catalogo } from '../garagem/catalogo';
import { mapaDe } from '../lugares/mapas';
import type { V3 } from '../fisica/matematica';
import type { Mundo } from '../fisica/mundo';
import type { Dono } from '../mapa/identidade';
import type { MalhaFaixa } from '../mapa/malha';
import type { Mapa } from '../mapa/mapa';
import { type Missao, criarMissoes } from '../mapa/missoes';
import type { Objeto } from '../mapa/objetos';
import { moradores } from '../mapa/moradores';
import { estacionados } from '../mapa/obstaculos';
import type { Peca } from '../mapa/pedaco';
import type { Piso } from '../mapa/pisos';
import type { Area } from '../mapa/planta';
import type { Pose, Vaga } from '../mapa/vaga';

/*
 * O PALCO é a única porta por onde um lugar entra no jogo. Rua de bairro, restaurante e cidade respondem às mesmas perguntas:
 *
 *   chão      mapa.altura(x, z, y?), rodavel, teto     `y` escolhe o andar
 *   pisos     mapa.piso(x, z)                          atrito e som do pneu
 *   fixos     mapa.fixosPerto(x, z, raio)              em que se bate e que não sai do lugar
 *   soltos    palco.soltos                             carros e o que a missão espalha; no jogo, quem cuida deles é a Frota
 *   vagas     palco.vagas                              onde se para o carro: id, retângulo em qualquer rumo, quem ela prende
 *   minimapa  mapa.plantaPerto(x, z, raio)             o chão visto de cima, em `Area`
 *   blocos    mapa.blocos                              só na cidade: traz e leva o que está em volta de quem joga
 *
 * Regras:
 * 1. Há um mundo só do começo ao fim. Começar um turno ou uma missão muda os `soltos`, as `vagas` e o juiz; nunca o mapa nem a física.
 * 2. Quem usa o mapa não pergunta qual ele é e não percorre a cidade inteira: pede só o que está perto.
 * 3. Um lote (restaurante, casa, autoescola) é um `Pedaco` escrito nas coordenadas dele e assentado na cidade por um `Lugar3D`,
 *    em qualquer rumo. Dentro da área do lote quem responde é ele; fora, a cidade. A cidade abre o buraco no terreno, tira o que
 *    estava ali e encosta a guia rebaixada nas `entradas`. O lote traz malhas, fixos, planta, vagas, pontos e passeios.
 * 4. Vaga, turno, gente e missão de um lote também se escrevem nas coordenadas dele e vão para o mundo por `levarPose` e
 *    `levarObjeto` (src/mapa/pedaco.ts), num ponto só: quem monta o palco. Dali em diante tudo está em coordenadas do mundo.
 * 5. A casa que o jogador escolhe não entra em palco, dado nem relatório: fica só no navegador dele.
 */

/** O lugar inteiro, para quem pergunta. `Mapa` serve para o que cabe na memória; a cidade tem o dela. */
export interface Territorio {
  readonly id: string;
  readonly nome: string;
  /** Ruas e lotes assentados. Na cidade, só os lotes. */
  readonly pecas: readonly Peca[];
  altura(x: number, z: number, y?: number): number;
  /** Onde o pneu pode pisar sem subir em guia. */
  rodavel(x: number, z: number, y?: number): boolean;
  piso(x: number, z: number): Piso;
  /** Altura do teto logo acima de `y`; infinito a céu aberto. */
  teto(x: number, z: number, y: number): number;
  fixosPerto(x: number, z: number, raio: number): readonly Objeto[];
  plantaPerto(x: number, z: number, raio: number): readonly Area[];
  /** O que já está na física desde o começo. Na cidade, só o dos lotes. */
  readonly fixos: readonly Objeto[];
  malhas(): readonly MalhaFaixa[];
  readonly lampadas: readonly V3[];
  readonly blocos?: Blocos;
}

/** O que chega aos pedaços em volta de quem joga. */
export interface Blocos {
  /** Uma vez, com o mundo da partida pronto: daqui em diante o chão e os obstáculos dos blocos entram e saem dele. */
  ligar(mundo: Mundo): void;
  /** Uma vez por quadro, com a posição de quem joga, a pé ou no carro. */
  seguir(x: number, z: number): void;
  /** Pronto quando há chão firme em volta do ponto: antes de pôr alguém lá. */
  esperar(x: number, z: number): Promise<void>;
}

/** Um lugar de parar o carro. `vaga.rumo` é para onde fica o bico de quem entra de ré. */
export interface VagaDoPalco {
  id: string;
  vaga: Vaga;
  /** Vagas cuja saída passa por esta. */
  prende: readonly string[];
  /** Baliza, em vez de vaga de frente para o corredor. */
  paralela?: boolean;
}

/** Onde se joga: o lugar, o que está solto nele, onde se para e as missões que começam ali. */
export interface Palco {
  /** Vira `Territorio` assim que a tela (cenário, câmera, minimapa e gente) também só pedir o que está perto. */
  mapa: Mapa;
  missoes: readonly Missao[];
  /** Carros parados e o que mais a missão espalha pelo mapa. */
  soltos: readonly Objeto[];
  /** De quem é o carro da missão, com a cor e a placa dele. Sem isto, é o do jogador. */
  carro?: { cor: string; placa: string; dono: Dono };
  /** Onde o jogador começa a pé. Sem isto, começa ao volante. */
  aPe?: Pose;
  /** Vagas com nome. Sem nenhuma, para-se onde der. */
  vagas?: readonly VagaDoPalco[];
}

/** A rua de bairro com as três missões de autoescola, na medida do carro. */
export function escola(f: FichaCarro): Palco {
  const mapa = mapaDe('jabuticabas');
  const missoes = criarMissoes(f);
  const ficha = (id: string) => catalogo.find((c) => c.id === id)?.ficha;
  return { mapa, missoes, soltos: [...estacionados(missoes, mapa.altura), ...moradores(mapa.altura, ficha)] };
}
