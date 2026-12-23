import type { V3 } from '../fisica/matematica';
import type { Passeio, RedeAPe, Travessia } from '../pessoas/mente/rede';
import { Linha, type NaLinha, type P2, anguloEntre, curva } from './linha';
import type { Bairro, Passagem, PosteDeFarol, Via } from './rede';
import { type Fase, Semaforo } from './semaforo';

/** Onde ruas se encontram, ou onde uma acaba. */
export interface No {
  id: string;
  x: number;
  z: number;
  /** Segundos de verde de cada rua e de pedestre; sem isto o cruzamento não tem farol. */
  farol?: { verde: number; pes: number; atraso?: number };
}

/** Uma rua entre dois nós. Com mão dupla, uma faixa para cada lado. */
export interface Rua {
  id: string;
  de: string;
  ate: string;
  /** Por onde o meio da pista passa entre os dois nós. */
  meio?: readonly P2[];
  /** De guia a guia, em metros. */
  pista: number;
  calcada: number;
  /** Espaço de carro parado em cada lado. */
  vagas?: number;
  maoUnica?: boolean;
  preferencial?: boolean;
  limite?: number;
}

/** Uma rua vista do nó em que ela chega. */
interface Braco {
  rua: Rua;
  /** Este nó é o começo da rua. */
  comeca: boolean;
  /** Para fora do cruzamento. */
  rumo: number;
  /** Metros do nó até onde a pista passa a ser só desta rua. */
  corte: number;
}

const RAIO_DA_ESQUINA = 2.6;
/** Da boca da rua até a faixa, largura da faixa, e da faixa até a linha de retenção. */
const ATE_FAIXA = 0.7;
const FAIXA = 3;
const RETEM = 0.9;
/** Dois carros mais perto que isto, de meio a meio, se encostam. */
const PERTO = 2.35;
const RUA_COMUM = 9.7;

const esquerda = (r: number): P2 => [Math.cos(r), -Math.sin(r)];

/** Onde duas beiras se encontram: metros ao longo de cada rua. `a` é a meia largura da primeira; a segunda fica à esquerda dela. */
function esquina(giro: number, a: number, b: number): [number, number] | null {
  if (giro < 0.17 || giro > 2.9) return null;
  return [(a * Math.cos(giro) + b) / Math.sin(giro), (b * Math.cos(giro) + a) / Math.sin(giro)];
}

/** Gira de um rumo ao outro sempre para a esquerda, de 0 a 2π. */
const giroAte = (a: number, b: number): number => ((b - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

/** Faz faixas de carro, cruzamentos, faróis, calçadas e faixas de pedestre a partir do desenho das ruas, em qualquer ângulo. */
export function montarBairro(nos: readonly No[], ruas: readonly Rua[], altura: (x: number, z: number) => number = () => 0): Bairro {
  return new Construtor(nos, ruas, altura).fazer();
}

class Construtor {
  private readonly vias = new Map<string, Via>();
  private readonly farois = new Map<string, Semaforo>();
  private readonly passeios: Passeio[] = [];
  private readonly travessias: Travessia[] = [];
  private readonly postes: PosteDeFarol[] = [];
  private readonly meios = new Map<string, Linha>();
  private readonly bracos = new Map<string, Braco[]>();

  constructor(private readonly nos: readonly No[], private readonly ruas: readonly Rua[], private readonly altura: (x: number, z: number) => number) {}

  fazer(): Bairro {
    const no = new Map(this.nos.map((n) => [n.id, n]));
    for (const r of this.ruas) {
      const [a, b] = [no.get(r.de)!, no.get(r.ate)!];
      this.meios.set(r.id, new Linha([[a.x, a.z], ...(r.meio ?? []), [b.x, b.z]]));
    }
    for (const n of this.nos) this.bracos.set(n.id, this.bracosDe(n));
    for (const r of this.ruas) this.asfaltar(r);
    for (const n of this.nos) this.cruzar(n);
    for (const n of this.nos) this.calcar(n);
    const aPe: RedeAPe = { passeios: this.passeios, travessias: this.travessias };
    return { vias: this.vias, farois: this.farois, aPe, postes: this.postes };
  }

  private bracosDe(n: No): Braco[] {
    const saida: Braco[] = [];
    for (const rua of this.ruas) {
      const l = this.meios.get(rua.id)!;
      if (rua.de === n.id) saida.push({ rua, comeca: true, rumo: l.em(0).rumo, corte: 0 });
      if (rua.ate === n.id) saida.push({ rua, comeca: false, rumo: l.em(l.total).rumo + Math.PI, corte: 0 });
    }
    saida.sort((a, b) => giroAte(0, a.rumo) - giroAte(0, b.rumo));
    if (saida.length < 2) return saida;
    saida.forEach((a, i) => {
      const b = saida[(i + 1) % saida.length]!;
      const q = esquina(giroAte(a.rumo, b.rumo), a.rua.pista / 2, b.rua.pista / 2);
      a.corte = Math.max(a.corte, (q?.[0] ?? 0) + RAIO_DA_ESQUINA);
      b.corte = Math.max(b.corte, (q?.[1] ?? 0) + RAIO_DA_ESQUINA);
    });
    return saida;
  }

  private corte(no: string, rua: Rua, comeca: boolean): number {
    return this.bracos.get(no)!.find((b) => b.rua === rua && b.comeca === comeca)!.corte;
  }

  private temFaixa(no: string): boolean {
    return this.bracos.get(no)!.length > 2;
  }

  /** Pedaço do meio da rua entre dois cortes, afastado para a direita de quem vai no sentido pedido. */
  private linhaDe(rua: Rua, volta: boolean, direita: number, de: number, ate: number): Linha {
    const l = this.meios.get(rua.id)!;
    const n = Math.max(1, Math.ceil((ate - de) / 3));
    const pontos = Array.from({ length: n + 1 }, (_, i): P2 => {
      const p = l.em(de + ((ate - de) * i) / n, volta ? direita : -direita);
      return [p.x, p.z];
    });
    return new Linha(volta ? pontos.reverse() : pontos);
  }

  private asfaltar(rua: Rua): void {
    const l = this.meios.get(rua.id)!;
    const [c0, c1] = [this.corte(rua.de, rua, true), this.corte(rua.ate, rua, false)];
    const util = rua.pista / 2 - (rua.vagas ?? 0);
    for (const volta of rua.maoUnica ? [false] : [false, true]) {
      const linha = this.linhaDe(rua, volta, rua.maoUnica ? 0 : util / 2, c0, l.total - c1);
      const [entra, sai] = volta ? [rua.ate, rua.de] : [rua.de, rua.ate];
      const faixas: Via['faixas'][number][] = [];
      if (this.temFaixa(entra)) faixas.push({ travessia: `faixa:${rua.id}:${entra}`, s: ATE_FAIXA - RETEM, fim: ATE_FAIXA + FAIXA });
      if (this.temFaixa(sai)) faixas.push({ travessia: `faixa:${rua.id}:${sai}`, s: linha.total - ATE_FAIXA - FAIXA - RETEM, fim: linha.total - ATE_FAIXA });
      this.vias.set(nomeDaVia(rua, volta), { id: nomeDaVia(rua, volta), linha, largura: rua.maoUnica ? util * 2 : util, limite: rua.limite ?? RUA_COMUM, depois: [], faixas });
    }
  }

  private cruzar(n: No): void {
    const bracos = this.bracos.get(n.id)!;
    if (bracos.length < 2) return;
    const farol = n.farol && bracos.length > 2 ? this.semaforo(n, bracos) : null;
    const novas: { via: Via; de: Braco; para: Braco; vira: Passagem['vira']; saida: string }[] = [];
    for (const de of bracos) {
      const entrada = this.vias.get(nomeDaVia(de.rua, de.comeca));
      if (!entrada || (de.rua.maoUnica && de.comeca)) continue;
      const depois: string[] = [];
      for (const para of bracos) {
        const saida = this.vias.get(nomeDaVia(para.rua, !para.comeca));
        if (para === de || !saida || (para.rua.maoUnica && !para.comeca)) continue;
        const [a, b] = [entrada.linha.em(entrada.linha.total), saida.linha.em(0)];
        const giro = anguloEntre(a.rumo, b.rumo);
        const vira = Math.abs(giro) < 0.5 ? 0 : giro > 0 ? 1 : -1;
        const id = `${n.id}:${entrada.id}>${saida.id}`;
        const via: Via = { id, linha: new Linha(curva(a, b)), largura: 3, limite: Math.min(entrada.limite, saida.limite), depois: [saida.id], faixas: [] };
        novas.push({ via, de, para, vira, saida: saida.id });
        depois.push(id);
      }
      this.vias.set(entrada.id, { ...entrada, depois });
    }
    for (const p of novas) {
      const cruza: { via: string; cede: boolean }[] = [];
      const junto: { via: string; ate: number }[] = [];
      for (const q of novas) {
        if (q === p) continue;
        if (q.de === p.de) junto.push({ via: q.via.id, ate: ateSeparar(p.via.linha, q.via.linha) });
        else if (q.saida === p.saida || seCruzam(p.via.linha, q.via.linha)) cruza.push({ via: q.via.id, cede: cede(p, q, !!farol) });
      }
      const passa: Passagem = { cruzamento: n.id, vira: p.vira, grupo: farol ? p.de.rua.id + (p.de.comeca ? ':0' : ':1') : null, cruza, junto };
      this.vias.set(p.via.id, { ...p.via, passa });
    }
  }

  /** Ruas que se olham de frente abrem juntas; quem anda a pé tem um tempo só dele. */
  private semaforo(n: No, bracos: readonly Braco[]): Semaforo {
    const { verde, pes, atraso } = n.farol!;
    const grupo = (b: Braco) => b.rua.id + (b.comeca ? ':0' : ':1');
    const restam = [...bracos];
    const fases: Fase[] = [];
    while (restam.length) {
      const a = restam.shift()!;
      const i = restam.findIndex((b) => Math.abs(anguloEntre(a.rumo, b.rumo)) > 2.35);
      const par = i < 0 ? [a] : [a, ...restam.splice(i, 1)];
      fases.push({ verdes: par.map(grupo), pes: [], verde });
    }
    fases.push({ verdes: [], pes: bracos.map((b) => `faixa:${b.rua.id}:${n.id}`), verde: pes });
    for (const b of bracos) {
      const l = this.meios.get(b.rua.id)!;
      const d = b.corte + ATE_FAIXA - 0.35;
      const [fora, chega] = [b.rua.pista / 2 + 0.42, b.comeca ? -1 : 1];
      const lado = (k: number): P2 => {
        const p = l.em(b.comeca ? d : l.total - d, k * chega * fora);
        return [p.x, p.z];
      };
      this.postes.push({ cruzamento: n.id, grupo: b.rua.maoUnica && b.comeca ? null : grupo(b), faixa: `faixa:${b.rua.id}:${n.id}`, direita: lado(-1), esquerda: lado(1), rumo: b.rumo + Math.PI });
    }
    const s = new Semaforo(fases, atraso);
    this.farois.set(n.id, s);
    return s;
  }

  private no3(x: number, z: number): V3 {
    return [x, this.altura(x, z), z];
  }

  /** Metros do nó até o meio da faixa de pedestre. */
  private meioDaFaixa(b: Braco, no: string): number {
    return b.corte + (this.temFaixa(no) ? ATE_FAIXA + FAIXA / 2 : 0);
  }

  /** Ponto no meio da calçada de um braço, na altura da faixa. `lado` 1 é a esquerda de quem sai do nó. */
  private naCalcada(b: Braco, no: string, lado: 1 | -1, fora = b.rua.pista / 2 + b.rua.calcada / 2): P2 {
    const l = this.meios.get(b.rua.id)!;
    const d = this.meioDaFaixa(b, no);
    const p: NaLinha = l.em(b.comeca ? d : l.total - d, b.comeca ? lado * fora : -lado * fora);
    return [p.x, p.z];
  }

  /** Calçadas dos dois lados de cada rua, a volta de cada esquina e as faixas. */
  private calcar(n: No): void {
    const bracos = this.bracos.get(n.id)!;
    const ponta = (b: Braco, lado: 1 | -1): string => `calcada:${b.rua.id}:${b.comeca ? lado : -lado}`;
    bracos.forEach((a, i) => {
      const b = bracos[(i + 1) % bracos.length]!;
      const faixa = `faixa:${a.rua.id}:${n.id}`;
      if (this.temFaixa(n.id)) {
        const beira = a.rua.pista / 2 + 0.55;
        const [p, q] = [this.naCalcada(a, n.id, 1, beira), this.naCalcada(a, n.id, -1, beira)];
        this.travessias.push({ id: faixa, pontos: [this.no3(...p), this.no3(...q)], largura: FAIXA });
      }
      if (bracos.length > 1) {
        const [ka, kb] = [a.rua.pista / 2 + a.rua.calcada / 2, b.rua.pista / 2 + b.rua.calcada / 2];
        const giro = giroAte(a.rumo, b.rumo);
        const e = esquina(giro, ka, kb)?.[0] ?? 0;
        const [lx, lz] = esquerda(a.rumo);
        const canto: P2 = [n.x + lx * ka + Math.sin(a.rumo) * e, n.z + lz * ka + Math.cos(a.rumo) * e];
        const pontos = [this.naCalcada(a, n.id, 1), canto, this.naCalcada(b, n.id, -1)].map((p) => this.no3(...p));
        const com = (b2: Braco) => (this.temFaixa(n.id) ? [`faixa:${b2.rua.id}:${n.id}`] : []);
        this.passeios.push({ id: `esquina:${n.id}:${i}`, pontos, largura: Math.min(a.rua.calcada, b.rua.calcada) - 0.5, ligaInicio: [ponta(a, 1), ...com(a)], ligaFim: [ponta(b, -1), ...com(b)] });
      }
      if (!a.comeca) return;
      // a calçada inteira da rua sai do nó em que ela começa
      const l = this.meios.get(a.rua.id)!;
      const outro = this.bracos.get(a.rua.ate)!.find((o) => o.rua === a.rua && !o.comeca)!;
      const [s0, s1] = [this.meioDaFaixa(a, n.id), l.total - this.meioDaFaixa(outro, a.rua.ate)];
      for (const lado of [1, -1] as const) {
        const partes = Math.max(1, Math.ceil((s1 - s0) / 4));
        const pontos = Array.from({ length: partes + 1 }, (_, k) => {
          const p = l.em(s0 + ((s1 - s0) * k) / partes, lado * (a.rua.pista / 2 + a.rua.calcada / 2));
          return this.no3(p.x, p.z);
        });
        this.passeios.push({ id: `calcada:${a.rua.id}:${lado}`, pontos, largura: a.rua.calcada - 0.5, ligaInicio: [], ligaFim: [] });
      }
    });
  }
}

const nomeDaVia = (r: Rua, volta: boolean): string => `${r.id}:${volta ? 'volta' : 'ida'}`;

const amostras = (l: Linha): NaLinha[] => Array.from({ length: Math.ceil(l.total) + 1 }, (_, i) => l.em(Math.min(l.total, i)));

const seCruzam = (a: Linha, b: Linha): boolean => amostras(a).some((p) => b.achar(p.x, p.z).longe < PERTO);

/** Quantos metros dois caminhos que saem do mesmo lugar andam um em cima do outro. */
function ateSeparar(a: Linha, b: Linha): number {
  const i = amostras(a).findIndex((p) => b.achar(p.x, p.z).longe > PERTO);
  return i < 0 ? a.total : i;
}

interface NoCruzamento {
  de: Braco;
  vira: -1 | 0 | 1;
}

/** Quem espera quando os dois querem passar. */
function cede(p: NoCruzamento, q: NoCruzamento, farol: boolean): boolean {
  if (!farol && !!p.de.rua.preferencial !== !!q.de.rua.preferencial) return !p.de.rua.preferencial;
  // de onde o outro vem, visto daqui: o rumo dos braços aponta para fora
  const lado = anguloEntre(p.de.rumo + Math.PI, q.de.rumo + Math.PI);
  if (Math.abs(lado) > 2.35) return p.vira === 1 && q.vira !== 1;
  if (farol) return false;
  // sem placa, a vez é de quem vem pela direita
  return lado > 0;
}
