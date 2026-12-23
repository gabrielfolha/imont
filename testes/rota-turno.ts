import { geometriaDirecao } from '../src/fisica/direcao';
import type { Comando } from '../src/jogo/cambio';
import type { Partida } from '../src/jogo/partida';
import { type CarroDoTurno, carrosDaRua, comoObjeto } from '../src/jogo/turno/frota';
import { chegada, pelaRampa } from '../src/jogo/turno/lugar';
import { noDesenho } from '../src/jogo/turno/sitio';
import type { Turno } from '../src/jogo/turno/turno';
import { RAMPA } from '../src/lugares/restaurante/medidas';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import type { Pose } from '../src/mapa/vaga';
import { type Trecho, recuar } from '../src/planejador/plano';
import { type Parado, ir, quemMexer } from '../src/planejador/vagas';
import { Piloto, seguir } from './piloto';

/** O que o planejador sabe do turno agora: carros parados, menos o que vai andar. As contas são no desenho do restaurante, onde quer que ele esteja. */
function viagem(t: Turno, c: CarroDoTurno, ate: Pose) {
  const sitio = noDesenho();
  const parados: Parado[] = t.carros.filter((o) => o.pose && o !== c).map((o) => ({ id: o.id, objeto: comoObjeto(o, sitio) }));
  return { mapa: sitio.mapa, ficha: c.ficha, de: c.pose!, ate, por: pelaRampa(c.pose!, ate), parados, soltos: carrosDaRua(t.garagem, sitio), limite: 120_000 };
}

/** A primeira vaga vazia em que dá para entrar, de ré ou de frente, e o caminho até ela. */
function vagaPara(t: Turno, c: CarroDoTurno): { ate: Pose; trechos: Trecho[] } {
  const ocupadas = new Set(t.carros.filter((o) => o.pose).map((o) => t.onde(o)));
  for (const { id, vaga } of VAGAS) {
    if (ocupadas.has(id)) continue;
    const v = centrado(vaga, c.ficha);
    const deFrente = centrado({ ...vaga, rumo: vaga.rumo + Math.PI }, c.ficha);
    for (const ate of [v, deFrente]) {
      const trechos = ir({ ...viagem(t, c, ate), limite: 40_000 });
      if (trechos) return { ate, trechos };
    }
  }
  throw new Error('não coube em vaga nenhuma');
}

export const guardar = (t: Turno, c: CarroDoTurno): Trecho[] => vagaPara(t, c).trechos;

/** Quem está na frente do carro do cliente e precisa sair antes, na ordem. Nulo: não há saída. */
export function naFrente(t: Turno): string[] | null {
  const { cliente } = t;
  const suspeitos = t.carros.filter((o) => o.pose && /^\d+$/.test(t.onde(o)) && vagaDe(t.onde(o)).prende.includes(t.onde(cliente))).map((o) => o.id);
  return quemMexer(viagem(t, cliente, chegada(cliente.ficha, [])), suspeitos)?.mexer ?? null;
}

/** Caminho do carro do cliente até a porta. */
export function trazer(t: Turno): Trecho[] {
  const { cliente } = t;
  const trechos = ir(viagem(t, cliente, chegada(cliente.ficha, [])));
  if (!trechos) throw new Error('não há caminho até a porta');
  return trechos;
}

/**
 * O turno inteiro só no planejador, sem física: cada carro vai para a primeira vaga em que cabe e volta para a porta.
 * Devolve quantas viagens foram, ou estoura dizendo onde não houve saída.
 */
export function provar(t: Turno): number {
  let viagens = 0;
  for (;;) {
    const { pedido, cliente } = t;
    if (pedido.tipo === 'buscar') {
      const mexer = naFrente(t);
      if (!mexer) throw new Error(`${t.escala.id}: ${cliente.dono} não sai da vaga ${t.onde(cliente)}`);
      for (const id of mexer) {
        const c = t.carro(id);
        c.pose = vagaPara(t, c).ate;
        viagens++;
      }
      trazer(t);
    } else cliente.pose = vagaPara(t, cliente).ate;
    viagens++;
    t.resolvido = true;
    if (t.acabou) return viagens;
    t.chamar();
  }
}

/** Alguém que segue o caminho com os comandos do jogador; `pronto` é o carro parado no fim dele. */
export function motorista(t: Turno, c: CarroDoTurno, trechos: readonly Trecho[], dt: number): { readonly pronto: boolean; comando(p: Partida): Comando } {
  const { entreEixos: l } = c.ficha;
  const eixo = recuar(c.pose!, l / 2);
  const naLadeira = (v: { x: number; z: number }) => v.z > RAMPA.z0 - 0.5 && v.x > RAMPA.x1 - 1.5 && v.x < RAMPA.x0 + 2;
  const piloto = new Piloto((x) => seguir(x, eixo, trechos, l, geometriaDirecao(c.ficha).estercoMaximo, naLadeira), dt);
  return {
    get pronto() {
      return piloto.pronto;
    },
    comando(p) {
      return piloto.comando({ ...recuar(t.sitio.poseDe(p.dele), l / 2), velocidade: p.carro.velocidade });
    },
  };
}
