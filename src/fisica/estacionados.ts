import type { FichaCarro } from '../carros';
import type { Dono } from '../mapa/identidade';
import type { CarroDaRua, NovoCarro, ObjetoCarro, Volta } from './frota';
import { type Quat, type V3, rumoDe } from './matematica';

/** Um carro que o mapa deixa parado na rua. É só dado: vira carro de verdade quando o jogador chega perto. */
export interface Estacionado {
  /** Sempre o mesmo para a mesma vaga: dele saem a placa, o dono e o jeito que o carro foi deixado. */
  id: number;
  /** O chão embaixo do meio do carro. */
  pos: V3;
  rot: Quat;
  ficha: FichaCarro;
  cor: string;
  dono?: Dono;
  /** Como ficaram as rodas da frente, de -1 (direita) a 1 (esquerda). */
  volante?: number;
}

/** Quem põe e tira carros do mundo. */
export interface Garagista {
  chegar(o: ObjetoCarro, novo?: NovoCarro): CarroDaRua;
  tirar(c: CarroDaRua): void;
  /** Todos os que estão na física. */
  readonly frota: { readonly carros: readonly CarroDaRua[] };
  /** O carro em que o jogador está, que nunca some. */
  readonly dele: CarroDaRua | null;
  /** Metros entre este carro e onde o mapa o pôs. */
  andou(c: CarroDaRua): number;
}

/** Este carro está onde o outro ia ficar, a menos de `folga` metros dele. */
export function ocupa({ objeto: { pos }, carro: { ficha } }: CarroDaRua, { x, z, rumo }: { x: number; z: number; rumo: number }, outra: FichaCarro, folga = 0.2): boolean {
  const [dx, dz, s, c] = [pos[0] - x, pos[2] - z, Math.sin(rumo), Math.cos(rumo)];
  return Math.abs(dx * s + dz * c) < (ficha.comprimento + outra.comprimento) / 2 + folga && Math.abs(dx * c - dz * s) < (ficha.largura + outra.largura) / 2 + folga;
}

interface Presente {
  de: Estacionado;
  carro: CarroDaRua;
  pedais: string;
}

/** A menos disto (m) do jogador o carro existe na física; a mais que `SAI`, volta a ser só dado. */
export const ENTRA = 45;
export const SAI = 65;
/** Carros novos por chamada: chegar à esquina de uma rua cheia não pode engasgar. */
const POR_VEZ = 2;
/** Andou menos que isto (m), está onde o mapa o pôs. */
const NO_LUGAR = 0.03;

/**
 * Os carros parados de um mapa grande. Guarda a lista de cada bloco e mantém na física só os que estão perto do
 * jogador. O que ele empurrou, bateu ou largou fica como ficou, mesmo depois de ir longe e voltar.
 */
export class Estacionados {
  /** Um carro virou de verdade (nulo) ou voltou a ser só desenho de longe, neste lugar. */
  aoVirar: (id: number, onde: { pos: V3; rot: Quat } | null) => void = () => undefined;
  private readonly blocos = new Map<string, readonly Estacionado[]>();
  private readonly presentes = new Map<number, Presente>();
  /** Os que saíram do lugar valem para sempre, com ou sem o bloco de origem por perto. */
  private readonly mexidos = new Map<number, Volta & { de: Estacionado }>();
  /** O dono veio buscar, ou a vaga já era de outro: não estão mais aqui até alguém os devolver. */
  private readonly levados = new Set<number>();

  /** `firme` diz se já há chão na física neste ponto. */
  constructor(private readonly rua: Garagista, private readonly firme: (x: number, z: number) => boolean = () => true) {}

  /** Quantos estão na física agora. */
  get fisicos(): number {
    return this.presentes.size;
  }

  /** O carro de verdade desta vaga, se ele está na física. */
  de(id: number): CarroDaRua | null {
    return this.presentes.get(id)?.carro ?? null;
  }

  /** Alguém tirou este carro do lugar ou mexeu nele, agora ou antes. */
  mexeram(id: number): boolean {
    const p = this.presentes.get(id);
    return this.mexidos.has(id) || (p !== undefined && (p.carro === this.rua.dele || this.mudou(p)));
  }

  /** O dono leva este carro embora. Devolve falso se alguém já mexeu nele. */
  levar(id: number): boolean {
    if (this.mexeram(id)) return false;
    const p = this.presentes.get(id);
    this.levados.add(id);
    this.presentes.delete(id);
    if (p) this.rua.tirar(p.carro);
    this.aoVirar(id, null);
    return true;
  }

  /** O carro levado está de novo na vaga dele. */
  devolver(id: number): void {
    if (!this.levados.delete(id)) return;
    for (const lista of this.blocos.values()) for (const e of lista) if (e.id === id) this.aoVirar(id, e);
  }

  /** Chegou um bloco. O chão dele já precisa estar na física. */
  por(chave: string, carros: readonly Estacionado[]): void {
    this.blocos.set(chave, carros);
    for (const { id } of carros) {
      const m = this.mexidos.get(id);
      if (this.presentes.has(id) || this.levados.has(id)) this.aoVirar(id, null);
      else if (m) this.aoVirar(id, m.estado);
    }
  }

  /** O bloco vai embora. Precisa vir antes de tirar o chão dele. */
  tirar(chave: string): void {
    const saem = this.blocos.get(chave);
    this.blocos.delete(chave);
    for (const { id } of saem ?? []) {
      const p = this.presentes.get(id);
      if (p && p.carro !== this.rua.dele && !this.mudou(p)) this.recolher(p);
    }
  }

  /** Uma vez por quadro, com o lugar do jogador. */
  seguir(x: number, z: number): void {
    for (const p of this.presentes.values()) {
      const { carro } = p;
      if (carro === this.rua.dele) continue;
      const [cx, , cz] = carro.objeto.pos;
      // rolando ladeira abaixo ele ainda é problema de alguém, enquanto houver chão
      if (!this.firme(cx, cz) || (carro.carro.dormindo && Math.hypot(cx - x, cz - z) > SAI)) this.recolher(p);
    }
    const perto: { d: number; de: Estacionado }[] = [];
    const olhar = (de: Estacionado, [cx, , cz]: V3) => {
      const d = Math.hypot(cx - x, cz - z);
      if (d < ENTRA && !this.presentes.has(de.id) && this.firme(cx, cz)) perto.push({ d, de });
    };
    for (const lista of this.blocos.values()) for (const e of lista) if (!this.mexidos.has(e.id) && !this.levados.has(e.id)) olhar(e, e.pos);
    for (const m of this.mexidos.values()) olhar(m.de, m.estado.pos);
    perto.sort((a, b) => a.d - b.d);
    for (const { de } of perto.slice(0, POR_VEZ)) this.trazer(de);
  }

  /** Já há outro carro nesta vaga: o do jogador, que voltou para onde o deixou numa cidade de vagas sorteadas de novo. */
  private tomada({ pos: [x, y, z], rot, ficha }: Estacionado): boolean {
    const aqui = { x, z, rumo: rumoDe(rot) };
    return this.rua.frota.carros.some((c) => Math.abs(c.objeto.pos[1] - y) < 2 && ocupa(c, aqui, ficha, 0));
  }

  private trazer(de: Estacionado): void {
    const { id, ficha, cor, dono, pos, rot, volante } = de;
    const volta = this.mexidos.get(id);
    if (!volta && this.tomada(de)) {
      this.levados.add(id);
      return this.aoVirar(id, null);
    }
    const objeto: ObjetoCarro = { nome: 'carro', forma: { tipo: 'carro', ficha, cor, ...(dono && { dono }) }, pos: volta?.estado.pos ?? pos, rot: volta?.estado.rot ?? rot };
    const carro = this.rua.chegar(objeto, { documento: id, ...(volante && { volante }), ...(volta && { volta }) });
    this.presentes.set(id, { de, carro, pedais: jeito(carro) });
    this.aoVirar(id, null);
  }

  /** Alguém mexeu neste carro, agora ou antes. */
  private mudou({ de, carro, pedais }: Presente): boolean {
    return this.mexidos.has(de.id) || carro.batidas.length > 0 || this.rua.andou(carro) > NO_LUGAR || jeito(carro) !== pedais;
  }

  private recolher(p: Presente): void {
    const { de, carro } = p;
    if (this.mudou(p)) {
      const estado = { ...carro.carro.guardar(), vel: [0, 0, 0] as V3, ang: [0, 0, 0] as V3, dormindo: true };
      this.mexidos.set(de.id, { de, estado, batidas: structuredClone(carro.batidas), posto: de.pos });
    }
    this.presentes.delete(de.id);
    this.rua.tirar(carro);
    this.aoVirar(de.id, this.mexidos.get(de.id)?.estado ?? de);
  }
}

/** Freio de mão, marcha, volante e retrovisores, para saber se alguém mexeu. */
const jeito = ({ carro: { pedais: p, espelhos } }: CarroDaRua): string => `${p.freioMao} ${p.marcha} ${p.volante.toFixed(3)} ${espelhos.join()}`;
