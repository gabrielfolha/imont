import type { Motorista } from './motorista';
import { type RedeViaria, type Via, ateOnde } from './rede';

/** Onde a vida acontece: os carros surgem a mais de `perto` metros daqui e somem a mais de `longe`. */
export interface Foco {
  x: number;
  z: number;
  perto: number;
  longe: number;
}

/** O que a rua responde a quem quer entrar nela. */
export interface Vagas {
  /** Não há carro nesta via entre estes metros? */
  livre(via: string, de: number, ate: number): boolean;
  /** Não há mais ninguém a menos de `raio` metros do ponto: o carro do jogador, alguém caído. */
  sozinho(x: number, z: number, raio: number): boolean;
}

/** Quanto o foco anda até as ruas de perto serem escolhidas de novo. */
const MUDOU = 15;
/** Sorteios de lugar por passo, para quem espera entrar. */
const TENTA = 3;
/** Sem sair do lugar há tantos segundos, vai embora assim que ninguém estiver vendo. */
const PRESO = 40;
/** O mesmo para quem só foi e voltou de ré, ou esperou o sinal abrir e não passou. */
const TRAVADO = 20;
/** Fora do foco por mais do que isto, o carro vai embora assim que ninguém estiver vendo; o dobro, vai de qualquer jeito. */
const SOBRA = 25;
/** De quanto em quanto do carro se confere se alguém o vê, em metros. */
const PALMO = 0.6;

/**
 * Por onde os carros entram e saem da rua. Num bairro fechado, pelas pontas dele. Numa cidade, só há carros em volta
 * de quem joga: quem se afasta some sem ninguém ver e volta por uma rua de perto.
 */
export class Entradas {
  /** Quem espera um lugar para entrar. */
  readonly fora = new Set<Motorista>();
  /** Quantos carros comuns cabem na rua agora. */
  limite = Infinity;
  /** O ônibus tem lugar nesta rua; quando não tem, ele vai embora sem ninguém ver. */
  comOnibus = true;
  /** Nulo: o bairro inteiro. */
  foco: Foco | null = null;
  /** Dá para um carro surgir ou sumir aqui sem ninguém ver? */
  escondido: (x: number, z: number) => boolean = () => true;
  /** O mesmo para quem não anda há muito tempo: some até no espelho, mas nunca na tela. */
  foraDaTela: (x: number, z: number) => boolean = (x, z) => this.escondido(x, z);
  private pontas: readonly Via[] = [];
  private ruas: readonly Via[] = [];
  private perto: { x: number; z: number; ruas: readonly Via[] } = { x: Infinity, z: 0, ruas: [] };

  constructor(private rede: RedeViaria, private readonly sorte: () => number, private readonly vagas: Vagas) {
    this.trocarRede(rede);
  }

  trocarRede(rede: RedeViaria): void {
    this.rede = rede;
    this.perto = { x: Infinity, z: 0, ruas: [] };
    const chega = new Set([...rede.vias.values()].flatMap((v) => v.depois));
    this.pontas = [...rede.vias.values()].filter((v) => !chega.has(v.id));
    this.ruas = [...rede.vias.values()].filter((v) => !v.passa && ateOnde(v) > 16);
  }

  /** Espalha os que ainda estão fora pelas ruas, longe uns dos outros. `aoEntrar` conta cada um. */
  espalhar(aoEntrar: () => void): void {
    let cabem = this.limite;
    for (const m of [...this.fora]) {
      if (m.linha ? !this.comOnibus : cabem-- <= 0) continue;
      const minhas = this.ruasDe(m);
      for (let i = 0; i < 60 && this.fora.has(m) && minhas.length; i++) {
        const via = this.sortear(minhas);
        const c = m.veiculo.comprimento;
        const s = c + this.sorte() * Math.max(0, ateOnde(via) - c - 6);
        const p = via.linha.em(s - c / 2);
        if (this.foco && Math.hypot(p.x - this.foco.x, p.z - this.foco.z) > this.foco.longe) continue;
        if (!this.vagas.livre(via.id, s - c - 7, s + 7) || !this.vagas.sozinho(p.x, p.z, c + 4)) continue;
        this.entrar(m, via, s, 0, aoEntrar);
      }
    }
  }

  /** Um passo: tira quem foi longe demais e tenta pôr na rua quem espera. */
  passo(naRua: readonly Motorista[], aoEntrar: () => void): void {
    const { foco } = this;
    if (!foco) {
      for (const m of this.fora) this.tentarNaPonta(m, aoEntrar);
      return;
    }
    let comuns = 0;
    for (const m of naRua) if (!m.linha && !m.naVaga && !this.fora.has(m)) comuns++;
    for (const m of naRua) {
      // o batido fica até quem cuida da física dele o recolher
      if (this.fora.has(m) || m.solto) continue;
      const c = m.veiculo.comprimento;
      const p = m.pose;
      const longe = Math.hypot(p.x - foco.x, p.z - foco.z) - foco.longe;
      const some = (como = this.escondido) => this.sumido(c, m.manobra ? () => p : (s) => m.em(m.s - s), como);
      // a rua esvazia de noite sem ninguém ver: vai embora quem já está fora de vista
      const demais = comuns > this.limite && !m.linha && !m.manobra && longe > foco.perto - foco.longe;
      // o ônibus cuja volta ficou para trás vai pegar outra; e quem não tem como dar a volta não fica ali para sempre
      const perdido = (m.linha !== null && !(m.linha.inteira && this.comOnibus)) || m.semSaida;
      const mofando = (m.imovel > PRESO || m.travado > TRAVADO) && !m.naVaga;
      // quem vem para uma vaga pode dar uma volta por fora
      if (longe > foco.longe || (!m.chegada && (longe > SOBRA || demais || perdido) && some()) || (mofando && some(this.foraDaTela))) {
        this.fora.add(m);
        if (!m.linha && !m.naVaga) comuns--;
      }
    }
    const espera: Motorista[] = [];
    for (const m of this.fora) {
      if (m.linha) for (let i = this.comOnibus ? 0 : TENTA; i < TENTA && this.fora.has(m); i++) this.tentarPerto(m, foco, aoEntrar);
      else espera.push(m);
    }
    for (let i = Math.min(TENTA * 3, (this.limite - comuns) * TENTA); i > 0 && espera.length; i--) {
      const k = Math.floor(this.sorte() * espera.length);
      this.tentarPerto(espera[k]!, foco, aoEntrar);
      if (!this.fora.has(espera[k]!)) espera.splice(k, 1);
    }
  }

  private entrar(m: Motorista, via: Via, s: number, v: number, aoEntrar: () => void): void {
    m.largar(via.id, s, v);
    this.fora.delete(m);
    aoEntrar();
  }

  private tentarNaPonta(m: Motorista, aoEntrar: () => void): void {
    if (!this.pontas.length) return;
    const via = m.linha ? this.rede.vias.get(m.linha.vias[0]!)! : this.sortear(this.pontas);
    const c = m.veiculo.comprimento;
    const { x, z } = via.linha.em(c / 2);
    if (!this.vagas.livre(via.id, 0, c + 9) || !this.escondido(x, z) || !this.vagas.sozinho(x, z, c + 4)) return;
    this.entrar(m, via, c, via.limite * 0.5, aoEntrar);
  }

  private tentarPerto(m: Motorista, foco: Foco, aoEntrar: () => void): void {
    const ruas = this.ruasDe(m);
    if (!ruas.length) return;
    const via = this.sortear(ruas);
    const c = m.veiculo.comprimento;
    const sobra = ateOnde(via) - c - 16;
    if (sobra < 0) return;
    const s = c + 2 + this.sorte() * sobra;
    const { x, z, rumo } = via.linha.em(s - c / 2);
    const [dx, dz] = [foco.x - x, foco.z - z];
    const longe = Math.hypot(dx, dz);
    if (longe < foco.perto || longe > foco.longe) return;
    // quem chega perto dá mais vida à rua do que quem já entra indo embora
    if (dx * Math.sin(rumo) + dz * Math.cos(rumo) < 0 && this.sorte() < 0.75) return;
    if (!this.vagas.livre(via.id, s - c - 16, s + 12) || !this.vagas.sozinho(x, z, c + 6) || !this.sumido(c, (d) => via.linha.em(s - d))) return;
    this.entrar(m, via, s, via.limite * 0.6, aoEntrar);
  }

  /** Ninguém vê o carro, de ponta a ponta? Olhar só o meio e os para-choques deixava um ônibus surgir no vão entre dois prédios. */
  private sumido(comprimento: number, em: (atras: number) => { x: number; z: number }, escondido = this.escondido): boolean {
    for (let s = 0; s < comprimento + PALMO; s += PALMO) {
      const { x, z } = em(Math.min(s, comprimento));
      if (!escondido(x, z)) return false;
    }
    return true;
  }

  private sortear(vias: readonly Via[]): Via {
    return vias[Math.floor(this.sorte() * vias.length)]!;
  }

  /** As ruas por onde este pode entrar. O ônibus escolhe antes a linha que passa mais perto de quem joga. */
  private ruasDe(m: Motorista): readonly Via[] {
    const todas = this.ruasPerto();
    if (!m.linha) return todas;
    if (this.foco) m.linha.escolherVolta(this.rede, this.foco);
    return todas.filter((v) => m.linha!.vias.includes(v.id));
  }

  private ruasPerto(): readonly Via[] {
    const { foco, perto } = this;
    if (!foco) return this.ruas;
    if (Math.hypot(perto.x - foco.x, perto.z - foco.z) < MUDOU) return perto.ruas;
    const chega = (v: Via) => {
      const p = v.linha.achar(foco.x, foco.z);
      return p.longe < foco.longe;
    };
    this.perto = { x: foco.x, z: foco.z, ruas: this.ruas.filter(chega) };
    return this.perto.ruas;
  }
}
