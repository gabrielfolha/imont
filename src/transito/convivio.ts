import type { Multidao } from '../pessoas/mente/multidao';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { distancia } from '../pessoas/mente/plano';
import { type CarroVisto, areaDaFaixa } from '../pessoas/mente/transito-perto';
import type { Travessia } from '../pessoas/mente/rede';
import type { Motorista } from './motorista';
import type { Estorvo, Transito } from './transito';

type NaFaixa = 'ninguém' | 'espera' | 'passa';

/** Um carro do trânsito, como quem está a pé o vê. */
export function carroVisto(m: Motorista): CarroVisto {
  const { x, z, rumo } = m.pose;
  const { vx, vz } = m.solto ?? { vx: Math.sin(rumo) * m.anda, vz: Math.cos(rumo) * m.anda };
  return { forma: { tipo: 'caixa', x, z, rumo, hx: m.veiculo.largura / 2, hz: m.veiculo.comprimento / 2 }, vx, vz };
}

/**
 * Faz carros e gente se enxergarem: quem dirige para na faixa em que alguém passa ou espera, e desvia de quem está
 * caído na rua; quem anda vê os carros chegando e o boneco do farol.
 */
export class Convivio {
  private areas = new Map<string, ReturnType<typeof areaDaFaixa>>();
  private readonly faixas = new Map<string, NaFaixa>();
  private readonly farolDe = new Map<string, string>();

  constructor(private readonly transito: Transito, private readonly gente: Multidao, travessias: readonly Travessia[]) {
    this.trocarRede(travessias);
    transito.aPe = (t) => this.faixas.get(t) ?? 'ninguém';
    gente.farolDePe = (t) => {
      const no = this.farolDe.get(t);
      return no === undefined ? null : transito.rede.farois.get(no)!.pe(t, transito.tempo);
    };
  }

  /** As faixas de agora, e os faróis delas na rede do trânsito. */
  trocarRede(travessias: readonly Travessia[]): void {
    this.areas = new Map(travessias.map((t) => [t.id, areaDaFaixa(t, 0.1)]));
    this.farolDe.clear();
    for (const [no, f] of this.transito.rede.farois) for (const fase of f.fases) for (const p of fase.pes) this.farolDe.set(p, no);
  }

  /** Um quadro de rua. `jogador` são os carros que quem joga dirige, `outros` os que estão parados na rua, e `aPe` o jogador fora do carro. */
  avancar(dt: number, jogador: readonly CarroVisto[], aPe: { x: number; z: number; vx: number; vz: number } | null, outros: readonly CarroVisto[] = []): void {
    const { transito, gente } = this;
    this.olharFaixas(aPe);
    const estorvos: Estorvo[] = [...jogador.map((c) => ({ ...c, jogador: true })), ...outros.map((c) => ({ ...c, jogador: false }))];
    for (const m of transito.motoristas) if (m.solto && transito.naRua(m)) estorvos.push({ ...carroVisto(m), jogador: false, quem: m });
    const alguem = (p: { x: number; z: number; vx: number; vz: number }): Estorvo => ({ forma: { tipo: 'circulo', x: p.x, z: p.z, r: 0.4 }, vx: p.vx, vz: p.vz, jogador: false });
    for (const p of gente.pessoas) if (p.caida || p.manca > 0 || p.naPista) estorvos.push(alguem(p));
    if (aPe) estorvos.push(alguem(aPe));
    transito.estorvos = estorvos;
    transito.avancar(dt);
    gente.avancar(dt, [...jogador, ...outros, ...this.carros()]);
  }

  /** Os carros do trânsito que estão na rua. */
  carros(): CarroVisto[] {
    return this.transito.motoristas.filter((m) => this.transito.naRua(m)).map(carroVisto);
  }

  private olharFaixas(aPe: { x: number; z: number } | null): void {
    const { faixas } = this;
    faixas.clear();
    const marcar = (id: string, como: NaFaixa) => {
      if (faixas.get(id) !== 'passa') faixas.set(id, como);
    };
    for (const p of this.gente.pessoas) {
      if (p.guia === 'fora' || p.guia === 'carro') continue;
      const como = this.emQueFaixa(p);
      if (como) marcar(...como);
    }
    for (const [id, area] of this.areas) if (aPe && distancia(area, aPe.x, aPe.z).d < 0.3) marcar(id, 'passa');
  }

  private emQueFaixa(p: Pessoa): [string, NaFaixa] | null {
    const t = p.trajeto;
    if (!t || p.caida) {
      for (const [id, area] of this.areas) if (Math.abs(area.x - p.x) + Math.abs(area.z - p.z) < 20 && distancia(area, p.x, p.z).d < 0) return [id, 'passa'];
      return null;
    }
    const aqui = t.trecho(p.s);
    if (aqui.travessia && p.esperando === 0) return [aqui.travessia.id, 'passa'];
    const w = aqui.travessia ? aqui : t.proximaTravessia(p.s);
    if (!w || w.s0 - p.s > 0.9) return null;
    if (p.esperando === 0) return w.s0 - p.s < 0.5 ? [w.travessia!.id, 'passa'] : null;
    // com farol, a vez de cada um é dele: ninguém para no verde por quem espera
    return this.farolDe.has(w.travessia!.id) ? null : [w.travessia!.id, 'espera'];
  }
}
