import type { Forma2 } from '../pessoas/mente/plano';
import { encostados } from '../pessoas/mente/transito-perto';
import type { Folgas } from './folgas';
import type { Motorista } from './motorista';
import type { Estorvo } from './transito';

/*
 * Quem joga está na mão dele: o trânsito é que sai da frente. Ninguém entra na outra mão com ele vindo perto; quem já
 * está nela volta para a sua, de frente ou de ré; e se a fila não deixa, volta sem ver os outros carros do trânsito.
 * O de quem joga, todos sempre veem.
 */

/** Quem joga a menos disto, em metros, de frente: a outra mão é dele. */
const VEM_DE_FRENTE = 25;
/** De nariz para ele a menos disto, em metros, está na frente dele. */
const PERTO = 15;
/** Segundos parado na frente dele até voltar para a sua mão, até voltar por cima dos outros, e entre uma tentativa e outra. */
const [CEDE, TRAVOU, OUTRA] = [3, 12, 2.5];
/** Metros de ré para sair da frente. */
const RE = 12;
/** Por quantos segundos deixa de ver os outros, depois da última vez em que ainda estava na frente; e a que distância eles estão, em metros. */
const [SEM_VER, EM_VOLTA] = [2, 16];
/** Encostado na guia e parado há mais segundos que isto, quem joga estacionou: por ele se passa. */
const ESTACIONOU = 4;
/** Mais devagar que isto, em m/s, está parado. */
const ANDA = 0.4;
/** A menos disto da guia, em metros, está encostado nela. */
const RENTE = 0.5;

type Caixa = Extract<Forma2, { tipo: 'caixa' }>;

interface Conta {
  /** Segundos parado na frente de quem joga. */
  ha: number;
  /** Em que segundo do trânsito tenta sair de novo, e até qual não vê os outros. */
  outra: number;
  ate: number;
}

/** O que a rua responde. */
export interface RuaDele {
  readonly motoristas: readonly Motorista[];
  readonly estorvos: readonly Estorvo[];
  readonly tempo: number;
  naRua(m: Motorista): boolean;
  dirige(m: Motorista): boolean;
  darRe(m: Motorista, metros: number): number;
  /** O sinal à frente dele não abriu. */
  noSinal(m: Motorista): boolean;
  /** Dali cabe na mão dele, para a frente, sem parar numa linha antes de chegar nela? */
  cabeNaMao(m: Motorista, metros: number): boolean;
}

const caixa = (m: Motorista, folga = 0): Caixa => ({ tipo: 'caixa', ...m.pose, hx: m.veiculo.largura / 2 + folga, hz: m.veiculo.comprimento / 2 + folga });

export class Licenca {
  private readonly contas = new WeakMap<Motorista, Conta>();
  private ele: (Estorvo & { forma: Caixa }) | null = null;
  private andouEm = 0;

  constructor(private readonly rua: RuaDele, private readonly folgas: Folgas) {}

  /** Uma vez por passo: onde está quem joga, e em que segundo andou pela última vez. */
  olhar(andouEm: number): void {
    const e = this.rua.estorvos.find((q) => q.jogador && q.forma.tipo === 'caixa');
    this.ele = e?.forma.tipo === 'caixa' ? { ...e, forma: e.forma } : null;
    this.andouEm = andouEm;
  }

  /** Quem joga vem de frente, perto e na mão dele: a outra mão não serve para passar ninguém. */
  naMaoDele(m: Motorista): boolean {
    if (!this.ele) return false;
    const { x, z, rumo, hx, hz } = this.ele.forma;
    if (Math.hypot(x - m.pose.x, z - m.pose.z) > VEM_DE_FRENTE + hz + m.veiculo.comprimento) return false;
    for (const { via, ini } of m.rota) {
      if (ini > m.s + VEM_DE_FRENTE) break;
      if (ini + via.linha.total < m.s - m.veiculo.comprimento) continue;
      const { s, lado, longe } = via.linha.achar(x, z);
      if (longe > 8 || Math.cos(rumo - via.linha.em(s).rumo) > -0.3) continue;
      const falta = ini + s - hz - m.s;
      if (falta > VEM_DE_FRENTE || falta < -m.veiculo.comprimento) continue;
      if (lado < hx + 0.3) return false;
      const dele = this.folgas.outra(via);
      const naGuia = dele && dele.guia + dele.linha.achar(x, z).lado - hx < RENTE && this.rua.tempo - this.andouEm > ESTACIONOU;
      return !naGuia;
    }
    return false;
  }

  /** Está na frente de quem joga, de nariz para ele ou atravessado. */
  private naFrente(m: Motorista): boolean {
    const { x, z, rumo, hx, hz } = this.ele!.forma;
    if (Math.cos(m.pose.rumo - rumo) > 0.5) return false;
    const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
    return encostados(caixa(m), { tipo: 'caixa', x: x + (dx * PERTO) / 2, z: z + (dz * PERTO) / 2, rumo, hx: hx + 0.3, hz: hz + PERTO / 2 }, 0);
  }

  passo(m: Motorista, dt: number): void {
    const { rua, ele } = this;
    if (m.naVaga || !rua.naRua(m)) return;
    let c = this.contas.get(m);
    const perto = ele && Math.hypot(m.pose.x - ele.forma.x, m.pose.z - ele.forma.z) < PERTO + 6;
    if (!c && !perto) return;
    const na = perto && this.naFrente(m);
    if (!c) {
      if (!na) return;
      this.contas.set(m, (c = { ha: 0, outra: 0, ate: 0 }));
    }
    const v = m.solto ? Math.hypot(m.solto.vx, m.solto.vz) : m.v;
    const parados = v < ANDA && !!ele && Math.hypot(ele.vx, ele.vz) < ANDA;
    if (na && parados && !(rua.dirige(m) && rua.noSinal(m))) c.ha += dt;
    else if (!na || !m.recua) c.ha = Math.max(0, c.ha - dt * (na ? 1 : 4));
    if (!na && !c.ha && rua.tempo > c.ate && !m.atravessa.size) return void this.contas.delete(m);
    if (!na) return;
    if (c.ha > TRAVOU) c.ate = rua.tempo + SEM_VER;
    const semVer = rua.tempo < c.ate;
    if (semVer) this.semVerOsOutros(m);
    if (rua.tempo < c.outra || !rua.dirige(m) || (!semVer && (c.ha < CEDE || !this.naMaoDele(m)))) return;
    c.outra = rua.tempo + OUTRA;
    this.sair(m);
  }

  /** Volta para a mão dele: em frente, se dá, ou de ré. */
  private sair(m: Motorista): void {
    if (m.manobra) return;
    const { x, z, hz } = this.ele!.forma;
    const passa = Math.hypot(x - m.pose.x, z - m.pose.z) + hz + m.veiculo.comprimento / 2;
    const antes = { contorna: m.contorna, querLado: m.querLado };
    Object.assign(m, { contorna: 0, querLado: 0 });
    if (this.rua.cabeNaMao(m, passa)) Object.assign(m, { cedeu: 0, encosta: false, peloOlho: m.s + passa });
    else if (!this.rua.darRe(m, RE)) Object.assign(m, antes);
  }

  /** Ele e os que pararam em volta deixam de se ver, até não se tocarem mais. */
  private semVerOsOutros(m: Motorista): void {
    const { rua } = this;
    const ate = rua.tempo + SEM_VER;
    for (const o of rua.motoristas) {
      if (o === m || o.naVaga || !rua.naRua(o) || Math.hypot(o.pose.x - m.pose.x, o.pose.z - m.pose.z) > EM_VOLTA) continue;
      if (!m.atravessa.has(o) && !o.solto && o.v > ANDA) continue;
      m.atravessa.set(o, ate);
      o.atravessa.set(m, ate);
    }
  }

  /** Voltou por cima de alguém da mesma fila: quem está mais atrás espera o outro sair. */
  espera(m: Motorista): boolean {
    if (!m.atravessa.size || m.manobra) return false;
    const { x, z, rumo } = m.pose;
    for (const o of m.atravessa.keys()) {
      if ((!this.contas.has(m) && !this.contas.has(o)) || !this.rua.dirige(o) || o.manobra) continue;
      const p = o.pose;
      if (Math.cos(p.rumo - rumo) > 0.5 && (p.x - x) * Math.sin(rumo) + (p.z - z) * Math.cos(rumo) > 0 && encostados(caixa(m, 0.15), caixa(o, 0.15), 0)) return true;
    }
    return false;
  }
}
