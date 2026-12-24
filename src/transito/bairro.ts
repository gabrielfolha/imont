import type { V3 } from '../fisica/matematica';
import type { Passeio, RedeAPe, Travessia } from '../pessoas/mente/rede';
import { type Servico, ateOFim } from '../vida/servicos';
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
  /** Rotatória pequena: uma praça redonda de asfalto, com a ilha no meio. Roda-se em volta dela no sentido anti-horário. */
  roda?: { ilha: number; raio: number };
  /** Cruzamento largo: as ruas não apontam para o meio, cada uma acaba na sua boca a alguns metros dele. */
  largo?: boolean;
}

/** Uma medida para os dois lados, ou uma para cada: esquerda e direita de quem vai do começo ao fim da rua. */
type PorLado = number | readonly [esquerda: number, direita: number];
const doLado = (m: PorLado | undefined, lado: 1 | -1): number => (typeof m === 'number' ? m : (m?.[lado > 0 ? 0 : 1] ?? 0));

/** Uma rua entre dois nós. Com mão dupla, uma faixa para cada lado. */
export interface Rua {
  id: string;
  de: string;
  ate: string;
  /** Por onde o meio da pista passa entre os dois nós. */
  meio?: readonly P2[];
  /** De guia a guia, em metros. */
  pista: number;
  calcada: PorLado;
  /** Faixa de carro parado em cada lado. */
  vagas?: PorLado;
  /** O que se tira da calçada junto à guia, onde ficam postes e árvores. */
  postes?: number;
  maoUnica?: boolean;
  /** Quantos carros cabem lado a lado, na mão única. */
  faixas?: number;
  /** Metros de cada nó até a boca da rua, quando o cruzamento já vem desenhado. */
  bocas?: readonly [number, number];
  /** Quem chega por esta ponta espera a vez. */
  pare?: readonly [boolean, boolean];
  /** E nesta há PARE no chão. */
  placa?: readonly [boolean, boolean];
  preferencial?: boolean;
  limite?: number;
}

/** Uma rua vista do nó em que ela chega. */
interface Braco {
  rua: Rua;
  /** Este nó é o começo da rua. */
  comeca: boolean;
  /** Para fora do cruzamento, na direção da rua. */
  rumo: number;
  /** Para que lado do nó ela fica: é o que põe os braços em ordem. */
  volta: number;
  /** Metros do nó até onde a pista passa a ser só desta rua. */
  corte: number;
}

const RAIO_DA_ESQUINA = 2.6;
/** Da boca da rua até a faixa, largura da faixa, e da faixa até a linha de retenção. */
const ATE_FAIXA = 0.7;
const FAIXA = 3;
/** O passo de quem anda devagar, em m/s. */
const DEVAGAR_A_PE = 0.95;
const RETEM = 1.1;
/** Metros de rua livre que pedem faixa de pedestre nas pontas. */
const COM_FAIXA = 11;
/** Folga entre quem anda a pé e o muro, e largura de menos disto não é calçada. */
const MURO = 0.25;
const ESTREITA = 0.45;
/** Um carro não usa mais que isto da pista. */
const FAIXA_LARGA = 3.2;
/** Virar mais do que isto, em radianos, é voltar por onde se veio. */
export const MEIA_VOLTA = 2.6;
/** Dois carros mais perto que isto, de meio a meio, se encostam. */
const PERTO = 2.35;
const RUA_COMUM = 9.7;

/** Quem anda e quem desenha perguntam a altura ao chão: aqui só importa o mapa. */
const no3 = (x: number, z: number): V3 => [x, 0, z];

const esquerda = (r: number): P2 => [Math.cos(r), -Math.sin(r)];

/** Onde duas beiras se encontram: metros ao longo de cada rua. `a` é a meia largura da primeira; a segunda fica à esquerda dela. */
function esquina(giro: number, a: number, b: number): [number, number] | null {
  if (giro < 0.17 || giro > 2.9) return null;
  return [(a * Math.cos(giro) + b) / Math.sin(giro), (b * Math.cos(giro) + a) / Math.sin(giro)];
}

/** Segue de `de` a `ate` e mais tantos metros, reto. */
function esticar([ax, az]: P2, [bx, bz]: P2, metros: number): P2 {
  const l = Math.hypot(bx - ax, bz - az) || 1;
  return [bx + ((bx - ax) / l) * metros, bz + ((bz - az) / l) * metros];
}

/** Onde se encontram duas calçadas que entram no cruzamento, cada uma contra o rumo da sua rua. Se não se encontram, vai-se reto de uma à outra. */
function encontro([ax, az]: P2, ra: number, [bx, bz]: P2, rb: number): P2[] {
  const vira = Math.sin(ra - rb);
  if (Math.abs(vira) < 0.17) return [];
  const [dx, dz] = [bx - ax, bz - az];
  const s = (dz * Math.sin(rb) - dx * Math.cos(rb)) / vira;
  const t = (dz * Math.sin(ra) - dx * Math.cos(ra)) / vira;
  const longe = Math.hypot(dx, dz) * 2;
  return s > 0 && t > 0 && s < longe && t < longe ? [[ax - Math.sin(ra) * s, az - Math.cos(ra) * s]] : [];
}

/** Gira de um rumo ao outro sempre para a esquerda, de 0 a 2π. */
const giroAte = (a: number, b: number): number => ((b - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

/** Faz faixas de carro, cruzamentos, faróis, calçadas e faixas de pedestre a partir do desenho das ruas, em qualquer ângulo. */
export const montarBairro = (nos: readonly No[], ruas: readonly Rua[]): Bairro => ateOFim(tecerBairro(nos, ruas));

/** O mesmo, aos pedaços. */
export const tecerBairro = (nos: readonly No[], ruas: readonly Rua[]): Servico<Bairro> => new Construtor(nos, ruas).fazer();

class Construtor {
  private readonly vias = new Map<string, Via>();
  private readonly farois = new Map<string, Semaforo>();
  private readonly passeios: Passeio[] = [];
  private readonly travessias: Travessia[] = [];
  private readonly postes: PosteDeFarol[] = [];
  private readonly meios = new Map<string, Linha>();
  private readonly bracos = new Map<string, Braco[]>();
  private readonly doNo = new Map<string, Rua[]>();

  constructor(private readonly nos: readonly No[], private readonly ruas: readonly Rua[]) {}

  *fazer(): Servico<Bairro> {
    const no = new Map(this.nos.map((n) => [n.id, n]));
    for (const r of this.ruas) {
      const [a, b] = [no.get(r.de)!, no.get(r.ate)!];
      const todos: P2[] = [[a.x, a.z], ...(r.meio ?? []), [b.x, b.z]];
      // de lado, o caminho até o meio do nó entortaria a boca: ali a rua se estica reta para dentro do cruzamento
      if (r.bocas && r.bocas[0] > 0.01 && (a.roda || a.largo)) todos[0] = esticar(todos[2]!, todos[1]!, r.bocas[0]);
      if (r.bocas && r.bocas[1] > 0.01 && (b.roda || b.largo)) todos[todos.length - 1] = esticar(todos.at(-3)!, todos.at(-2)!, r.bocas[1]);
      this.meios.set(r.id, new Linha(todos));
      for (const id of new Set([r.de, r.ate])) (this.doNo.get(id) ?? this.doNo.set(id, []).get(id)!).push(r);
      yield;
    }
    for (const n of this.nos) this.bracos.set(n.id, this.bracosDe(n));
    for (const r of this.ruas) yield this.asfaltar(r);
    for (const n of this.nos) yield* this.cruzar(n);
    yield* this.cruzarVizinhos();
    for (const n of this.nos) yield this.calcar(n);
    const aPe: RedeAPe = { passeios: this.passeios, travessias: this.travessias };
    return { vias: this.vias, farois: this.farois, aPe, postes: this.postes };
  }

  private bracosDe(n: No): Braco[] {
    const saida: Braco[] = [];
    for (const rua of this.doNo.get(n.id) ?? []) {
      const l = this.meios.get(rua.id)!;
      if (rua.de === n.id) saida.push({ rua, comeca: true, rumo: l.em(0).rumo, volta: 0, corte: 0 });
      if (rua.ate === n.id) saida.push({ rua, comeca: false, rumo: l.em(l.total).rumo + Math.PI, volta: 0, corte: 0 });
    }
    for (const b of saida) b.corte = b.rua.bocas?.[b.comeca ? 0 : 1] ?? 0;
    for (const b of saida) {
      b.volta = b.rumo;
      if (!n.roda && !n.largo) continue;
      // a rua chega de lado: vale onde a boca está, visto do meio (e, com duas pistas lado a lado, um pouco adiante dela)
      const l = this.meios.get(b.rua.id)!;
      const s = b.corte + (n.largo ? 10 : 0);
      const p = l.em(b.comeca ? s : l.total - s);
      b.volta = Math.atan2(p.x - n.x, p.z - n.z);
    }
    saida.sort((a, b) => giroAte(0, a.volta) - giroAte(0, b.volta));
    if (saida.length < 2) return saida;
    saida.forEach((a, i) => {
      if (a.rua.bocas) return;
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

  /** Esta rua tem faixa de pedestre neste nó? Num pedacinho entre dois cruzamentos não cabe. */
  private temFaixa(no: string, rua: Rua): boolean {
    return this.bracos.get(no)!.length > 2 && this.livre(rua) > COM_FAIXA;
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
    for (const { volta, faixa, direita, largura } of faixasDe(rua)) {
      const linha = this.linhaDe(rua, volta, direita, c0, l.total - c1);
      const [entra, sai] = volta ? [rua.ate, rua.de] : [rua.de, rua.ate];
      const faixas: Via['faixas'][number][] = [];
      if (this.temFaixa(entra, rua)) faixas.push({ travessia: `faixa:${rua.id}:${entra}`, s: ATE_FAIXA - RETEM, fim: ATE_FAIXA + FAIXA });
      if (this.temFaixa(sai, rua)) faixas.push({ travessia: `faixa:${rua.id}:${sai}`, s: linha.total - ATE_FAIXA - FAIXA - RETEM, fim: linha.total - ATE_FAIXA });
      const id = nomeDaVia(rua, volta, faixa);
      const [esquerda, aDireita] = rua.maoUnica ? [nomeDaVia(rua, false, faixa + 1), nomeDaVia(rua, false, faixa - 1)] : [nomeDaVia(rua, !volta), null];
      const guia = rua.pista / 2 - direita;
      const parado = (lado: 1 | -1) => (doLado(rua.vagas, lado) ? CARRO_NA_GUIA : 0);
      const ultima = !!rua.maoUnica && faixa === quantasFaixas(rua) - 1;
      const livre = { direita: faixa ? Infinity : guia - parado(volta ? 1 : -1), esquerda: ultima ? rua.pista / 2 + direita - parado(1) : Infinity };
      this.vias.set(id, { id, linha, largura, guia, livre, calcada: doLado(rua.calcada, volta ? 1 : -1), limite: rua.limite ?? RUA_COMUM, depois: [], faixas, aoLado: { esquerda, direita: faixa > 0 ? aDireita : null, mesmoSentido: !!rua.maoUnica } });
    }
  }

  private *cruzar(n: No): Servico {
    const bracos = this.bracos.get(n.id)!;
    if (bracos.length < 2) return;
    const farol = n.farol && bracos.length > 2 ? this.semaforo(n, bracos) : null;
    const novas: { via: Via; de: Braco; entra: string; vira: Passagem['vira']; saida: string }[] = [];
    for (const de of bracos) {
      if (de.rua.maoUnica && de.comeca) continue;
      const nDe = quantasFaixas(de.rua);
      for (let k = 0; k < nDe; k++) {
        const entrada = this.vias.get(nomeDaVia(de.rua, de.comeca, k))!;
        const opcoes = bracos.flatMap((para) => {
          if (para === de || (para.rua.maoUnica && !para.comeca)) return [];
          const giro = n.roda ? giroAte(de.volta, para.volta) - Math.PI : anguloEntre(entrada.linha.em(entrada.linha.total).rumo, para.rumo);
          // voltar pela outra pista da avenida é virar à esquerda, por pouco que as duas não sejam paralelas
          return [{ para, vira: (Math.abs(giro) < 0.5 ? 0 : giro > 0 || (n.largo && giro < -MEIA_VOLTA) ? 1 : -1) as Passagem['vira'] }];
        });
        const depois: string[] = [];
        // cada faixa vira para o lado dela; se dali não há saída, vale qualquer uma
        const minhas = opcoes.filter((o) => (o.vira === -1 ? k === 0 : o.vira === 1 ? k === nDe - 1 : true));
        for (const { para, vira } of minhas.length ? minhas : opcoes) {
          const nPara = quantasFaixas(para.rua);
          const nova = vira === 1 ? Math.max(0, nPara - nDe + k) : Math.min(k, nPara - 1);
          const saida = this.vias.get(nomeDaVia(para.rua, !para.comeca, nova))!;
          const id = `${n.id}:${entrada.id}>${saida.id}`;
          const [chega, vai] = [entrada.linha.em(entrada.linha.total), saida.linha.em(0)];
          const linha = new Linha(n.roda ? emVoltaDaIlha(n, chega, vai) : curva(chega, vai));
          novas.push({ via: { id, linha, largura: 3, guia: 9, calcada: 0, limite: Math.min(entrada.limite, saida.limite), depois: [saida.id], faixas: [] }, de, entra: entrada.id, vira, saida: saida.id });
          depois.push(id);
        }
        this.vias.set(entrada.id, { ...entrada, depois });
      }
    }
    for (const p of novas) {
      const cruza: { via: string; cede: boolean }[] = [];
      const junto: { via: string; ate: number }[] = [];
      for (const q of novas) {
        if (q === p) continue;
        if (q.entra === p.entra) junto.push({ via: q.via.id, ate: ateSeparar(p.via.linha, q.via.linha) });
        else if (q.saida === p.saida || seCruzam(p.via.linha, q.via.linha)) cruza.push({ via: q.via.id, cede: n.roda ? cedeNaRoda(p.de, q.de) : cede(p, q, !!farol) });
      }
      const passa: Passagem = { cruzamento: n.id, vira: p.vira, grupo: farol ? p.de.rua.id + (p.de.comeca ? ':0' : ':1') : null, cruza, junto, ...(n.roda && { saiEm: p.vira < 0 ? -28 : p.via.linha.total * 0.6 }) };
      if (!farol && !n.roda) {
        if (p.de.rua.placa?.[p.de.comeca ? 0 : 1]) passa.pare = true;
        if (cruza.some((q) => q.cede)) passa.olha = true;
      }
      this.vias.set(p.via.id, { ...p.via, passa });
      yield;
    }
  }

  /** Onde um cruzamento cola no outro (praça, rotatória), quem passa num também atravessa o caminho do outro. */
  private *cruzarVizinhos(): Servico {
    const passagens = [...this.vias.values()].filter((v) => v.passa).map((via) => ({ via, meio: via.linha.em(via.linha.total / 2), raio: via.linha.total / 2 }));
    // em ordem de oeste para leste, cada uma só olha as que começam perto dela
    passagens.sort((a, b) => a.meio.x - b.meio.x);
    const maior = passagens.reduce((m, p) => Math.max(m, p.raio), 0);
    for (const [i, { via: p, meio, raio }] of passagens.entries()) {
      yield;
      for (let k = i + 1; k < passagens.length; k++) {
        const { via: q, meio: m, raio: r } = passagens[k]!;
        if (m.x - meio.x > raio + maior + PERTO) break;
        if (q.passa!.cruzamento === p.passa!.cruzamento || Math.hypot(m.x - meio.x, m.z - meio.z) > raio + r + PERTO) continue;
        const segue = [p, q].some((x) => this.vias.get(x.depois[0]!)!.depois.includes((x === p ? q : p).id));
        if (segue || !seCruzam(p.linha, q.linha)) continue;
        for (const [x, y] of [[p.id, q.id], [q.id, p.id]] as const) {
          const v = this.vias.get(x)!;
          this.vias.set(x, { ...v, passa: { ...v.passa!, cruza: [...v.passa!.cruza, { via: y, cede: false }] } });
        }
      }
    }
  }

  /** Metros de rua entre as duas bocas. */
  private livre(rua: Rua): number {
    return this.meios.get(rua.id)!.total - this.corte(rua.de, rua, true) - this.corte(rua.ate, rua, false);
  }

  /** Ruas que se olham de frente abrem juntas; quem anda a pé tem um tempo só dele. */
  private semaforo(n: No, bracos: readonly Braco[]): Semaforo {
    const { verde, pes, atraso } = n.farol!;
    const grupo = (b: Braco) => b.rua.id + (b.comeca ? ':0' : ':1');
    // por onde só se sai não precisa de verde
    const restam = bracos.filter((b) => !(b.rua.maoUnica && b.comeca));
    const fases: Fase[] = [];
    while (restam.length) {
      const a = restam.shift()!;
      const i = restam.findIndex((b) => Math.abs(anguloEntre(a.rumo, b.rumo)) > 2.35);
      const par = i < 0 ? [a] : [a, ...restam.splice(i, 1)];
      fases.push({ verdes: par.map(grupo), pes: [], verde });
    }
    const comFaixa = bracos.filter((b) => this.temFaixa(n.id, b.rua));
    // numa rua larga o boneco fica aberto mais tempo: quem anda devagar também tem de caber nele
    const larga = Math.max(0, ...comFaixa.map((b) => b.rua.pista + 1.1));
    fases.push({ verdes: [], pes: comFaixa.map((b) => `faixa:${b.rua.id}:${n.id}`), verde: Math.max(pes, larga / DEVAGAR_A_PE + 1.5) });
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

  /** Metros do nó até o meio da faixa de pedestre. */
  private meioDaFaixa(b: Braco, no: string): number {
    return b.corte + (this.temFaixa(no, b.rua) ? ATE_FAIXA + FAIXA / 2 : 0);
  }

  /** Ponto no meio da calçada de um braço, na altura da faixa. `lado` 1 é a esquerda de quem sai do nó. */
  private naCalcada(b: Braco, no: string, lado: 1 | -1, fora = this.passeio(b, lado).fora): P2 {
    const l = this.meios.get(b.rua.id)!;
    const d = this.meioDaFaixa(b, no);
    const p: NaLinha = l.em(b.comeca ? d : l.total - d, b.comeca ? lado * fora : -lado * fora);
    return [p.x, p.z];
  }

  /** Por onde se anda a pé deste lado do braço: metros do meio da rua até o meio do caminho, e a largura dele. */
  private passeio(b: Braco, lado: 1 | -1): { fora: number; largura: number } {
    return passeioDe(b.rua, b.comeca ? lado : lado === 1 ? -1 : 1);
  }

  /** Calçadas dos dois lados de cada rua, a volta de cada esquina e as faixas. */
  private calcar(n: No): void {
    const bracos = this.bracos.get(n.id)!;
    const ponta = (b: Braco, lado: 1 | -1): string => `calcada:${b.rua.id}:${b.comeca ? lado : -lado}`;
    bracos.forEach((a, i) => {
      const b = bracos[(i + 1) % bracos.length]!;
      const faixa = `faixa:${a.rua.id}:${n.id}`;
      const [pa, pb] = [this.passeio(a, 1), this.passeio(b, -1)];
      if (this.temFaixa(n.id, a.rua) && pa.largura > ESTREITA && this.passeio(a, -1).largura > ESTREITA) {
        const beira = a.rua.pista / 2 + 0.55;
        const [p, q] = [this.naCalcada(a, n.id, 1, beira), this.naCalcada(a, n.id, -1, beira)];
        this.travessias.push({ id: faixa, pontos: [no3(...p), no3(...q)], largura: FAIXA });
      }
      if (bracos.length > 1 && pa.largura > ESTREITA && pb.largura > ESTREITA) {
        const [ka, kb] = [pa.fora, pb.fora];
        const giro = giroAte(a.rumo, b.rumo);
        const e = esquina(giro, ka, kb)?.[0] ?? 0;
        const [lx, lz] = esquerda(a.rumo);
        const canto: P2 = [n.x + lx * ka + Math.sin(a.rumo) * e, n.z + lz * ka + Math.cos(a.rumo) * e];
        const [sai, chega] = [this.naCalcada(a, n.id, 1), this.naCalcada(b, n.id, -1)];
        const volta = n.roda ? arco(n, n.roda.raio + MURO + Math.min(pa.largura, pb.largura) / 2, sai, chega) : n.largo ? encontro(sai, a.rumo, chega, b.rumo) : [canto];
        const pontos = [sai, ...volta, chega].map((p) => no3(...p));
        const com = (b2: Braco) => (this.temFaixa(n.id, b2.rua) ? [`faixa:${b2.rua.id}:${n.id}`] : []);
        this.passeios.push({ id: `esquina:${n.id}:${i}`, pontos, largura: Math.min(pa.largura, pb.largura), ligaInicio: [ponta(a, 1), ...com(a)], ligaFim: [ponta(b, -1), ...com(b)] });
      }
      if (!a.comeca) return;
      // a calçada inteira da rua sai do nó em que ela começa
      const l = this.meios.get(a.rua.id)!;
      const outro = this.bracos.get(a.rua.ate)!.find((o) => o.rua === a.rua && !o.comeca)!;
      const [s0, s1] = [this.meioDaFaixa(a, n.id), l.total - this.meioDaFaixa(outro, a.rua.ate)];
      for (const lado of [1, -1] as const) {
        const { fora, largura } = passeioDe(a.rua, lado);
        if (largura <= ESTREITA || s1 - s0 < 0.05) continue;
        const partes = Math.max(1, Math.ceil((s1 - s0) / 4));
        const pontos = Array.from({ length: partes + 1 }, (_, k) => {
          const p = l.em(s0 + ((s1 - s0) * k) / partes, lado * fora);
          return no3(p.x, p.z);
        });
        this.passeios.push({ id: `calcada:${a.rua.id}:${lado}`, pontos, largura, ligaInicio: [], ligaFim: [] });
      }
    });
  }
}

/** Até onde vai, a partir da guia, um carro parado um pouco torto, em metros. */
const CARRO_NA_GUIA = 2.35;

const nomeDaVia = (r: Rua, volta: boolean, faixa = 0): string => `${r.id}:${volta ? 'volta' : 'ida'}${faixa ? faixa + 1 : ''}`;

function passeioDe(r: Rua, lado: 1 | -1): { fora: number; largura: number } {
  const [dentro, fora] = [r.postes ?? MURO, doLado(r.calcada, lado) - MURO];
  return { fora: r.pista / 2 + (dentro + fora) / 2, largura: fora - dentro };
}

const quantasFaixas = (r: Rua): number => (r.maoUnica ? Math.max(1, Math.min(r.faixas ?? 1, Math.floor((r.pista - doLado(r.vagas, 1) - doLado(r.vagas, -1)) / 2.6))) : 1);

/** As faixas de carro da rua, da direita para a esquerda: a que distância do meio fica cada uma, e a largura dela. */
function faixasDe(r: Rua): { volta: boolean; faixa: number; direita: number; largura: number }[] {
  const [e, d] = [r.pista / 2 - doLado(r.vagas, 1), r.pista / 2 - doLado(r.vagas, -1)];
  if (!r.maoUnica) {
    // com carro parado de um lado só, os dois sentidos dividem o que sobra
    const meia = (e + d) / 2;
    return [{ volta: false, faixa: 0, direita: d - meia / 2, largura: meia }, { volta: true, faixa: 0, direita: e - meia / 2, largura: meia }];
  }
  const n = quantasFaixas(r);
  const largura = n > 1 ? (e + d) / n : Math.min(FAIXA_LARGA, e + d);
  return Array.from({ length: n }, (_, faixa) => ({ volta: false, faixa, direita: d - largura * (faixa + 0.5), largura }));
}

const amostras = (l: Linha): NaLinha[] => Array.from({ length: Math.ceil(l.total) + 1 }, (_, i) => l.em(Math.min(l.total, i)));

const seCruzam = (a: Linha, b: Linha): boolean => amostras(a).some((p) => b.achar(p.x, p.z).longe < PERTO);

/** Quantos metros dois caminhos que saem do mesmo lugar andam um em cima do outro. */
function ateSeparar(a: Linha, b: Linha): number {
  const i = amostras(a).findIndex((p) => b.achar(p.x, p.z).longe > PERTO);
  return i < 0 ? a.total : i;
}

/** Pontos a este raio do nó, de um lado ao outro, sempre para a esquerda de quem olha para fora. */
function arco(n: No, raio: number, de: P2, ate: P2): P2[] {
  const [a, b] = [Math.atan2(de[0] - n.x, de[1] - n.z), Math.atan2(ate[0] - n.x, ate[1] - n.z)];
  const giro = giroAte(a, b);
  const partes = Math.max(1, Math.round(giro / 0.3));
  return Array.from({ length: partes - 1 }, (_, i): P2 => {
    const r = a + (giro * (i + 1)) / partes;
    return [n.x + Math.sin(r) * raio, n.z + Math.cos(r) * raio];
  });
}

/** Quanto da volta se gasta para entrar no anel, e para sair dele, em radianos. */
const ENTRA_NA_RODA = 0.62;

/** Entra pela direita, roda em volta da ilha no sentido anti-horário e sai pela direita. */
function emVoltaDaIlha(n: No, chega: NaLinha, vai: NaLinha): P2[] {
  const { ilha, raio } = n.roda!;
  const r = ilha + (raio - ilha) * 0.52;
  const [a, b] = [Math.atan2(chega.x - n.x, chega.z - n.z), Math.atan2(vai.x - n.x, vai.z - n.z)];
  const giro = giroAte(a, b);
  const noAnel = (g: number): NaLinha => ({ x: n.x + Math.sin(a + g) * r, z: n.z + Math.cos(a + g) * r, rumo: a + g + Math.PI / 2 });
  if (giro < ENTRA_NA_RODA * 2 + 0.2) return curva(chega, vai);
  const [g0, g1] = [ENTRA_NA_RODA, giro - ENTRA_NA_RODA];
  const partes = Math.max(1, Math.ceil((g1 - g0) / 0.2));
  const anel = Array.from({ length: partes - 1 }, (_, i): P2 => {
    const p = noAnel(g0 + ((g1 - g0) * (i + 1)) / partes);
    return [p.x, p.z];
  });
  return [...curva(chega, noAnel(g0), 8), ...anel, ...curva(noAnel(g1), vai, 8)];
}

/** Na rotatória a vez é de quem já vem rodando: quem chegou pela entrada anterior passa na frente desta. */
const cedeNaRoda = (p: Braco, q: Braco): boolean => giroAte(q.volta, p.volta) < giroAte(p.volta, q.volta);

interface NoCruzamento {
  de: Braco;
  vira: -1 | 0 | 1;
}

/** Quem espera quando os dois querem passar. */
function cede(p: NoCruzamento, q: NoCruzamento, farol: boolean): boolean {
  const [paraP, paraQ] = [p, q].map(({ de }) => !!de.rua.pare?.[de.comeca ? 0 : 1]);
  if (!farol && paraP !== paraQ) return paraP!;
  if (!farol && !!p.de.rua.preferencial !== !!q.de.rua.preferencial) return !p.de.rua.preferencial;
  // de onde o outro vem, visto daqui: o rumo dos braços aponta para fora
  const lado = anguloEntre(p.de.rumo + Math.PI, q.de.rumo + Math.PI);
  if (Math.abs(lado) > 2.35) return p.vira === 1 && q.vira !== 1;
  if (farol) return false;
  // sem placa, a vez é de quem vem pela direita
  return lado > 0;
}
