import type { Quat, V3 } from '../fisica/matematica';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { anguloEntre } from '../transito/linha';
import type { Motorista } from '../transito/motorista';
import type { Transito } from '../transito/transito';
import { type CarroContado, NA_PESSOA, NO_CARRO, type PessoaContada, escreverCarros, escreverGente, escreverVagas } from './remessa';

/** De quanto em quanto tempo se conta a rua a cada amigo, em segundos: os carros, a gente e as vagas vazias. */
const CONTA = { carros: 0.25, gente: 0.36, vagas: 2.5 } as const;
/** Quem está parado e sem novidade vai só de vez em quando. */
const QUIETO = 1;
/** Até que distância do amigo se conta um carro, uma pessoa e uma vaga, em metros; `sai` é quando deixa de ser contado. */
const LONGE = { carros: 185, gente: 74, vagas: 150, sai: 8 } as const;
/** Um amigo a mais que isto daqui não vê nada desta rua. */
export const NAO_VE = 340;
/** Pulou mais que isto entre uma conta e outra, em metros: é outra viagem, e tem outro número. */
const PULOU = 14;
/** Um pacote pode se perder: quem saiu da rua é contado tantas vezes. */
const DESPEDIDAS = 3;

/** O que a rua daqui mostra a quem a conta aos outros. */
export interface RuaDaqui {
  transito: Transito;
  /** Quem anda na rua por conta daqui, com o número de cada um na lista de todos. */
  pessoas(): Iterable<{ cara: number; p: Pessoa }>;
  /** O chão embaixo do meio de um carro e o giro dele. */
  onde(m: Motorista): { pos: V3; rot: Quat };
  /** Onde fica cada vaga de que um carro do mapa foi embora. */
  vazias(): Iterable<{ id: number; x: number; z: number }>;
}

interface Conhecido {
  id: number;
  x: number;
  z: number;
  conta: number;
}

/** O que um amigo já sabe da rua daqui. */
class Destino {
  readonly em = { carros: 0, gente: 0, vagas: 0 };
  /** Número de cada um que ele tem, e quando foi contado pela última vez. */
  readonly tem = { carros: new Map<number, number>(), gente: new Map<number, number>() };
  readonly foram = { carros: new Map<number, number>(), gente: new Map<number, number>() };
}

interface Contavel {
  /** Distância até o amigo. */
  longe: number;
  mexe: boolean;
}

export interface Amigo {
  id: string;
  x: number;
  z: number;
}

/** Conta a cada amigo os carros e a gente que esta rua simula perto dele. */
export class Remetente {
  private readonly numeros = new Map<object, Conhecido>();
  private readonly destinos = new Map<string, Destino>();
  private proximo = 1;
  private conta = 0;

  constructor(private readonly rua: RuaDaqui, private readonly mandar: (dados: Uint8Array, para: string) => void) {}

  /** Uma vez por quadro. `agora` é o relógio que vai nos pacotes. */
  passo(agora: number, amigos: readonly Amigo[]): void {
    for (const id of this.destinos.keys()) if (!amigos.some((a) => a.id === id)) this.destinos.delete(id);
    this.conta++;
    let [carros, gente]: [CarroContado[] | null, PessoaContada[] | null] = [null, null];
    amigos.forEach((a, k) => {
      let d = this.destinos.get(a.id);
      // cada um na sua vez, para não sair tudo no mesmo quadro
      if (!d) {
        this.destinos.set(a.id, (d = new Destino()));
        Object.assign(d.em, { carros: agora + 0.04 * k, gente: agora + 0.1 + 0.05 * k, vagas: agora + 0.3 * k });
      }
      if (agora >= d.em.carros) {
        d.em.carros = Math.max(agora, d.em.carros + CONTA.carros);
        this.contar('carros', d, a, agora, (carros ??= this.carros()), (c) => Math.abs(c.v) > 0.05, escreverCarros);
      }
      if (agora >= d.em.gente) {
        d.em.gente = Math.max(agora, d.em.gente + CONTA.gente);
        this.contar('gente', d, a, agora, (gente ??= this.gente()), (p) => Math.hypot(p.vx, p.vz) > 0.05, escreverGente);
      }
      if (agora < d.em.vagas) return;
      d.em.vagas = agora + CONTA.vagas;
      const perto = [...this.rua.vazias()].filter((v) => Math.hypot(v.x - a.x, v.z - a.z) < LONGE.vagas).map((v) => v.id);
      if (perto.length) this.mandar(escreverVagas(perto), a.id);
    });
    if (this.conta % 600 === 0) for (const [o, n] of this.numeros) if (this.conta - n.conta > 600) this.numeros.delete(o);
  }

  /** Esta rua vai parar: o que cada um via dela passa a ser dele. */
  despedir(agora: number): void {
    for (const [id, { tem }] of this.destinos) {
      for (const [tipo, escrever] of [['carros', escreverCarros], ['gente', escreverGente]] as const) {
        for (const foram = [...tem[tipo].keys()]; foram.length; ) this.mandar(escrever({ t: agora, x: 0, z: 0, foram: foram.splice(0, 200) }, []), id);
      }
    }
    this.destinos.clear();
  }

  /** O número deste carro, ou desta pessoa, na viagem de agora. */
  private numero(o: object, x: number, z: number): number {
    const n = this.numeros.get(o);
    if (n && Math.hypot(x - n.x, z - n.z) < PULOU + 0.5 * (this.conta - n.conta)) {
      Object.assign(n, { x, z, conta: this.conta });
      return n.id;
    }
    const id = (this.proximo = (this.proximo % 0xfffe) + 1);
    this.numeros.set(o, { id, x, z, conta: this.conta });
    return id;
  }

  private contar<T extends CarroContado | PessoaContada>(tipo: 'carros' | 'gente', d: Destino, a: Amigo, agora: number, todos: readonly T[], mexe: (i: T) => boolean, escrever: (c: { t: number; x: number; z: number; foram: number[] }, i: readonly T[]) => Uint8Array): void {
    const tem = d.tem[tipo];
    const foram = d.foram[tipo];
    const vao: (Contavel & { i: T })[] = [];
    const ficam = new Set<number>();
    for (const i of todos) {
      const longe = Math.hypot(i.x - a.x, i.z - a.z);
      if (longe > LONGE[tipo] + (tem.has(i.id) ? LONGE.sai : 0)) continue;
      ficam.add(i.id);
      const c = { i, longe, mexe: mexe(i) };
      if (c.mexe || agora - (tem.get(i.id) ?? -1e3) >= QUIETO) vao.push(c);
    }
    for (const id of tem.keys()) {
      if (ficam.has(id)) continue;
      tem.delete(id);
      foram.set(id, DESPEDIDAS);
    }
    for (const id of ficam) foram.delete(id);
    vao.sort((p, q) => p.longe - q.longe);
    const idos = [...foram.keys()].slice(0, 60);
    for (const id of idos) {
      const n = foram.get(id)! - 1;
      if (n > 0) foram.set(id, n);
      else foram.delete(id);
    }
    // mesmo vazia ela vai: é por ela que o amigo sabe que esta rua está viva
    this.mandar(escrever({ t: agora, x: Math.round(a.x), z: Math.round(a.z), foram: idos }, vao.map((c) => c.i)), a.id);
    for (const { i } of vao) tem.set(i.id, agora);
  }

  private carros(): CarroContado[] {
    const { transito } = this.rua;
    const lista: CarroContado[] = [];
    for (const m of transito.motoristas) if (transito.naRua(m) && (m.carro || m.linha)) lista.push(this.carro(m));
    return lista;
  }

  private carro(m: Motorista): CarroContado {
    const { rumo, ...p } = m.pose;
    // o passo da rua é mais lento que o relógio: o que falta dele já conta
    const resto = m.solto ? 0 : m.anda * this.rua.transito.resto;
    const [x, z] = [p.x + Math.sin(rumo) * resto, p.z + Math.cos(rumo) * resto];
    const { balanco, entreEixos, comprimento } = m.veiculo;
    const atras = balanco + entreEixos - comprimento / 2;
    const solto = m.solto ? this.rua.onde(m) : null;
    const vira = m.solto ? 0 : anguloEntre(rumo, m.eixos()[0].rumo);
    const bits: [unknown, number][] = [
      [m.freando, NO_CARRO.freando], [m.manobra?.re, NO_CARRO.re], [m.seta > 0, NO_CARRO.setaE], [m.seta < 0, NO_CARRO.setaD], [m.alerta, NO_CARRO.alerta], [m.vazio, NO_CARRO.vazio],
      [m.naVaga, NO_CARRO.naVaga], [m.aguarda, NO_CARRO.aguarda], [this.rua.transito.tempo < m.lampejo, NO_CARRO.lampejo], [m.solto, NO_CARRO.solto], [m.linha, NO_CARRO.onibus],
    ];
    const v = m.solto ? m.solto.vx * Math.sin(rumo) + m.solto.vz * Math.cos(rumo) : m.anda;
    return {
      id: this.numero(m, x, z), modelo: m.carro?.ficha ?? 'onibus', cor: m.carro?.cor ?? '#ffffff', cara: m.carro?.cara ?? 0,
      x: x - Math.sin(rumo) * atras, z: z - Math.cos(rumo) * atras, rumo, v, a: Math.abs(v) < 0.05 ? 0 : m.solto ? 0 : m.manobra?.re ? -m.a : m.a,
      curva: Math.tan(Math.max(-0.7, Math.min(0.7, vira))) / entreEixos, bits: bits.reduce((s, [sim, bit]) => s | (sim ? bit : 0), 0), portas: m.linha?.portas ?? 0,
      // no prumo basta o chão de lá, que é o mesmo do de cá
      deitado: solto && noPrumo(solto.rot) < 0.985 ? { y: solto.pos[1], rot: solto.rot } : null,
    };
  }

  private gente(): PessoaContada[] {
    const lista: PessoaContada[] = [];
    for (const { cara, p } of this.rua.pessoas()) {
      // dentro de um carro ou de uma loja não se vê
      if (p.guia === 'fora' || p.guia === 'carro') continue;
      const { assento: a, caida } = p;
      const [x, z] = a ? [a.x, a.z] : [p.x, p.z];
      const bits: [unknown, number][] = [[p.sacolas.E, NA_PESSOA.sacolaE], [p.sacolas.D, NA_PESSOA.sacolaD], [a, NA_PESSOA.sentada], [caida, NA_PESSOA.caida], [p.naPista, NA_PESSOA.naPista]];
      lista.push({
        id: this.numero(p, x, z), cara, x, z, rumo: a?.rumo ?? p.rumo,
        // caída, a velocidade é a do carro que a pegou
        vx: caida ? caida.vx : a ? 0 : p.vx, vz: caida ? caida.vz : a ? 0 : p.vz,
        gesto: p.gesto, bits: bits.reduce((s, [sim, bit]) => s | (sim ? bit : 0), 0),
        marcado: a ? { piso: a.piso, assento: a.y - a.piso } : p.piso !== null ? { piso: p.piso, assento: 0 } : null,
      });
    }
    return lista;
  }
}

/** Quanto o alto do carro aponta para o céu: 1 é no prumo. */
const noPrumo = ([x, , z]: Quat): number => 1 - 2 * (x * x + z * z);
