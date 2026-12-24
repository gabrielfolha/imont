import type { Mesh } from 'three';
import type { Cercado } from '../cenario/construcao/frentes';
import { type Fatia, Malha, type MateriaisMalha, type Peca } from '../cenario/malha';
import { Quebrados } from '../cenario/quebra/quebrados';
import { type Fio, type Vao } from '../cenario/rua/fiacao';
import { type Pe, fiosDoRamal, fiosEntre } from '../cenario/rua/postes';
import type { Mundo } from '../fisica/mundo';
import type { Objeto } from '../mapa/objetos';
import { sorteio } from '../mapa/sorteio';
import { type Forma2, vistoDeCima } from '../pessoas/mente/plano';
import type { Quebra } from '../quebra/quebra';
import type { Canteiro, Derrubavel } from '../transito/ponto3d';
import { ChaoLembrado } from './chao-lembrado';
import { type PecasCruas, type Solta, type Soltas, type VaoNaRua, desenharDoCercado, desenharSolta, fatiasDe, objetosDe, objetosDoCercado } from './soltas';
import { semente } from './trechos';

/** A menos de `entra` metros de quem joga a coisa tem corpo na física; a mais de `sai`, é só desenho; a menos de `ja`, entra na hora. */
const PERTO = { entra: 60, sai: 85, ja: 26 };
/** Quanto quem joga anda até se olhar em volta de novo, em metros, e quantas coisas ganham corpo por quadro. */
const [MUDOU, POR_QUADRO] = [4, 8];

/** O desenho de longe e o de perto de um bloco são malhas diferentes, e um pode estar montado junto com o outro. */
type Versao = 'longe' | 'perto';

interface NasMalhas {
  peca: Peca;
  trechos: Record<Versao, readonly Fatia[]>;
  /** Quem desenha o que cai já a conhece. */
  conhecida: boolean;
}

/** Uma coisa em pé na cidade, com o desenho e os corpos dela. */
export interface DaRua extends NasMalhas {
  chave: string;
  objetos: readonly Objeto[];
  dentro: boolean;
  /** De que fecho este pedaço é, com os corpos de todos os dele. */
  fecho?: readonly [chave: string, objetos: readonly Objeto[]];
}

interface FiosDaRua extends NasMalhas {
  chave: string;
  vao: Vao;
}

interface Pedaco {
  coisas: DaRua[];
  /** Os pedaços dos muros da frente, um depois do outro. */
  muros: DaRua[];
  vaos: FiosDaRua[];
}

const semTrechos = (): NasMalhas['trechos'] => ({ longe: [], perto: [] });
const lugar = (...n: number[]) => n.map((v) => v.toFixed(2)).join('|');

/**
 * O que se derruba nas ruas da cidade. Longe é só desenho, no meio das malhas do bloco; perto de quem joga cada coisa
 * ganha um corpo, e a que alguém acerta é desenhada de novo, sozinha. O bloco pode sair e voltar: o que caiu continua caído.
 */
export class RuaQueQuebra implements Canteiro {
  readonly quebrados: Quebrados;
  private readonly pedacos = new Map<string, Pedaco>();
  /** O que alguém já tirou do lugar em blocos que foram embora. */
  private readonly mexidas = new Map<string, DaRua>();
  private readonly fiosMexidos = new Map<string, FiosDaRua>();
  /** Os corpos de cada fecho com algum pedaço fora do lugar: quem volta tem de continuar vizinho de quem caiu. */
  private readonly fechosMexidos = new Map<string, readonly Objeto[]>();
  /** Quem está perto e ainda espera um corpo, do mais perto para o mais longe. */
  private fila: { c: DaRua; d: number }[] = [];
  private olhou = { x: Infinity, z: 0 };
  private vistos: { versao: number; formas: Forma2[] } = { versao: -1, formas: [] };

  /** `dentro` é o chão de quem tem andares, como o lote do restaurante; nulo fora dele. */
  constructor(private readonly mundo: Mundo, private readonly quebra: Quebra, private readonly unicos: MateriaisMalha, dentro: (x: number, z: number) => number | null = () => null) {
    const rua = new ChaoLembrado((x, z) => mundo.alturaAbaixo(x, 600, z, 800));
    this.quebrados = new Quebrados((x, z) => dentro(x, z) ?? rua.altura(x, z));
    this.quebrados.ligar(quebra);
  }

  /** O bloco apareceu. `placas` é a malha das placas dele, que não muda de perto. */
  entrou(bloco: string, x0: number, z0: number, soltas: Soltas, placas?: Mesh): void {
    const coisas = soltas.coisas.map((s) => this.coisa(s, x0, z0));
    for (const p of placas ? soltas.placas : []) {
      const c = this.coisa({ nome: 'placa', ...p }, x0, z0);
      c.trechos.longe = [{ malha: placas!, inicio: p.inicio, total: p.total }];
      coisas.push(c);
    }
    this.por(bloco, { coisas, muros: soltas.cercados.flatMap((c) => this.cercado(c, x0, z0)), vaos: soltas.vaos.map((v) => this.fios(v)) });
  }

  /** Coisas com o desenho e o corpo já prontos, que entram e saem por outra conta que não a dos blocos. O mesmo `nome` é o mesmo lugar: o que caiu ali continua caído. */
  plantar(nome: string, prontas: readonly Derrubavel[]): void {
    const coisas = prontas.map(({ objeto, peca }, n) => {
      const c = this.lembrar(`${nome}|${n}`, () => ({ peca, objetos: [objeto] }));
      c.trechos = { longe: peca.fatias, perto: [] };
      return c;
    });
    this.por(nome, { coisas, muros: [], vaos: [] });
  }

  private por(bloco: string, p: Pedaco): void {
    this.pedacos.set(bloco, p);
    const novo = (c: NasMalhas) => !c.conhecida;
    const inteiras = [...p.coisas, ...p.muros];
    this.quebrados.registrar({ derrubaveis: inteiras.filter(novo).map((c) => c.peca), vaos: p.vaos.filter(novo).map((c) => c.vao), alvenarias: [] });
    for (const c of [...inteiras, ...p.vaos]) {
      c.conhecida = true;
      this.arrumar(c);
    }
    for (const c of inteiras) this.quebrados.mostrar(c.peca, true);
    this.olhou.x = Infinity;
  }

  /** Uma das versões do desenho do bloco ficou pronta. `malhas` vão na ordem do obreiro. */
  desenhou(bloco: string, versao: Versao, malhas: readonly Mesh[], pecas: PecasCruas): void {
    const p = this.pedacos.get(bloco);
    if (!p) return;
    const por = (lista: readonly NasMalhas[], de: PecasCruas['coisas']) => lista.forEach((c, n) => {
      if (n >= de.ate.length) return;
      c.trechos[versao] = fatiasDe(de, n, malhas);
      this.arrumar(c);
    });
    por(p.coisas, pecas.coisas);
    por(p.muros, pecas.muros);
    por(p.vaos, pecas.vaos);
  }

  /** O bloco ficou longe e o desenho de perto foi embora. */
  apagou(bloco: string): void {
    const p = this.pedacos.get(bloco);
    for (const c of p ? [...p.coisas, ...p.muros, ...p.vaos] : []) {
      c.trechos.perto = [];
      this.arrumar(c);
    }
  }

  /** O bloco, ou o que se plantou com este nome, saiu. O que estava caído nele fica guardado, sem aparecer. */
  saiu(bloco: string): void {
    const p = this.pedacos.get(bloco);
    if (!p) return;
    this.pedacos.delete(bloco);
    const { quebrados } = this;
    const inteiras = [...p.coisas, ...p.muros];
    for (const c of inteiras) this.recolher(c);
    const [ficam, saem] = [inteiras.filter((c) => this.mexeram(c)), inteiras.filter((c) => !this.mexeram(c))];
    const [presos, soltos] = [p.vaos.filter((v) => !quebrados.tem(v.peca)), p.vaos.filter((v) => quebrados.tem(v.peca))];
    quebrados.largar({ derrubaveis: saem.map((c) => c.peca), vaos: presos.map((v) => v.vao), alvenarias: [] });
    for (const c of [...ficam, ...soltos]) {
      c.trechos = semTrechos();
      this.arrumar(c);
    }
    for (const c of ficam) {
      quebrados.mostrar(c.peca, false);
      this.mexidas.set(c.chave, c);
    }
    for (const c of ficam) if (c.fecho) this.fechosMexidos.set(...c.fecho);
    for (const v of soltos) this.fiosMexidos.set(v.chave, v);
    this.olhou.x = Infinity;
  }

  /** Onde está quem joga: as coisas em volta ganham corpo, e as que ficaram para trás o perdem. */
  seguir(x: number, z: number): void {
    if (Math.hypot(x - this.olhou.x, z - this.olhou.z) > MUDOU) {
      this.olhou = { x, z };
      this.fila = [];
      for (const p of this.pedacos.values()) {
        for (const lista of [p.coisas, p.muros]) for (const c of lista) {
          const d = Math.hypot(c.peca.x - x, c.peca.z - z);
          if (!c.dentro && d < PERTO.entra) this.fila.push({ c, d });
          else if (c.dentro && d > PERTO.sai) this.recolher(c);
        }
      }
      this.fila.sort((a, b) => a.d - b.d);
    }
    for (let n = 0; this.fila.length > 0 && (n < POR_QUADRO || this.fila[0]!.d < PERTO.ja); n++) this.encorpar(this.fila.shift()!.c);
  }

  /** Os portões inteiros a menos de `raio` metros deste ponto, de carro ou de gente. */
  portoes(x: number, z: number, raio: number): DaRua[] {
    return [...this.pedacos.values()].flatMap((p) => p.muros.filter((c) => c.peca.nome === 'portao' && c.dentro && Math.hypot(c.peca.x - x, c.peca.z - z) < raio + (c.peca.meio ?? 0) && !this.mexeram(c)));
  }

  /** Quantas coisas de perto ainda não seguram um carro. */
  get falta(): number {
    return this.fila.length;
  }

  /** Um quadro. `entre` é quanto do último passo da física já se vê. */
  atualizar(dt: number, entre: number): void {
    this.quebrados.atualizar(dt, entre);
  }

  /** Atrás da tela de abertura: mostra um de cada efeito à placa de vídeo e faz as contas de uma queda, para a primeira de verdade não engasgar. */
  ensaiar(sim: boolean): void {
    this.quebrados.ensaiar(sim);
    if (!sim) return;
    const [a, b]: [Pe, Pe] = [{ x: 0, y: 0, z: 0, dx: 1, dz: 0 }, { x: 0, y: 0, z: 30, dx: 1, dz: 0 }];
    for (const s of [{ ...a, nome: 'arvore', especie: 'sibipiruna', porte: 1 }, { ...a, nome: 'poste', ordem: 1 }, { ...a, nome: 'lixeira' }] satisfies Solta[]) this.quebrados.ensaiarQueda(this.redesenhar(s, 0, 0), fiosEntre(a, b));
  }

  /** Troncos e postes caídos, vistos de cima: o que o trânsito e quem anda precisam contornar. */
  get caidos(): readonly Forma2[] {
    const { quebra } = this;
    if (this.vistos.versao !== quebra.versao) {
      const formas = [...quebra.mexidos.values()].filter((m) => m.solto && m.parado && m.reacao.fica).flatMap((m) => quebra.resta(m.objeto)).map(vistoDeCima);
      this.vistos = { versao: quebra.versao, formas };
    }
    return this.vistos.formas;
  }

  // ---- cada coisa

  private coisa(s: Solta, x0: number, z0: number): DaRua {
    return this.lembrar(`${s.nome}|${lugar(s.x, s.z)}`, () => ({ peca: { nome: s.nome, x: s.x, z: s.z, dx: s.dx, dz: s.dz, fatias: [], refazer: s.nome === 'placa' ? undefined : () => this.redesenhar(s, x0, z0) }, objetos: objetosDe(s) }));
  }

  private cercado(c: Cercado, x0: number, z0: number): DaRua[] {
    const chave = lugar(c.x, c.z, c.dx);
    const objetos = this.fechosMexidos.get(chave) ?? objetosDoCercado(c);
    this.fechosMexidos.delete(chave);
    return c.trechos.map((t, n) => {
      const meio = (t.x0 + t.x1) / 2;
      const [x, z] = [c.x + c.dx * meio, c.z + c.dz * meio];
      return this.lembrar(`${t.nome}|${lugar(x, z)}|${n}`, () => ({
        peca: { nome: t.nome, x, z, dx: c.dx, dz: c.dz, meio: (t.x1 - t.x0) / 2, fatias: [], refazer: () => this.sozinha(x0, z0, (m) => desenharDoCercado(m, c, t)) }, objetos: [objetos[n]!], fecho: [chave, objetos],
      }));
    });
  }

  /** A que alguém já mexeu e que foi embora com o lugar dela ou, se não houver, uma nova. */
  private lembrar(chave: string, nova: () => Pick<DaRua, 'peca' | 'objetos' | 'fecho'>): DaRua {
    const ja = this.mexidas.get(chave);
    this.mexidas.delete(chave);
    return ja ?? { chave, ...nova(), dentro: false, conhecida: false, trechos: semTrechos() };
  }

  private fios({ de, ate, casa }: VaoNaRua): FiosDaRua {
    const chave = lugar(de.x, de.z, ...(ate ? [ate.x, ate.z] : casa!));
    const ja = this.fiosMexidos.get(chave);
    this.fiosMexidos.delete(chave);
    if (ja) return ja;
    const peca: Peca = { nome: 'fio', x: de.x, z: de.z, dx: 1, dz: 0, fatias: [] };
    // quase nenhum fio cai: por onde ele passa só é contado quando cai
    let fios: readonly Fio[] | null = null;
    const contar = () => (ate ? fiosEntre(de, ate) : fiosDoRamal(de as Pe, casa!, sorteio(semente(casa![0] * 10, casa![2] * 10))));
    return { chave, peca, conhecida: false, trechos: semTrechos(), vao: { postes: [de, ate], peca, get fios() { return (fios ??= contar()); } } };
  }

  /** A mesma coisa, desenhada sozinha: os números das malhas do bloco já estão só na placa de vídeo. */
  private redesenhar(s: Solta, x0: number, z0: number): readonly Fatia[] {
    return this.sozinha(x0, z0, (m) => desenharSolta(m, s));
  }

  private sozinha(x0: number, z0: number, desenhar: (m: Malha) => void): readonly Fatia[] {
    const m = new Malha();
    m.em({ x: -x0, z: -z0, dx: 1, dz: 0 }, () => desenhar(m));
    const grupo = m.montar(this.unicos);
    grupo.position.set(x0, 0, z0);
    grupo.updateMatrixWorld(true);
    return m.derrubaveis[0]!.fatias;
  }

  private arrumar({ peca, trechos }: NasMalhas): void {
    const fatias = [...trechos.longe, ...trechos.perto];
    if (this.quebrados.tem(peca)) this.quebrados.redesenhou(peca, fatias);
    else peca.fatias = fatias;
  }

  /** Alguém já a tirou do lugar. */
  mexeram({ peca, objetos }: DaRua): boolean {
    return this.quebrados.tem(peca) || objetos.some((o) => this.quebra.mexidos.has(o));
  }

  private encorpar(c: DaRua): void {
    c.dentro = true;
    for (const o of c.objetos) if (!this.quebra.mexidos.has(o)) this.mundo.por(o);
  }

  /** O que já saiu do lugar guarda o corpo: é ele que diz onde está. */
  private recolher(c: DaRua): void {
    if (!c.dentro) return;
    c.dentro = false;
    for (const o of c.objetos) if (!this.quebra.mexidos.has(o)) this.mundo.tirarObjeto(o);
  }
}
