import type { CarroDaRua } from '../fisica/frota';
import { andar, hora, horarioDe, RITMO } from '../historia/dia';
import type { Historia } from '../historia/ligacao';
import type { Condicao } from '../historia/tipos';
import { segundosDeCarro } from '../jogo/falta';
import type { Pose } from '../mapa/vaga';
import { type Forma2, noAndar } from '../pessoas/mente/plano';
import { calcadaPerto, vagaPerto } from './destino';
import type { JogoReal } from './jogo-real';

/** Com o carro dele mais longe que isto do destino, quem está a pé pode pedir que vá junto. */
const LONGE = 60;
/** O que se procura em volta do destino, em metros. */
const EM_VOLTA = 180;
/** Depois desta hora do turno o patrão repara no atraso, em minutos. */
const TOLERA = 10;

export interface Destino {
  x: number;
  z: number;
  nome: string;
}

/** Por que ainda não foi: um aviso que se pode aceitar, ou um motivo para não ir agora. */
export interface Impede {
  texto: string;
  podeSeguir: boolean;
}

const nao = (texto: string): Impede => ({ texto, podeSeguir: false });

/** Quantas vezes o combinado tolera o tempo previsto, em qualquer parte desta condição. */
const atrasos = (c: Condicao): number[] => ('atrasou' in c ? [c.atrasou] : 'e' in c ? c.e.flatMap(atrasos) : 'ou' in c ? c.ou.flatMap(atrasos) : []);

/** Tudo em que não se pode parar em cima, menos o carro que vai ser levado. */
export function coisasEmVolta(jogo: JogoReal, { x, z }: { x: number; z: number }, levado: CarroDaRua | null): Forma2[] {
  const { cidade, passeio, vida, soltas, casa, lote, junto } = jogo;
  const perto = (o: { x: number; z: number }) => Math.hypot(o.x - x, o.z - z) < EM_VOLTA;
  const emPe: Forma2[] = [];
  for (const s of cidade.emPe()) if (perto(s)) emPe.push({ tipo: 'circulo', x: s.x, z: s.z, r: s.nome === 'poste' || s.nome === 'placa' ? 0.2 : 0.5 });
  return [
    ...emPe,
    ...cidade.paradosPerto(x, z, EM_VOLTA).map(noAndar),
    ...passeio.frota.carros.filter((c) => c !== levado).map(({ objeto }) => noAndar(objeto)),
    ...(vida?.rodando ?? []).filter(perto).map((p): Forma2 => ({ tipo: 'caixa', x: p.x, z: p.z, rumo: p.rumo, hx: 1, hz: 2.6 })),
    ...(vida?.gente.multidao.pessoas ?? []).filter(perto).map((p): Forma2 => ({ tipo: 'circulo', x: p.x, z: p.z, r: 0.35 })),
    ...(vida?.fixos ?? []),
    ...(junto?.formas ?? []),
    ...(lote?.estorvos ?? []),
    ...(casa?.casa.estorvos ?? []),
    ...soltas.caidos,
  ];
}

/** "Ir agora": escurece, leva o carro ou quem anda até o destino, passa o tempo da viagem e clareia com a cidade pronta. */
export class IrAgora {
  indo = false;

  constructor(private readonly jogo: JogoReal, private readonly historia: Historia) {}

  /** A pé, com o carro dele longe de lá. */
  ofereceCarro(d: Destino): boolean {
    const { meu } = this.historia.parados;
    return this.jogo.aPe.fora && Math.hypot(meu.x - d.x, meu.z - d.z) > LONGE;
  }

  private bloqueio(): Impede | null {
    const { motor } = this.historia;
    const { aPe: { quem }, expediente } = this.jogo;
    if (expediente || motor.caderno.dia.turno === 'dentro') return nao('O turno está correndo. Termine antes de sair do restaurante.');
    if (quem.modo !== 'aPe' && quem.modo !== 'dentro') return nao('Espere ele acabar de entrar ou sair do carro.');
    if (Object.values(motor.ativa?.pessoas ?? {}).some((p) => p.onde === 'vindo')) return nao('Espere quem está vindo entrar no carro.');
    return null;
  }

  /** Quanto o relógio anda, em segundos de quem joga: no dia passam os minutos que o mapa mostra, e não os de dirigir até lá. */
  private segundos(d: Destino): number {
    return segundosDeCarro(this.historia.guia.caminho(this.historia.aqui, d)) / 60 / RITMO.rua;
  }

  /** O que a viagem estragaria: chegar atrasado no trabalho ou no que foi combinado. */
  private custo(segundos: number): string | null {
    // em sala o dia dele não anda
    if (this.jogo.junto) return null;
    const { motor } = this.historia;
    const { dia } = motor.caderno;
    const { turno } = horarioDe(dia.n);
    const depois = { ...dia, avisos: [...dia.avisos] };
    andar(depois, segundos);
    if (turno && dia.turno === 'antes' && dia.minuto <= turno.entra + TOLERA && depois.minuto > turno.entra + TOLERA) return `Vai chegar lá às ${hora(depois.minuto)}, atrasado para o turno.`;
    const a = motor.ativa;
    if (!a?.destinos.length) return null;
    const passa = (motor.atual?.cenas[a.cena]?.acontece ?? []).flatMap((x) => (x.quando ? atrasos(x.quando) : [])).some((k) => a.desde <= a.previsto * k + 20 && a.desde + segundos > a.previsto * k + 20);
    return passa ? 'Com o tempo dessa viagem, o combinado vai atrasar.' : null;
  }

  /** Vai, se puder. `sabendo`: já leu o aviso e quer ir assim mesmo. Nulo: foi. */
  pedir(d: Destino, trazer: boolean, sabendo: boolean, chegou: () => void): Impede | null {
    if (this.indo) return nao('Já está indo.');
    const barrado = this.bloqueio();
    if (barrado) return barrado;
    const segundos = this.segundos(d);
    const custo = sabendo ? null : this.custo(segundos);
    if (custo) return { texto: custo, podeSeguir: true };
    this.indo = true;
    void this.ir(d, trazer && this.ofereceCarro(d), segundos, chegou).catch((erro) => console.error('Não deu para ir', erro)).finally(() => (this.indo = false));
    return null;
  }

  private async ir(d: Destino, trazer: boolean, segundos: number, chegou: () => void): Promise<void> {
    // o mapa sai da frente antes: fechá-lo solta o jogo, e a viagem o para de novo
    await null;
    const { jogo, historia } = this;
    let foi = false;
    await jogo.viajar(`Indo para ${d.nome}`, async () => {
      // o carro que fica para trás é lembrado onde está, antes de o chão dele sair
      historia.parados.conferir();
      jogo.indoPara = d;
      try {
        await jogo.consulta.garantir(d.x, d.z, EM_VOLTA);
        await jogo.cidade.montar(d.x, d.z);
        foi = jogo.aPe.fora ? this.porDePe(d, trazer) : this.porOCarro(d);
      } finally {
        jogo.indoPara = null;
      }
      if (!foi) return;
      const { motor, rotina, guia } = historia;
      if (!jogo.junto) rotina.passo(segundos);
      if (!jogo.junto && motor.ativa?.destinos.length) motor.ativa.desde += segundos;
      guia.marcar(null);
      historia.saltou();
    });
    if (!foi) return jogo.hud.avisar('Não achei onde parar perto daí', 'ruim', 3);
    chegou();
    jogo.hud.avisar(`Chegou: ${d.nome}`, 'bom', 3);
  }

  private porOCarro(d: Destino): boolean {
    const { jogo } = this;
    const { passeio, entrada, cameras } = jogo;
    const vaga = vagaPerto(jogo.consulta, coisasEmVolta(jogo, d, passeio.dele), passeio.ficha, d);
    if (!vaga || !passeio.colocar(vaga.x, vaga.z, vaga.rumo)) return false;
    passeio.cambio.estacionar();
    if (passeio.cambio.modo === 'manual') entrada.puxarFreio();
    cameras.zerar();
    return true;
  }

  private porDePe(d: Destino, trazer: boolean): boolean {
    const { jogo, historia: { parados } } = this;
    let coisas = coisasEmVolta(jogo, d, trazer ? parados.carro('meu') : null);
    let vaga: Pose | null = null;
    if (trazer) {
      const ficha = parados.carro('meu')?.carro.ficha ?? jogo.passeio.ficha;
      vaga = vagaPerto(jogo.consulta, coisas, ficha, d);
      if (vaga) coisas = [...coisas, { tipo: 'caixa', x: vaga.x, z: vaga.z, rumo: vaga.rumo, hx: ficha.largura / 2, hz: ficha.comprimento / 2 }];
    }
    const pe = calcadaPerto(jogo.consulta, coisas, d);
    if (!pe) return false;
    const y = jogo.passeio.mundo.alturaAbaixo(pe.x, jogo.consulta.altura(pe.x, pe.z) + 1.5, pe.z, 10);
    if (y === null) return false;
    if (vaga) parados.levarMeu(vaga);
    // com o carro ali, ele olha ao longo da calçada: de frente para a porta, a câmera ficaria dentro do carro
    jogo.aPe.comecar(vaga ? { ...pe, rumo: vaga.rumo } : pe, y);
    return true;
  }
}
