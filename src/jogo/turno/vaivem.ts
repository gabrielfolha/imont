import type { CarroDaRua } from '../../fisica/frota';
import type { V3 } from '../../fisica/matematica';
import type { Pose } from '../../mapa/vaga';
import { contornoDe } from '../arredores';
import type { Ponto } from './caminho';
import { Chofer, caminhoBarrado } from './chofer';
import { FIM_DA_FAIXA, lugarNaFaixa, naFaixa } from './faixa';
import { comoObjeto } from './frota';
import { dentroDo } from './lugar';
import type { MundoDoTurno } from './mundo';
import type { Porta } from './porta';
import { ateAFaixa, naGuia, nascente, ruaAfora, saindo } from './rua';
import type { Turno } from './turno';
import type { Visita } from './visita';

/** Mais perto que isto (m), quem está a pé vê o carro sumir. */
const DE_PERTO = 14;
/** O carro que chega espera até isto (s) para não aparecer do nada na frente de quem olha. */
const SEM_OLHAR = 6;
/** Só aparece mais um com quem anda na rua a mais que isto (m). Dos parados cuida a `nascente`. */
const LONGE_DO_OUTRO = 13;
/** Do fim do caminho, os metros em que ele já está no lote, devagar. */
const DO_PORTAO = FIM_DA_FAIXA + 6;
/** Encostado na guia, chama com um toquinho; dali em diante, de tempos em tempos, cada vez mais bravo. */
const CHAMA = 12;
const DE_NOVO = 25;
/** Mais perto que isto (m) da curva do portão, já não dá para trocar de linha. */
const TROCA_DE_LINHA = 14;
/** Quanto espera na rua antes de reclamar de verdade, em segundos. */
export const RECLAMA = 75;
/** Por onde o manobrista sai com um carro para levar à porta: enquanto ele está ali, quem chega espera na guia. */
const SAINDO = { x0: -16.5, x1: -8.5, z0: -9, z1: 4.5 };
/** E por onde sai quem corta pelo portão de entrada: aí conta só virado para a rua, que para dentro ele vai na frente. */
const NA_CONTRAMAO = { x0: 6.3, x1: 13, z0: -7, z1: 15 };
/** De quanto em quanto tempo quem chega olha se a rua e a faixa estão livres, em segundos. */
const OLHA = 0.25;

export type Sinal = 'direita' | 'esquerda' | 'alerta';

interface Vindo {
  v: Visita;
  carro: CarroDaRua;
  chofer: Chofer;
  /** Para onde vai agora. */
  para: 'faixa' | 'guia';
  /** Até onde da faixa vai o lugar dele, para quem vier depois. */
  ocupa: number;
  /** O meio dele na guia, em X. */
  naGuia: number;
  /** Quantas vezes já buzinou. */
  buzinou: number;
}

/** Os clientes ao volante: quem vem vindo pela rua até a faixa de entrega, quem espera na guia e quem vai embora. */
export class VaiVem {
  private readonly vindo: Vindo[] = [];
  private readonly saindo: { v: Visita; chofer: Chofer | null; carro: CarroDaRua }[] = [];
  private olhou = 0;
  /** Há quanto tempo o próximo espera para aparecer sem ninguém ver. */
  private escondido = 0;
  /** Há lugar na faixa, mas um carro parado não deixa chegar até ela. */
  private fechado = false;
  /** Com `fechado`, o que o segura é um carro parado na passagem. */
  aoBuzinar: (v: Visita, carro: CarroDaRua, bravo: boolean, fechado: boolean) => void = () => undefined;
  /** Este vai esperar na rua: a faixa encheu ou, com `fechado`, há um carro na passagem. */
  aoEsperar: (v: Visita, fechado: boolean) => void = () => undefined;

  constructor(private readonly turno: Turno, private readonly porta: Porta, private readonly partida: MundoDoTurno) {}

  /** Os carros que já vão embora com o dono. */
  get indo(): readonly CarroDaRua[] {
    return this.saindo.map((s) => s.carro);
  }

  /** As luzes que os clientes ao volante estão usando agora. */
  get sinais(): { carro: CarroDaRua; sinal: Sinal }[] {
    return [
      ...this.vindo.flatMap(({ carro, chofer, para }): { carro: CarroDaRua; sinal: Sinal }[] => {
        if (para === 'guia') return [{ carro, sinal: chofer.parou ? 'alerta' : 'direita' }];
        return chofer.falta < DO_PORTAO + 16 && chofer.falta > 6 ? [{ carro, sinal: 'direita' }] : [];
      }),
      ...this.saindo.flatMap(({ carro, chofer }) => (chofer && !chofer.parou && carro.carro.velocidade < 3 ? [{ carro, sinal: 'esquerda' as const }] : [])),
    ];
  }

  private noMundo(c: readonly Ponto[]): Ponto[] {
    return c.map((p) => this.turno.sitio.ponto(p));
  }

  /** Os carros que ninguém está levando para lugar nenhum. */
  private get parados(): CarroDaRua[] {
    const { frota } = this.partida;
    return frota.carros.filter((c) => !this.vindo.some((o) => o.carro === c) && !this.saindo.some((o) => o.carro === c));
  }

  /** O meio do eixo de trás deste carro, no restaurante. */
  private eixo(c: CarroDaRua): Pose {
    const p = this.turno.sitio.poseDe(c);
    const meio = c.carro.ficha.entreEixos / 2;
    return { ...p, x: p.x - Math.sin(p.rumo) * meio, z: p.z - Math.cos(p.rumo) * meio };
  }

  /** Um lugar na faixa de entrega para este carro, vindo daqui. */
  private naFaixa(ficha: CarroDaRua['carro']['ficha'], de: Ponto, menos: Vindo | null = null) {
    const { turno: { sitio } } = this;
    const reservado = Math.max(0, ...this.vindo.filter((o) => o !== menos && o.para === 'faixa').map((o) => o.ocupa));
    const parados = this.parados.map((c) => ({ ficha: c.carro.ficha, pose: sitio.poseDe(c) }));
    return lugarNaFaixa(ateAFaixa(sitio, de, parados.map((p) => p.pose)), ficha, parados, reservado, sitio.frente);
  }

  /** O manobrista vem trazendo um carro para a rua, por um portão ou pelo outro. */
  private get cruzando(): boolean {
    const { partida: { dirigindo, dele }, turno: { sitio } } = this;
    if (!dirigindo) return false;
    const { x, z, rumo, y } = sitio.poseDe(dele);
    if ((y ?? 0) > 1.4) return false;
    return dentroDo(SAINDO, x, z) || (dentroDo(NA_CONTRAMAO, x, z) && Math.cos(rumo) < -0.6);
  }

  /** Quem está parado na rua ou na boca do portão. Os da faixa não contam: o lugar de quem chega já é atrás deles. */
  private get naRua(): (readonly [number, number])[][] {
    const { sitio } = this.turno;
    return [...this.parados, ...this.indo].filter((c) => {
      const p = sitio.poseDe(c);
      return p.z < 4 && !naFaixa(p);
    }).map((c) => contornoDe(c.objeto));
  }

  /** Um quadro. `pes` é onde o manobrista está, se está a pé. */
  passo(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    for (const o of [...this.saindo]) this.despedir(o, dt, pes, aVista);
    const olha = (this.olhou += dt) >= OLHA;
    if (olha) {
      // quem procura o carro que chega o acha onde ele está, e não onde apareceu na rua
      for (const { v, carro } of this.vindo) v.carro.pose = this.turno.sitio.poseDe(carro);
      this.nascer(this.olhou, pes, aVista);
      this.desviar();
      this.olhou = 0;
    }
    for (const o of [...this.vindo]) this.chegar(o, dt, pes);
    this.turno.temFila = this.vindo.some((o) => o.para === 'guia' && o.chofer.parou);
  }

  /** O próximo cliente aparece no começo da rua, com ninguém olhando, se há para onde ir. */
  private nascer(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { turno, partida } = this;
    const { sitio } = turno;
    const [v] = turno.porVir;
    if (!v) return void (this.escondido = 0);
    const { ficha } = v.carro;
    const de = nascente(sitio, this.parados.map((c) => sitio.poseDe(c)));
    const meio = de[0] + ficha.entreEixos / 2;
    const andando = [...this.vindo.map((o) => o.carro), ...this.indo, ...(partida.dirigindo ? [partida.dele] : [])];
    if ([...andando.map((c) => sitio.poseDe(c)), ...(partida.naRua ?? []).map((p) => sitio.trazer(p))].some((p) => Math.abs(p.z - de[1]) < 1.95 && Math.abs(p.x - meio) < LONGE_DO_OUTRO)) return;
    const naFrente = this.vindo.filter((o) => o.para === 'guia');
    const direto = naFrente.length ? null : this.naFaixa(ficha, de);
    const guia = this.lugarNaGuia(ficha, de);
    if (!direto && !guia) return;
    if (aVista(sitio.noChao({ x: meio, z: de[1], rumo: 0 }, 0.5)) && (this.escondido += dt) < SEM_OLHAR) return;
    this.escondido = 0;
    v.carro.pose = { x: meio, z: de[1], rumo: Math.PI / 2 };
    const carro = partida.chegar(comoObjeto(v.carro, sitio));
    const chofer = new Chofer(carro, this.noMundo((direto ?? guia)!.caminho), direto ? DO_PORTAO : 0, partida);
    const novo: Vindo = { v, carro, chofer, para: direto ? 'faixa' : 'guia', ocupa: direto?.ocupa ?? 0, naGuia: guia?.x ?? 0, buzinou: 0 };
    this.vindo.push(novo);
    turno.chegou(v);
    // com ele a pé, o carro que chega já vem com as portas de verdade
    if (pes && !this.porta.passando) partida.escolher(carro);
    this.porta.vir(v, carro);
    if (!direto) this.aoEsperar(v, this.fechado);
  }

  /** O primeiro lugar livre na guia atrás de quem já espera, para quem vem daqui. */
  private lugarNaGuia(ficha: CarroDaRua['carro']['ficha'], de: Ponto, menos: Vindo | null = null) {
    const { turno: { sitio } } = this;
    const ultimo = Math.min(Infinity, ...this.vindo.filter((o) => o !== menos && o.para === 'guia').map((o) => o.naGuia));
    const parados = this.parados.map((c) => sitio.poseDe(c));
    const encostado = -sitio.frente.guia - 1.2;
    return naGuia(sitio, ficha, de).find((g) => g.x < ultimo - 3 && !parados.some((p) => Math.abs(p.x - g.x) < 5 && Math.abs(p.z - encostado) < 1.6)) ?? null;
  }

  private chegar(o: Vindo, dt: number, pes: Pose | null): void {
    const { turno: { sitio }, partida, porta } = this;
    const { v, carro, chofer } = o;
    chofer.passo(dt, pes);
    if (o.para === 'guia') {
      if (!chofer.parou) return;
      v.naRua += dt;
      if (v.naRua > (o.buzinou ? RECLAMA + (o.buzinou - 1) * DE_NOVO : CHAMA)) this.buzinar(o);
      return;
    }
    if (!chofer.parou) {
      if (chofer.preso > CHAMA + o.buzinou * DE_NOVO) this.buzinar(o);
      return;
    }
    // com ele a pé, o carro de quem chega é o que tem portas de verdade; e só uma pessoa por vez passa por elas
    if (pes && partida.dele !== carro) {
      if (porta.passando) return;
      partida.escolher(carro);
    }
    this.vindo.splice(this.vindo.indexOf(o), 1);
    v.carro.pose = sitio.poseDe(carro);
    porta.chegar(v, carro);
  }

  /** Quem vinha para a faixa e achou o caminho fechado vai para a guia, se ainda dá; e o primeiro da guia entra assim que abre lugar. */
  private desviar(): void {
    if (!this.vindo.length) return;
    const { naRua, cruzando } = this;
    for (const o of this.vindo) {
      const { ficha } = o.carro.carro;
      if (o.para !== 'faixa' || o.chofer.parou || o.chofer.falta < DO_PORTAO + 4) continue;
      const barrado = o.chofer.barrado(naRua);
      if (!cruzando && !barrado) continue;
      const { x, z } = this.eixo(o.carro);
      const outro = !cruzando && o.chofer.falta > DO_PORTAO + TROCA_DE_LINHA ? this.naFaixa(ficha, [x, z], o) : null;
      if (outro && !caminhoBarrado(this.noMundo(outro.caminho), ficha, naRua)) {
        o.chofer.seguir(this.noMundo(outro.caminho), DO_PORTAO);
        continue;
      }
      const g = this.lugarNaGuia(ficha, [x, z], o);
      if (!g) continue;
      Object.assign(o, { para: 'guia', naGuia: g.x, ocupa: 0 });
      o.chofer.seguir(this.noMundo(g.caminho), 0);
      // atrás de um carro que está saindo pelo portão é só um instante, e ninguém precisa saber
      if (barrado) this.aoEsperar(o.v, (this.fechado = true));
    }
    const primeiro = this.vindo.find((o) => o.para === 'guia');
    if (!primeiro) return void (this.fechado = false);
    if (!primeiro.chofer.parou || cruzando) return;
    const { ficha } = primeiro.carro.carro;
    const { x, z } = this.eixo(primeiro.carro);
    const lugar = this.naFaixa(ficha, [x, z], primeiro);
    const caminho = lugar && this.noMundo(lugar.caminho);
    this.fechado = !!caminho && caminhoBarrado(caminho, ficha, naRua);
    if (!lugar || !caminho || this.fechado) return;
    Object.assign(primeiro, { para: 'faixa', ocupa: lugar.ocupa, buzinou: 0 });
    primeiro.chofer.seguir(caminho, DO_PORTAO);
  }

  private buzinar(o: Vindo): void {
    this.aoBuzinar(o.v, o.carro, o.buzinou > 0, this.fechado);
    o.buzinou++;
  }

  /** O dono está ao volante: sai pela rua, se o caminho dela está livre. */
  levar(v: Visita, carro: CarroDaRua): void {
    const { turno: { sitio }, partida } = this;
    const de = this.eixo(carro);
    const ate = ruaAfora(sitio, de, partida.frota.carros.filter((c) => c !== carro).map((c) => sitio.poseDe(c)));
    this.saindo.push({ v, carro, chofer: ate && new Chofer(carro, this.noMundo(saindo(de, ate)), 0, partida) });
  }

  /** Some no fim da rua, ou onde estiver quando ninguém está olhando. */
  private despedir(o: (typeof this.saindo)[number], dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { partida: p } = this;
    const { v, carro, chofer } = o;
    chofer?.passo(dt, pes);
    const { pos } = carro.objeto;
    const longe = ({ objeto: { pos: q } }: CarroDaRua): number => (pes ? Math.hypot(pes.x - q[0], pes.z - q[2]) : Infinity);
    if (aVista(pos) || (chofer && !chofer.parou && longe(carro) < DE_PERTO)) return;
    if (carro === p.dele) {
      if (!pes || this.porta.passando) return;
      const [outro] = this.parados.sort((a, b) => longe(a) - longe(b));
      if (!outro) return;
      p.escolher(outro);
    }
    this.porta.despedir(v);
    p.tirar(carro);
    this.saindo.splice(this.saindo.indexOf(o), 1);
  }
}
