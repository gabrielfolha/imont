import type { FichaCarro } from '../src/carros';
import type { CarroDaRua } from '../src/fisica/frota';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import type { Palco } from '../src/jogo/palco';
import { Partida } from '../src/jogo/partida';
import { TURNOS, type TurnoEscalado } from '../src/jogo/turno/escala';
import { NO_QUADRO, PORTA_DA_CASA } from '../src/jogo/turno/lugar';
import { Plantao } from '../src/jogo/turno/plantao';
import { Sitio, noDesenho } from '../src/jogo/turno/sitio';
import { type Fato, type Fechamento, Turno } from '../src/jogo/turno/turno';
import { centrado } from '../src/lugares/restaurante/vagas';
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
export function assentado(lugar: Lugar3D): Sitio<Mapa> {
  const { mapa } = noDesenho();
  const pecas = mapa.pecas.map(({ pedaco, lugar: l }) => {
    const [x, y, z] = levar(lugar, [l.x, l.y, l.z]);
    return { pedaco, lugar: { x, y, z, rumo: l.rumo + lugar.rumo } };
  });
  return new Sitio(new Mapa('restaurante', 'Panela Torta', pecas, mapa.fechos.map((o) => levarObjeto(lugar, o))), lugar);
}

/** O mundo antes de qualquer turno: o restaurante neste lugar, e ele a pé, com o carro dele parado em `meu`. */
export async function semTurno(garagem: readonly FichaCarro[], sitio: Sitio<Mapa>, meu: Pose): Promise<Partida> {
  const ficha = garagem[0]!;
  const lugar = sitio.levar(centrado({ ...meu, largura: 2.4, comprimento: 4.8 }, ficha));
  const missao = { id: 'rua', nome: '', instrucao: '', entrada: 'livre', referencia: '', inicio: lugar, vaga: sitio.area({ x0: -5, x1: 5, z0: -6, z1: 0 }), rumo: 0, guia: null, tempoBom: 0, manobrasBoas: 99 } as const;
  const palco: Palco = { mapa: sitio.mapa, missoes: [missao], soltos: [], aPe: sitio.levar(NO_QUADRO) };
  return new Partida(await jolt(), ficha, { ...AJUSTES_PADRAO }, 'automatico', undefined, palco);
}

/** Ninguém vem vindo, vai saindo nem está acertando as contas: dá para o relógio pular. */
export function nadaAnda(plantao: Pick<Plantao, 'turno' | 'carro'>): boolean {
  const { turno: t } = plantao;
  return !t.porVir.length && !t.visitas.some((v) => v.fase === 'chegando' || v.fase === 'acertando' || (v.fase === 'foi' && plantao.carro(v.carro)));
}

/** Um turno no mundo dele, sem tela nem gente, com o manobrista a pé, e tudo que ele contou. Com `em`, começa num mundo que já está andando. */
export async function abrir(escala: TurnoEscalado, garagem: readonly FichaCarro[], sitio?: Sitio, em?: Partida) {
  const jaLa = em?.frota.carros.map((c) => sitio!.poseDe(c));
  const plantao = new Plantao(new Turno(escala, garagem, sitio, jaLa));
  const { turno: t } = plantao;
  const p = em ?? new Partida(await jolt(), t.daCasa.ficha, { ...AJUSTES_PADRAO }, 'automatico', undefined, plantao.palco);
  const fatos: Fato[] = [];
  const fim: Fechamento[] = [];
  /** Quem pediu a conta, quem apareceu na porta e quem achou a faixa cheia, na ordem. */
  const [contas, pedidos, lotou]: [string[], string[], string[]] = [[], [], []];
  const buzinas: { id: string; bravo: boolean }[] = [];
  const piscaram: string[] = [];
  const pagos: number[] = [];
  let olhando = false;
  plantao.plateia = {
    aoAcontecer: (f) => fatos.push(f), aoAcabar: (f) => fim.push(f), aoPedir: (v) => (v.fase === 'conta' ? contas : pedidos).push(v.id),
    aoLotar: (v) => lotou.push(v.id), aoBuzinar: (c, bravo) => buzinas.push({ id: plantao.de(c)!.id, bravo }), aoGanhar: (v) => pagos.push(v), aoDestravar: (c) => piscaram.push(plantao.de(c)!.id),
  };
  if (em) plantao.abrir(p);
  else plantao.comecar(p);
  const pe = (onde: Pose) => t.sitio.levar(onde);
  const esperar = (segundos: number, pes: Pose | null = p.dirigindo ? null : PORTA_DA_CASA, ate: () => boolean = () => false): number => {
    let s = 0;
    for (; s < segundos && !ate(); s += 1 / 60) {
      p.avancar(1 / 60, () => MAO);
      plantao.avancar(1 / 60, pes && pe(pes), () => olhando);
    }
    return s;
  };
  /** O mesmo, com o relógio do turno correndo de segundo em segundo enquanto não há cliente ao volante. */
  const passar = (segundos: number, ate: () => boolean = () => false): number => {
    let s = 0;
    while (s < segundos && !ate()) {
      if (nadaAnda(plantao)) t.passo(p, 1), (s += 1);
      s += esperar(1 / 60);
    }
    return s;
  };
  return {
    plantao, p, t, fatos, fim, contas, pedidos, lotou, buzinas, piscaram, pagos, passar,
    olhar: (sim: boolean) => (olhando = sim),
    /** Passa o tempo com ele a pé em `pes`, ou sem mexer em nada no carro, até `ate` ou acabarem os segundos. Devolve quantos passaram. */
    esperar,
    /** O cliente chega dirigindo e larga a chave. */
    chave(id: string): void {
      const v = t.visita(id);
      passar(400, () => v.chaveNaCasa);
      if (!v.chaveNaCasa) throw new Error(`a chave de ${id} não veio: ficou ${v.fase}`);
    },
    /** Entra no carro, se nada barra. */
    entrar(id: string): CarroDaRua {
      const c = plantao.carro(t.carro(id))!;
      const nao = plantao.barra(c);
      if (nao) throw new Error(nao);
      p.assumir(c);
      // o turno só sabe que ele sentou no passo seguinte
      p.avancar(1 / 60, () => MAO);
      return c;
    },
    /** Dirige pelo caminho do planejador, com os comandos do jogador, puxa o freio de mão e desce. */
    dirigir(trechos: Trecho[]): void {
      const c = plantao.de(p.dele)!;
      const piloto = motorista(t, c, trechos, DT);
      for (let i = 0; i * DT < 500 && !piloto.pronto; i++) {
        p.avancar(DT, () => ({ ...NADA, ...piloto.comando(p) }));
        // a rua não para enquanto ele dirige: quem recebeu o carro antes já foi embora
        if (i % 4 === 0) plantao.avancar(4 * DT, null, () => olhando);
      }
      if (!piloto.pronto) throw new Error('o carro não chegou');
      esperar(0.3);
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
