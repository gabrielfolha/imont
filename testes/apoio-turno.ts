import type { FichaCarro } from '../src/carros';
import type { CarroDaRua } from '../src/fisica/frota';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Partida } from '../src/jogo/partida';
import { TURNOS, type TurnoEscalado } from '../src/jogo/turno/escala';
import { NO_QUADRO, PORTA_DA_CASA } from '../src/jogo/turno/lugar';
import { Plantao } from '../src/jogo/turno/plantao';
import { Sitio, noDesenho } from '../src/jogo/turno/sitio';
import { type Fato, type Fechamento, Turno } from '../src/jogo/turno/turno';
import { Mapa } from '../src/mapa/mapa';
import { type Lugar3D, levar, levarObjeto } from '../src/mapa/pedaco';
import { assentar } from '../src/mapa/objetos';
import type { Pose } from '../src/mapa/vaga';
import type { Trecho } from '../src/planejador/plano';
import { DT, NADA, jolt } from './apoio';
import { motorista } from './rota-turno';

export const escalaDe = (id: string): TurnoEscalado => TURNOS.find((t) => t.id === id)!;
export const MAO = { ...NADA, freioMao: 1 };

/** O restaurante e a rua da frente assentados noutro ponto do mundo, em qualquer rumo e altura. */
export function assentado(lugar: Lugar3D): Sitio {
  const { mapa } = noDesenho();
  const pecas = mapa.pecas.map(({ pedaco, lugar: l }) => {
    const [x, y, z] = levar(lugar, [l.x, l.y, l.z]);
    return { pedaco, lugar: { x, y, z, rumo: l.rumo + lugar.rumo } };
  });
  return new Sitio(new Mapa('restaurante', 'Panela Torta', pecas, mapa.fechos.map((o) => levarObjeto(lugar, o))), lugar);
}

/** Um turno no mundo dele, sem tela nem gente, com o manobrista a pé, e tudo que ele contou. */
export async function abrir(escala: TurnoEscalado, garagem: readonly FichaCarro[], sitio?: Sitio) {
  const plantao = new Plantao(new Turno(escala, garagem, sitio));
  const { palco, turno: t } = plantao;
  const p = new Partida(await jolt(), t.cliente.ficha, { ...AJUSTES_PADRAO }, 'automatico', undefined, palco);
  const fatos: Fato[] = [];
  const fim: Fechamento[] = [];
  const pedidos: string[] = [];
  const piscaram: string[] = [];
  const pagos: number[] = [];
  let olhando = false;
  plantao.plateia = {
    aoAcontecer: (f) => fatos.push(f), aoAcabar: (f) => fim.push(f), aoPedir: () => pedidos.push(t.cliente.id),
    aoGanhar: (v) => pagos.push(v), aoDestravar: (c) => piscaram.push(plantao.de(c)!.id),
  };
  plantao.comecar(p);
  const pe = (onde: Pose) => t.sitio.levar(onde);
  return {
    plantao, p, t, fatos, fim, pedidos, piscaram, pagos,
    olhar: (sim: boolean) => (olhando = sim),
    /** Passa o tempo com ele a pé em `pes`, ou sem mexer em nada no carro, até `ate` ou acabarem os segundos. Devolve quantos passaram. */
    esperar(segundos: number, pes: Pose | null = p.dirigindo ? null : PORTA_DA_CASA, ate: () => boolean = () => false): number {
      let s = 0;
      for (; s < segundos && !ate(); s += 1 / 60) {
        p.avancar(1 / 60, () => MAO);
        plantao.avancar(1 / 60, pes && pe(pes), () => olhando);
      }
      return s;
    },
    /** O cliente chega dirigindo e dá a chave, ou ele pega a do quadro. */
    chave(id: string): void {
      const c = t.carro(id);
      if (t.pedido.tipo === 'guardar' && c === t.cliente) this.esperar(30, NO_QUADRO, () => plantao.naMao.has(c));
      else if (!plantao.naMao.has(c)) plantao.pegar(id);
      if (!plantao.naMao.has(c)) throw new Error(`a chave de ${id} não veio`);
    },
    /** Entra no carro, se a chave deixa. */
    entrar(id: string): CarroDaRua {
      const c = plantao.carro(t.carro(id))!;
      const nao = plantao.barra(c);
      if (nao) throw new Error(nao);
      p.assumir(c);
      return c;
    },
    /** Dirige pelo caminho do planejador, com os comandos do jogador, puxa o freio de mão e desce. */
    dirigir(trechos: Trecho[]): void {
      const c = plantao.de(p.dele)!;
      const piloto = motorista(t, c, trechos, DT);
      for (let s = 0; s < 500 && !piloto.pronto; s += DT) p.avancar(DT, () => ({ ...NADA, ...piloto.comando(p) }));
      if (!piloto.pronto) throw new Error('o carro não chegou');
      this.esperar(0.3);
      p.largar();
    },
    /** Leva o carro até lá num instante, para o teste não ter que dirigir. */
    levar(ate: Pose): void {
      const { x, z, rumo, y } = pe(ate);
      const { pos, rot } = assentar(p.ficha, x, z, rumo, (a, b) => t.sitio.mapa.altura(a, b, y));
      p.carro.colocar(pos, rot);
      p.frota.saltar(p.dele);
      // uma acelerada: ele está dirigindo de verdade
      p.avancar(0.05, () => ({ ...NADA, frente: 0.2 }));
      for (let i = 0; i < 60; i++) p.avancar(1 / 60, () => MAO);
    },
  };
}
