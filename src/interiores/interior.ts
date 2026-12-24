import { Box3, BufferAttribute, BufferGeometry, Group, type Material, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, type Scene, Vector3 } from 'three';
import { Porta } from '../casa/portas';
import { acabamento } from '../cenario/camadas';
import type { Acesa } from '../cenario/luzes';
import { Malha } from '../cenario/malha';
import { CAMADA, type JoltModulo } from '../fisica/jolt';
import type { V3 } from '../fisica/matematica';
import type { Mundo } from '../fisica/mundo';
import type { Objeto } from '../mapa/objetos';
import { levar, levarObjeto, trazer } from '../mapa/pedaco';
import { janelaAcesa } from '../noite/janelas';
import type { Cidade } from '../real/cidade';
import type { MalhaCrua } from '../real/fachadas';
import { type Batente, PortaDeAco, PortaDeVidro } from './folhas';
import type { Furos } from './furos';
import type { LuzDeDentro } from './luz';
import type { Montagem } from './montar';
import type { Miolo } from './planta';

/** Até onde (m) o corredor da porta vai para dentro e para fora: nele a parede da fachada dá passagem. */
const [PARA_DENTRO, PARA_FORA] = [1, 0.55];
/** Desnível (m) que se vence sem degrau, a altura e o fundo de cada degrau que se põe na porta, e o máximo deles. */
const [DE_UM_PASSO, ESPELHO, PISADA, PATAMAR, DEGRAUS] = [0.32, 0.28, 0.27, 0.55, 9];
/** Até que distância da porta (m) se procura um degrau alto demais para o pé. */
const LONGE_DA_PORTA = 3;
/** Um patamar de fachada fica no máximo a esta altura (m) do piso: acima disso é coisa parada na frente da porta. */
const ACIMA = 0.45;
/** De quanto em quanto tempo se procura malha nova da cidade em volta, em segundos. */
const CONFERE = 0.5;
/** A luz do cômodo fica acesa por mais tanto tempo depois que se sai dele, e quanto leva para acender, em segundos. */
const [APAGA, ACENDE] = [12, 0.12];
const LAMPADA = { forca: 5.5, alcance: 7 };

export interface Palco {
  cena: Scene;
  mundo: Mundo;
  cidade: Cidade;
  luz: LuzDeDentro;
  furos: Furos;
}

interface NaTela {
  porta: Batente;
  grupo: Group;
  /** A da rua: fechada, vista de fora, quem aparece é a da fachada. */
  entrada: boolean;
  corpo: Objeto;
}

export const PLACA = { plano: new PlaneGeometry(0.26, 0.26).rotateX(Math.PI / 2), acesa: new MeshBasicMaterial({ color: '#fff3dc' }) };

/** Muitas caixas a prumo numa malha de triângulos, para a física. */
function deCaixas(caixas: readonly Miolo[]): { posicoes: Float32Array; indices: Uint32Array } {
  const [p, i]: [number[], number[]] = [[], []];
  for (const [x0, y0, z0, x1, y1, z1] of caixas) {
    const n = p.length / 3;
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) p.push(x, y, z);
    for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] as const) i.push(n + a, n + b, n + c, n + a, n + c, n + d);
  }
  return { posicoes: Float32Array.from(p), indices: Uint32Array.from(i) };
}

/** Os degraus entre o piso e a rua, de concreto. `rua` é a altura do chão lá fora, vista do piso. Nulo quando são demais. */
export function degrausDaPorta(rua: number, meia: number): { caixas: Miolo[]; fim: number } | null {
  if (Math.abs(rua) <= DE_UM_PASSO) return { caixas: [], fim: 0 };
  const desce = rua < 0;
  // num poço, o último degrau já é a calçada
  const n = Math.ceil(Math.abs(rua) / ESPELHO) - (desce ? 1 : 0);
  if (n > DEGRAUS) return null;
  // quem desce até a porta precisa de um patamar: do primeiro degrau, a cabeça bate na verga
  const patamar = desce ? 0 : PATAMAR;
  const fim = patamar + n * PISADA;
  const caixas = Array.from({ length: n }, (_, k): Miolo => {
    const topo = (rua * (k + 1)) / (desce ? n + 1 : n);
    return [-meia - (desce ? 0.12 : 0), Math.min(rua, 0) - 0.25, patamar + k * PISADA, meia + (desce ? 0.12 : 0), topo, patamar + (k + 1) * PISADA];
  });
  if (patamar) caixas.push([-meia, -0.25, 0, meia, 0, patamar]);
  // abaixo da rua, a escada fica num poço: o chão dos lados é segurado
  if (!desce) for (const s of [-1, 1]) caixas.push([Math.min(s * meia, s * (meia + 0.1)), -0.25, 0, Math.max(s * meia, s * (meia + 0.1)), rua + 0.1, fim]);
  return { caixas, fim };
}

/** O que há atrás de uma porta da cidade, montado: o desenho, a física, as folhas e a luz. Existe um por vez. */
export class Interior {
  readonly raiz = new Group();
  readonly folhas: NaTela[] = [];
  pronto = false;
  /** Quem joga está do lado de dentro. */
  ocupado = false;
  private readonly corpos: JoltModulo.Body[] = [];
  private readonly paraDentro = new Matrix4();
  private readonly caixa = new Box3();
  private readonly luzes: { sala: number; ar: number; comJanela: boolean; numeros: number[]; p: V3; placa: Mesh; ate: number; brilho: number }[] = [];
  /** Onde (m da porta) acabam os degraus postos aqui, os que começam nela, e o poço, quando a rua é mais alta que o piso e a escada desce até a porta. */
  private pe = 0;
  private rente = 0;
  private poco = 0;
  private relogio = 0;
  private confere = 0;
  private aberto = false;

  constructor(readonly m: Montagem, private readonly palco: Palco) {
    const { lugar, comodos } = m;
    this.raiz.name = 'interior';
    this.raiz.position.set(lugar.x, lugar.y, lugar.z);
    this.raiz.rotation.y = lugar.rumo;
    this.raiz.updateMatrixWorld(true);
    this.paraDentro.copy(this.raiz.matrixWorld).invert();
    for (const { area: [x0, z0, x1, z1], y, pe } of comodos) for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) for (const h of [y - 0.3, y + pe]) this.caixa.expandByPoint(new Vector3(...levar(lugar, [x, h, z])));
    this.caixa.expandByScalar(0.5);
  }

  /** Um pedaço por quadro. */
  *erguer(): Generator<void> {
    const { m, palco: { cena, mundo, luz, furos, cidade } } = this;
    luz.usar(m.luz, this.paraDentro);
    this.segurar(m.chao, CAMADA.chao, 0.6);
    this.segurar(m.solido, CAMADA.obstaculo, 0.5);
    this.porDegraus();
    cena.add(this.raiz);
    yield;
    for (const crua of m.malhas) {
      this.raiz.add(this.malha(crua));
      yield;
    }
    const caixas: Objeto[] = [];
    for (let i = 0; i < m.caixas.length; i += 6) {
      const [x, y, z, a, b, c] = m.caixas.subarray(i, i + 6) as unknown as [number, number, number, number, number, number];
      caixas.push({ nome: 'parede', forma: { tipo: 'caixa', meia: [a, b, c] }, pos: [x, y, z], rot: [0, 0, 0, 1] });
    }
    for (const [i, { folha, malhas, entrada, corre }] of m.folhas.entries()) {
      const porta = folha.tinta === 'aco' ? new PortaDeAco(folha) : folha.tipo === 'correr' ? new PortaDeVidro(folha, corre) : new Porta(folha, caixas);
      const grupo = new Group();
      grupo.add(...malhas.map((c) => this.malha(c)));
      this.raiz.add(grupo);
      const f = { porta, grupo, entrada, corpo: levarObjeto(m.lugar, porta.corpo) };
      this.folhas.push(f);
      mundo.por(f.corpo);
      this.pousar(f);
      if (i % 3 === 2) yield;
    }
    for (const l of m.luz.lampadas) {
      const placa = new Mesh(PLACA.plano, PLACA.acesa);
      placa.position.set(l.p[0], l.p[1] + 0.146, l.p[2]);
      placa.visible = false;
      this.raiz.add(placa);
      this.luzes.push({ ...l, p: levar(m.lugar, l.p), placa, ate: 0, brilho: 0 });
    }
    this.raiz.updateMatrixWorld(true);
    yield;
    this.pronto = true;
    this.furar(true);
    furos.vestir(cidade.malhasEm(this.caixa));
  }

  private segurar({ posicoes, indices }: { posicoes: Float32Array; indices: Uint32Array }, camada: number, atrito: number): void {
    if (!indices.length) return;
    const p = new Float32Array(posicoes.length);
    for (let i = 0; i < p.length; i += 3) p.set(levar(this.m.lugar, [posicoes[i]!, posicoes[i + 1]!, posicoes[i + 2]!]), i);
    this.corpos.push(this.palco.mundo.porMalha(p, indices, [0, 0, 0], camada, atrito));
  }

  private malha({ classe, atributos, indices }: MalhaCrua): Mesh {
    const g = new BufferGeometry();
    for (const a of atributos) g.setAttribute(a.nome, new BufferAttribute(a.vetor, a.tamanho, a.normalizado));
    g.setIndex(new BufferAttribute(indices, 1));
    const { luz } = this.palco;
    const material: Material = classe === 'longe' ? luz.vidro.material : classe === 'tinta' ? luz.tinta : luz.paredes;
    return new Mesh(g, material);
  }

  /** A rua pode estar mais baixa ou mais alta que o piso: o que faltar de escada se põe aqui, medido no chão de verdade. */
  private porDegraus(): void {
    const { m: { entrada }, palco: { cidade } } = this;
    if (!entrada.topo) return;
    const altura = (z: number): number => this.alturaFora(z);
    // a casa que já tem a escada dela, degrau por degrau, fica como está
    const caixas: Miolo[] = [];
    let [antes, z] = [0, 0.05];
    for (let volta = 0; volta < 3; volta++) {
      let [onde, cai] = [-1, false];
      for (; z < LONGE_DA_PORTA && onde < 0; z += 0.1) {
        const h = altura(z);
        cai = h < antes;
        if (Math.abs(h - antes) > DE_UM_PASSO) onde = z;
        else antes = h;
      }
      if (onde < 0) break;
      // o patamar que a fachada já tem ganha a escada na beira dele
      const [beira, piso] = onde < (cai ? 0.1 : 0.6) && !volta ? [0, 0] : [onde - 0.05, antes];
      if (beira && altura(beira + 0.3) > piso) break;
      let d = degrausDaPorta(altura(beira + 0.42) - piso, entrada.meia);
      // no pé da escada o chão já pode ser outro
      if (d?.fim) d = degrausDaPorta(altura(beira + d.fim + 0.3) - piso, entrada.meia) ?? d;
      if (!d?.caixas.length) break;
      caixas.push(...d.caixas.map(([x0, y0, z0, x1, y1, z1]): Miolo => [x0, y0 + piso, z0 + beira, x1, y1 + piso, z1 + beira]));
      if (!beira) {
        this.rente = d.fim;
        this.poco = d.caixas[0]![4] > 0 ? d.fim : 0;
      }
      this.pe = beira + d.fim;
      if (this.poco) break;
      z = this.pe + 0.05;
      antes = altura(z);
    }
    // no vão da porta a fachada dá passagem, e o patamar que é dela iria junto: um apoio igual fica no lugar
    const apoios: Miolo[] = [];
    if (!this.poco) for (let v = 0; v < Math.max(PARA_FORA, this.rente) + 0.3; v += 0.1) {
      const [h, terreno] = [altura(v + 0.05), this.alturaFora(v + 0.05, false)];
      if (h > 0.1 || h - terreno < 0.03) continue;
      const ultimo = apoios.at(-1);
      if (ultimo && Math.abs(ultimo[4] - h) < 0.005 && Math.abs(ultimo[5] - v) < 0.01) apoios[apoios.length - 1] = [ultimo[0], ultimo[1], ultimo[2], ultimo[3], h, v + 0.1];
      else apoios.push([-entrada.meia - 0.1, h - 0.3, v, entrada.meia + 0.1, h, v + 0.1]);
    }
    if (caixas.length + apoios.length) this.segurar(deCaixas([...caixas, ...apoios]), CAMADA.chao, 0.6);
    if (!caixas.length) return;
    const malha = new Malha();
    const pedra = acabamento('concreto', '#b9b4a8', { sujeira: 0.5 });
    for (const [x0, y0, z0, x1, y1, z1] of caixas) malha.caixa(x0, x1, y0, y1, z0, z1, pedra, 'fcedt');
    this.raiz.add(malha.montar(cidade.unicos));
  }

  // ---- onde se está

  /** No quadro da porta: x para a direita, altura do piso, z para a rua. */
  aqui([x, y, z]: V3): V3 {
    const [u, v] = trazer(this.m.lugar, x, z);
    return [u, y - this.m.lugar.y, v];
  }

  private noMiolo([u, y, v]: V3): boolean {
    return this.m.furos.miolos.some(([x0, y0, z0, x1, y1, z1]) => u > x0 - 0.15 && u < x1 + 0.15 && v > z0 - 0.15 && v < z1 + 0.15 && y > y0 - 0.6 && y < y1);
  }

  private noCorredor([u, y, v]: V3): boolean {
    const { entrada: { meia, topo } } = this.m;
    return topo > 0 && this.aberto && Math.abs(u) < meia + 0.05 && v > -PARA_DENTRO && v < Math.max(PARA_FORA, this.rente + 0.1) && y > -3 && y < 3;
  }

  /** O número do cômodo em que se pisa, ou -1. */
  sala([u, y, v]: V3): number {
    return this.m.comodos.findIndex(({ area: [x0, z0, x1, z1], y: piso, pe }) => y > piso - 0.6 && y < piso + pe - 0.6 && u >= x0 - 0.12 && u <= x1 + 0.12 && v >= z0 - 0.12 && v <= z1 + 0.12);
  }

  /** Os corpos da cidade por que quem pisa aqui passa. Lá dentro, a casca do prédio e o terreno; no vão da porta, só a casca. */
  passa(pe: V3): JoltModulo.Body[] {
    if (!this.pronto) return [];
    const p = this.aqui(pe);
    const miolo = this.noMiolo(p);
    const corredor = !miolo && this.noCorredor(p);
    if (!miolo && !corredor) return [];
    // num poço à frente da porta, o terreno também dá passagem
    return this.casca(miolo || p[2] < 0 || p[2] < this.poco);
  }

  casca(comChao = true): JoltModulo.Body[] {
    const { lugar } = this.m;
    const { chao, obstaculo } = this.palco.cidade.corposEm(lugar.x, lugar.z, 60);
    return comChao ? [...chao, ...obstaculo] : obstaculo;
  }

  /** Um lugar na calçada, em frente à porta, de costas para ela. */
  get emFrente(): { x: number; y: number; z: number; rumo: number } {
    const { lugar } = this.m;
    const [x, , z] = levar(lugar, [0, 0, this.pe + 0.9]);
    return { x, y: lugar.y + this.alturaFora(this.pe + 0.9), z, rumo: lugar.rumo };
  }

  /** Do lado de fora, a `v` metros da porta, a altura em que se pisa, vista do piso: o terreno ou, com `obra`, o patamar que a fachada põe nele. */
  private alturaFora(v: number, obra = true): number {
    const { m: { lugar }, palco: { mundo } } = this;
    const [x, , z] = levar(lugar, [0, 0, v]);
    const terreno = (mundo.alturaAbaixo(x, lugar.y + 2.4, z, 9) ?? lugar.y) - lugar.y;
    if (!obra || terreno > ACIMA) return terreno;
    const d = mundo.livre([x, lugar.y + ACIMA, z], [0, -1, 0], 9);
    return d < 0.01 ? terreno : Math.max(terreno, ACIMA - d);
  }

  // ---- a vida dele

  /** As folhas da porta da rua abrem e fecham juntas. Devolve se ela abriu. */
  mexer(porta: Batente, u: number, v: number): boolean {
    const f = this.folhas.find((x) => x.porta === porta)!;
    for (const x of f.entrada ? this.folhas.filter((o) => o.entrada && o.porta.aberta === porta.aberta && o !== f) : []) x.porta.mexer(u, v);
    porta.mexer(u, v);
    return porta.aberta;
  }

  /** Um quadro com o jogo andando. Devolve a folha que acabou de bater. */
  passo(dt: number, pe: V3, escuro: boolean, minuto: number): Batente | null {
    this.relogio += dt;
    const p = this.aqui(pe);
    this.ocupado = this.pronto && (this.noMiolo(p) || (this.noCorredor(p) && p[2] < 0));
    let bateu: Batente | null = null;
    for (const f of this.folhas) {
      const { porta } = f;
      if (porta.a !== porta.quer) {
        if (porta.a === 0) this.palco.mundo.tirarObjeto(f.corpo);
        if (porta.passo(dt, porta.noVao(p[0], p[2], p[1]))) {
          this.palco.mundo.por(f.corpo);
          bateu = porta;
        }
        this.pousar(f);
      }
      if (f.entrada) f.grupo.visible = porta.a > 0 || this.ocupado;
    }
    if (this.pronto) this.furar();
    this.iluminar(dt, this.sala(p), escuro, minuto);
    this.palco.luz.acostumar(this.ocupado, dt);
    this.confere -= dt;
    if (this.pronto && this.confere < 0) {
      this.confere = CONFERE;
      this.palco.furos.vestir(this.palco.cidade.malhasEm(this.caixa));
    }
    return bateu;
  }

  /** Quem olha está dentro, ou é noite: o vidro mal se nota. */
  olhar(escuro: boolean): void {
    this.palco.luz.vidro.olhar(this.ocupado || escuro);
  }

  /** O vão da porta só se abre na fachada com a porta aberta ou com alguém lá dentro. */
  private furar(ja = false): void {
    const { m: { furos: { miolos, porta }, entrada, feitio }, palco } = this;
    const daRua = this.folhas.filter((f) => f.entrada);
    const aberto = feitio !== 'apartamento' && (this.ocupado || !daRua.length || daRua.some((f) => f.porta.a > 0));
    if (aberto === this.aberto && !ja) return;
    this.aberto = aberto;
    const poco: Miolo[] = aberto && this.poco ? [[-entrada.meia, -0.5, 0, entrada.meia, 2.4, this.poco]] : [];
    palco.furos.abrir([...(aberto && porta ? [porta] : []), ...poco, ...miolos], this.paraDentro);
  }

  private pousar({ porta, grupo }: NaTela): void {
    const { x, y, z, giro } = porta.pose;
    if (porta instanceof PortaDeAco) {
      grupo.scale.y = porta.estica;
      grupo.position.set(x, y + porta.folha.alto * (1 - porta.estica), z);
    } else grupo.position.set(x, y, z);
    grupo.rotation.y = giro;
    grupo.updateMatrixWorld(true);
  }

  /** Loja e prédio têm a luz sempre acesa. Em casa, a do cômodo em que se está e, de noite, a das janelas que a rua vê acesas. */
  private iluminar(dt: number, sala: number, escuro: boolean, minuto: number): void {
    const { feitio, luz: { alturas } } = this.m;
    const publica = feitio !== 'moradia' && feitio !== 'apartamento' && feitio !== 'obra';
    const ar = sala < 0 ? -1 : alturas[sala * 4 + 2]!;
    for (const l of this.luzes) {
      if (l.ar === ar && (escuro || !l.comJanela)) l.ate = this.relogio + APAGA;
      const acesa = publica || (feitio !== 'obra' && (this.relogio < l.ate || l.numeros.some((n) => janelaAcesa(n, minuto))));
      const antes = l.brilho;
      l.brilho = Math.min(1, Math.max(0, l.brilho + (acesa ? dt : -dt) / ACENDE));
      if (l.brilho === antes) continue;
      l.placa.visible = l.brilho > 0;
      this.palco.luz.acender(l.sala, l.brilho);
    }
  }

  /** As lâmpadas que clareiam gente. */
  get acesas(): Acesa[] {
    return this.ocupado ? this.luzes.filter((l) => l.brilho > 0).map(({ p, brilho }) => ({ p, forca: LAMPADA.forca * brilho, alcance: LAMPADA.alcance })) : [];
  }

  derrubar(): void {
    const { cena, mundo, furos } = this.palco;
    furos.despir();
    cena.remove(this.raiz);
    this.raiz.traverse((o: Object3D) => {
      const { geometry } = o as Mesh;
      if (geometry && geometry !== PLACA.plano) geometry.dispose();
    });
    for (const c of this.corpos) mundo.tirar(c);
    for (const f of this.folhas) mundo.tirarObjeto(f.corpo);
    this.corpos.length = this.folhas.length = 0;
    this.pronto = this.ocupado = false;
  }
}
