import { rumoDe } from '../src/fisica/matematica';
import { levar } from '../src/mapa/pedaco';
import type { Objeto } from '../src/mapa/objetos';
import type { Pose } from '../src/mapa/vaga';
import type { JogoReal } from '../src/real/jogo-real';
import { Andador, type Calcada } from './andador';
import { DiarioDeRua } from './diario-de-rua';
import { Motorista, type Rua, type Vivo, vagasPerto } from './motorista';

/*
 * Quem joga o dia inteiro no lugar de uma pessoa: dirige e anda pela cidade aberta no navegador, com os comandos do jogador.
 * As ferramentas empacotam este arquivo e o levam para dentro da página (ferramentas/roteiros-dia.mjs).
 */

/** Quadro do relógio apressado, em segundos. */
const QUADRO = 1 / 60;

/** Um carro como três discos, do para-choque de trás ao da frente. */
const discos = (x: number, z: number, rumo: number, v: number, comprimento: number, largura: number, mais: Partial<Vivo>): Vivo[] => {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  return [-0.34, 0, 0.34].map((k) => ({ x: x + s * comprimento * k, z: z + c * comprimento * k, vx: s * v, vz: c * v, raio: largura / 2 + 0.05, ...mais }));
};

function vivosDe({ vida, passeio, aPe }: JogoReal): Vivo[] {
  const doTransito = vida?.transito.motoristas.filter((m) => vida.transito.naRua(m)).flatMap((m) => discos(m.pose.x, m.pose.z, m.pose.rumo, m.v, m.veiculo.comprimento, m.veiculo.largura, { rumo: m.pose.rumo })) ?? [];
  const gente = vida?.gente.multidao.pessoas.filter((p) => p.guia === 'mente' || p.guia === 'cena').map(({ x, z, vx, vz, raio }) => ({ x, z, vx, vz, raio })) ?? [];
  const parados = passeio.frota.carros.filter((c) => c !== passeio.dele).flatMap(({ carro: { ficha, velocidade }, objeto: { pos, rot } }) => discos(pos[0], pos[2], rumoDe(rot), Math.abs(velocidade) < 0.1 ? 0 : velocidade, ficha.comprimento, ficha.largura, { daGuia: true }));
  // a própria pessoa não está no caminho de si mesma
  return [...doTransito, ...gente.filter((p) => !aPe.fora || Math.hypot(p.x - aPe.quem.x, p.z - aPe.quem.z) > 0.05), ...parados];
}

function ruaDe(jogo: JogoReal): Rua {
  // um quadro responde a mesma coisa para todas as perguntas dele
  let [tempo, guardados]: [number, Vivo[]] = [-1, []];
  return {
    passeio: jogo.passeio, cidade: jogo.historia!.cidade, consulta: jogo.consulta,
    vivos() {
      if (jogo.passeio.tempo - tempo > QUADRO || jogo.passeio.tempo < tempo) [tempo, guardados] = [jogo.passeio.tempo, vivosDe(jogo)];
      return guardados;
    },
    fechados() {
      const { vida } = jogo;
      if (!vida) return [];
      const { farois, postes } = vida.rede;
      return postes.flatMap((p) => (p.grupo && farois.get(p.cruzamento)?.cor(p.grupo, vida.transito.tempo) !== 'verde' ? [{ x: (p.direita[0] + p.esquerda[0]) / 2, z: (p.direita[1] + p.esquerda[1]) / 2, rumo: p.rumo }] : []));
    },
  };
}

/** Vai de carro até perto deste ponto, encosta e puxa o freio de mão. `aoMenos` é a que distância dele parar, no mínimo. */
export function dirigir(jogo: JogoReal, destino: { x: number; z: number }, aoMenos = 0): Motorista & { diario: DiarioDeRua } {
  const m = new Motorista(ruaDe(jogo), destino, aoMenos);
  const diario = new DiarioDeRua(jogo, m);
  jogo.entrada.imposto = () => {
    diario.olhar();
    return m.comando();
  };
  return Object.assign(m, { diario });
}

/** A vaga em que ele pararia para ir a este ponto. */
export const vagaPara = (jogo: JogoReal, destino: { x: number; z: number }, aoMenos = 0): Pose | undefined => vagasPerto(jogo.historia!.cidade, destino, aoMenos)[0];

/** Anda até este ponto. Quem manda nas teclas é ele até `largar`. */
export function andar(jogo: JogoReal, alvo: { x: number; z: number }): Andador {
  const { quem, camera } = jogo.aPe;
  const rua: Calcada = {
    get aqui() {
      return { x: quem.x, z: quem.z, rapidez: quem.rapidez };
    },
    parados: () => jogo.passeio.frota.carros.map((c): Objeto => c.objeto),
    vivos: () => vivosDe(jogo),
    pisavel: (x, z) => jogo.consulta.piso(x, z) !== 'grama',
    altura: (x, z) => jogo.consulta.altura(x, z),
    ficha: jogo.passeio.ficha,
  };
  const a = new Andador(rua, alvo);
  let tempo = jogo.passeio.tempo;
  jogo.entrada.andar = () => {
    const c = a.comando(Math.min(0.1, jogo.passeio.tempo - tempo));
    tempo = jogo.passeio.tempo;
    camera.rumo = a.rumo;
    return c;
  };
  return a;
}

/**
 * Anda em linha reta por estes pontos do lote da casa do personagem, e abre com a tecla o que estiver fechado na frente.
 * No último, para e olha para `olhar`.
 */
export function andarEmCasa(jogo: JogoReal, pontos: readonly (readonly [u: number, v: number])[], olhar: readonly [u: number, v: number]): { falta: number; metros: number } {
  const { aPe: { quem, camera }, passeio } = jogo;
  const { casa } = jogo;
  const { lugar } = casa!.casa;
  const ate = ([u, v]: readonly [number, number]) => {
    const [x, , z] = levar(lugar, [u, 0, v]);
    return { longe: Math.hypot(x - quem.x, z - quem.z), rumo: Math.atan2(x - quem.x, z - quem.z) };
  };
  const conta = { falta: Infinity, metros: 0 };
  let [k, tempo] = [0, passeio.tempo];
  jogo.entrada.andar = () => {
    conta.metros += quem.rapidez * Math.min(0.1, passeio.tempo - tempo);
    tempo = passeio.tempo;
    if (k < pontos.length && ate(pontos[k]!).longe < 0.22) k++;
    const chegou = k === pontos.length;
    const { longe, rumo } = ate(chegou ? olhar : pontos[k]!);
    conta.falta = chegou ? 0 : longe;
    camera.rumo = rumo;
    if (casa!.dica?.startsWith('abrir')) casa!.agir();
    return { frente: chegou ? 0 : 1, lado: 0, correr: false };
  };
  return conta;
}

/** As teclas e o volante voltam para o jogador. */
export function largar(jogo: JogoReal): void {
  jogo.entrada.imposto = null;
  delete (jogo.entrada as Partial<JogoReal['entrada']>).andar;
}

/** Passa até tantos segundos do jogo de uma vez, sem desenhar. Para antes quando `fim` vale ou se a rua da frente ainda não chegou. */
export function passar(jogo: JogoReal, segundos: number, fim: () => boolean, semChao: () => boolean = () => false): boolean {
  for (let t = 0; t < segundos && !fim() && !semChao(); t += QUADRO) jogo.quadro(QUADRO, false);
  return fim();
}
