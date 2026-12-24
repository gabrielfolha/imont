import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, LOD, type Material, Mesh, type Object3D } from 'three';
import { type Acabamento, CAMADA, type Classe } from './camadas';
import type { Fio, Vao } from './rua/fiacao';

export type { Classe };

export type P3 = readonly [x: number, y: number, z: number];

/** Base de quem desenha: x para a direita de quem olha da rua, y é a altura do mapa e z vem para a rua. */
export interface Quadro {
  x: number;
  z: number;
  /** Quanto a base sobe. */
  y?: number;
  /** Direção do x daqui no mapa, com tamanho 1. */
  dx: number;
  dz: number;
}

export type MateriaisMalha = Record<Classe, Material>;

/** Um trecho de uma malha compartilhada: do índice, se ela tem, ou dos vértices. */
export interface Fatia {
  malha: Mesh;
  inicio: number;
  total: number;
}

/** O que foi desenhado de um objeto do mapa, nas coordenadas do mapa: por aqui dá para tirar só ele do meio dos outros. */
export interface Peca {
  nome: string;
  x: number;
  z: number;
  /** Direção do x de quem o desenhou, com tamanho 1. */
  dx: number;
  dz: number;
  /** Metade do comprimento, no que se estende ao longo da frente de um terreno. */
  meio?: number;
  fatias: readonly Fatia[];
  /** Desenha de novo só esta peça, igual: para quando os números da malha grande já foram para a placa de vídeo e saíram da memória. */
  refazer?: () => readonly Fatia[];
}

/** Quem é dono de cada trecho de uma malha que ainda está sendo montada. */
export class Partilha {
  private readonly trechos: { peca: Peca; inicio: number; total: number }[] = [];

  /** `total` a partir de `inicio` é da peça; o que emenda no trecho anterior dela vira um só. */
  dar(peca: Peca | null, inicio: number, total: number): void {
    if (!peca) return;
    const t = this.trechos.at(-1);
    if (t?.peca === peca && t.inicio + t.total === inicio) t.total += total;
    else this.trechos.push({ peca, inicio, total });
  }

  entregar(malha: Mesh): void {
    for (const { peca, inicio, total } of this.trechos) (peca.fatias as Fatia[]).push({ malha, inicio, total });
  }
}

/** Um pedaço da frente de um terreno. `topo` é até onde sobe a alvenaria, na altura do mapa; no vão de um portão, nada. */
export interface Alvenaria {
  a: readonly [number, number];
  b: readonly [number, number];
  topo: number;
}

const SOMBRA: Record<Classe, readonly [faz: boolean, recebe: boolean]> = {
  grosso: [true, true], miudo: [false, true], chao: [false, true], tinta: [false, true], longe: [false, false], vidro: [false, true], escrito: [false, true], folha: [true, true], folhaBaixa: [true, true], mato: [false, true], caidas: [false, true], folhaLonge: [false, false],
};
/** Até onde o miúdo, o capim e o letreiro aparecem, a partir da beira do pedaço. */
const ALCANCE: Partial<Record<Classe, number>> = { miudo: 26, mato: 20, escrito: 36 };
/** Lado do pedaço de chão que vira uma malha só: o que está fora da vista não é desenhado. */
const TRECHO: Record<Classe, number> = { grosso: 32, miudo: 32, escrito: 60, chao: 52, tinta: 52, longe: 240, vidro: 32, folha: 40, folhaBaixa: 40, mato: 32, caidas: 52, folhaLonge: 240 };

/**
 * Em quantas partes de cada lado se corta um bloco da cidade. Cada parte é uma chamada à placa de vídeo, e um bloco visto
 * de perto tem dezenas de casas: menos partes, e nenhuma sobra na divisa.
 */
const PARTES: Record<Classe, number> = { grosso: 4, miudo: 5, escrito: 2, chao: 2, tinta: 2, longe: 1, vidro: 3, folha: 3, folhaBaixa: 2, mato: 4, caidas: 1, folhaLonge: 1 };
/** Camada do que só quem olha direto vê: num espelho o capim não se nota, e lá ele sairia mais duas vezes por quadro. */
export const SO_DIRETO = 1;

/** Põe o material e a sombra da classe numa geometria pronta; o que é miúdo some ao longe, medido do meio dela. */
export function montarClasse(classe: Classe, geometria: BufferGeometry, m: MateriaisMalha): Object3D {
  const malha = new Mesh(geometria, m[classe]);
  [malha.castShadow, malha.receiveShadow] = SOMBRA[classe];
  malha.matrixAutoUpdate = false;
  if (classe === 'mato') malha.layers.set(SO_DIRETO);
  const alcance = ALCANCE[classe];
  if (!alcance) return malha;
  geometria.computeBoundingSphere();
  const { center, radius } = geometria.boundingSphere!;
  const lod = new LOD();
  lod.position.copy(center);
  malha.position.copy(center).negate();
  malha.updateMatrix();
  return lod.addLevel(malha, 0).addLevel(new Group(), alcance + radius);
}

/** Vértices que crescem conforme se desenha. */
class Balde {
  n = 0;
  pos = new Float32Array(3 * 2048);
  nor = new Int8Array(4 * 2048);
  uv = new Float32Array(2 * 2048);
  camada = new Uint8Array(4 * 2048);
  cor = new Uint8ClampedArray(4 * 2048);
  gasto = new Float32Array(4 * 2048);
  idx: number[] = [];
  readonly partilha = new Partilha();

  abrir(mais: number): void {
    if ((this.n + mais) * 4 <= this.nor.length) return;
    const dobro = <T extends Float32Array | Int8Array | Uint8Array | Uint8ClampedArray>(v: T): T => {
      const novo = new (v.constructor as new (n: number) => T)(v.length * 2);
      novo.set(v);
      return novo;
    };
    this.pos = dobro(this.pos);
    this.nor = dobro(this.nor);
    this.uv = dobro(this.uv);
    this.camada = dobro(this.camada);
    this.cor = dobro(this.cor);
    this.gasto = dobro(this.gasto);
  }

  geometria(): BufferGeometry {
    const g = new BufferGeometry();
    const { n } = this;
    g.setAttribute('position', new BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('uv', new BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('camada', new BufferAttribute(this.camada.slice(0, n * 4), 4));
    g.setAttribute('cor', new BufferAttribute(this.cor.slice(0, n * 4), 4, true));
    g.setAttribute('gasto', new BufferAttribute(this.gasto.slice(0, n * 4), 4));
    g.setIndex(new BufferAttribute(n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), 1));
    return g;
  }
}

export interface OpcoesFace {
  /** Altura de onde a água escorre: beiral, topo do muro ou peitoril da janela. */
  topo?: number;
  /** Normais por ponto, na base local, quando a face é parte de uma curva. */
  normais?: readonly P3[];
  /** Coordenadas prontas por ponto, em metros. Sem isto, saem da posição no mapa. */
  uvs?: readonly (readonly [number, number])[];
  /** Deita a textura: o que era horizontal fica em pé. */
  girar?: boolean;
  /** Aperta a textura: 2 cabe duas vezes no mesmo espaço. */
  aperto?: number;
  /** Vento ou outro dado por ponto, no lugar do desgaste. */
  dados?: readonly (readonly [number, number, number, number])[];
  /** Quanto da luz do céu chega em cada ponto, quando muda dentro da face. */
  luzes?: readonly number[];
}

const LISO_LONGE = 99;

/** Uma abertura de parede, no mapa: `a` é a ponta esquerda de quem olha de fora. */
export interface Abertura {
  /** `vao` é um buraco qualquer, `chapada` a janela colada na parede, `aco` a porta de enrolar e `vidro` a porta da loja. */
  tipo: 'vao' | 'chapada' | 'porta' | 'aco' | 'vidro' | 'vitrine';
  a: readonly [number, number];
  b: readonly [number, number];
  y0: number;
  y1: number;
  /** Quanto ela entra na parede. */
  recuo: number;
  /** Da loja: o que há dentro, a altura do piso e até onde a sala vai, da ponta esquerda, para um lado e para o outro. */
  loja?: { interior: number; piso: number; sala: readonly [number, number] };
}

/** O que uma construção diz de si a quem quer entrar nela: onde ela abre e onde ficam os pisos. */
export interface RaioX {
  aberturas: Abertura[];
  andares: { y: number; pe: number; contorno: [number, number][] }[];
}

/**
 * Desenha tudo que é parado com um material só por classe. As faces são dadas na base local (`em`),
 * em sentido anti-horário para quem as vê, e levam junto como a chuva e o tempo passaram por elas.
 */
export class Malha {
  private readonly baldes = new Map<string, Balde>();
  private q: Required<Quadro> = { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
  /** Altura do chão ao pé do que está sendo desenhado: dali sobe a umidade e o respingo de terra. */
  solo = -LISO_LONGE;
  /** Quanto da luz do céu chega: 1 ao ar livre, perto de 0 dentro de um cômodo. */
  luz = 1;
  /** Muda o desenho das manchas de uma construção para outra. */
  semente = 0;
  classe: Classe = 'grosso';
  /** Sem miudezas e sem sombra: para o que só se vê de longe. */
  simples = false;
  /** Vértices de cada parte, guardados só quando um teste vai conferir contra a física. */
  readonly partes: { nome: string; geometria: BufferGeometry }[] = [];
  private parte: { nome: string; pontos: number[] } | null = null;
  /** Os objetos que podem sair do lugar. As fatias deles só ficam prontas depois de `montar`. */
  readonly derrubaveis: Peca[] = [];
  /** A fiação de poste a poste e do poste às casas. */
  readonly vaos: Vao[] = [];
  /** Onde há reboco para cair na frente dos terrenos. */
  readonly alvenarias: Alvenaria[] = [];
  dono: Peca | null = null;
  /** Com quem escuta, a construção só conta o que ela é, e nada se desenha. */
  raioX: RaioX | null = null;

  /** `bloco` é o lado do bloco da cidade que se desenha, com o canto na origem do mapa: aí os pedaços são os de `PARTES`. */
  constructor(private registrar = false, private readonly bloco = 0) {}

  private trecho(classe: Classe, x: number, z: number): string {
    const { bloco } = this;
    if (!bloco) {
      const lado = this.simples ? TRECHO.longe : TRECHO[classe];
      return `${classe}|${Math.floor(x / lado)}|${Math.floor(z / lado)}`;
    }
    const n = this.simples ? 1 : PARTES[classe];
    const parte = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v / bloco) * n)));
    return `${classe}|${parte(x)}|${parte(z)}`;
  }

  /** Desenha dentro de outra base, dada na atual. */
  em(q: Quadro, desenhar: () => void): void {
    const antes = this.q;
    const [x, z] = this.noMapa(q.x, q.z);
    this.q = { x, y: antes.y + (q.y ?? 0), z, dx: antes.dx * q.dx - antes.dz * q.dz, dz: antes.dz * q.dx + antes.dx * q.dz };
    desenhar();
    this.q = antes;
  }

  /** Base com o x local de `a` para `b`: a face da frente olha para a direita de quem anda ao contrário. */
  entre(a: readonly [number, number], b: readonly [number, number], desenhar: (comprimento: number) => void): void {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.em({ x: a[0], z: a[1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }, () => desenhar(l));
  }

  noMapa(x: number, z: number): [number, number] {
    const { q } = this;
    return [q.x + x * q.dx - z * q.dz, q.z + x * q.dz + z * q.dx];
  }

  /** Tudo que `desenhar` puser é do objeto do mapa com esse nome, que fica em (x, z) na base local. Uma peça dentro da outra é da de fora. */
  peca(nome: string, x: number, z: number, desenhar: () => void, meio?: number): void {
    if (this.dono) return desenhar();
    const peca = this.separar(nome, x, z, desenhar);
    if (meio !== undefined) peca.meio = meio;
    this.derrubaveis.push(peca);
  }

  private separar(nome: string, x: number, z: number, desenhar: () => void): Peca {
    const { dx, dz } = this.q;
    const [mx, mz] = this.noMapa(x, z);
    const peca: Peca = (this.dono = { nome, x: mx, z: mz, dx, dz, fatias: [] });
    desenhar();
    this.dono = null;
    return peca;
  }

  /** Fios que saem juntos de um poste, com o pé dele e o do outro, na base local: quando um cai, puxa os fios. */
  vao(a: { x: number; z: number }, b: { x: number; z: number } | null, fios: readonly Fio[], desenhar: () => void): void {
    const pe = ({ x, z }: { x: number; z: number }) => {
      const [mx, mz] = this.noMapa(x, z);
      return { x: mx, z: mz };
    };
    const ponta = ([x, y, z]: P3): P3 => {
      const p = pe({ x, z });
      return [p.x, y + this.q.y, p.z];
    };
    this.vaos.push({ postes: [pe(a), b && pe(b)], fios: fios.map((f) => ({ ...f, de: ponta(f.de), ate: ponta(f.ate) })), peca: this.separar('fio', a.x, a.z, desenhar) });
  }

  /** A linha da frente, de x0 a x1 na base local, tem muro até `topo`. */
  alvenaria(x0: number, x1: number, topo: number): void {
    this.alvenarias.push({ a: this.noMapa(x0, 0), b: this.noMapa(x1, 0), topo: topo + this.q.y });
  }

  /** Conta uma abertura na parede z = 0 desta base. */
  abertura(tipo: Abertura['tipo'], x0: number, x1: number, y0: number, y1: number, recuo: number, loja?: Abertura['loja']): void {
    const { y } = this.q;
    this.raioX?.aberturas.push({ tipo, a: this.noMapa(x0, 0), b: this.noMapa(x1, 0), y0: y0 + y, y1: y1 + y, recuo, ...(loja && { loja: { ...loja, piso: loja.piso + y, sala: [loja.sala[0] - x0, loja.sala[1] - x0] as const } }) });
  }

  /** Conta um andar: o piso, o pé-direito e o contorno das paredes dele. */
  andar(y: number, pe: number, contorno: readonly (readonly [number, number])[]): void {
    this.raioX?.andares.push({ y: y + this.q.y, pe, contorno: contorno.map(([x, z]) => this.noMapa(x, z)) });
  }

  /** Dá nome ao que vem a seguir: cada parte é conferida em separado contra a colisão. */
  marcar(nome: string): void {
    if (!this.registrar) return;
    this.fecharParte();
    this.parte = { nome, pontos: [] };
  }

  /** Desenha sem guardar para os testes: quem chama guarda do jeito dele. */
  calado(desenhar: () => void): void {
    const { registrar } = this;
    this.registrar = false;
    desenhar();
    this.registrar = registrar;
  }

  private fecharParte(): void {
    if (this.parte?.pontos.length) this.partes.push({ nome: this.parte.nome, geometria: new BufferGeometry().setAttribute('position', new Float32BufferAttribute(this.parte.pontos, 3)) });
    this.parte = null;
  }

  com(o: Partial<Pick<Malha, 'solo' | 'luz' | 'classe' | 'semente' | 'simples'>>, desenhar: () => void): void {
    const { solo, luz, classe, semente, simples } = this;
    Object.assign(this, o);
    desenhar();
    Object.assign(this, { solo, luz, classe, semente, simples });
  }

  /** Face plana e convexa. A textura se encaixa sozinha, em metros, com o v subindo a face. */
  face(pontos: readonly P3[], a: Acabamento, o: OpcoesFace = {}): void {
    if (this.raioX) return;
    const { q } = this;
    const pedida = a.classe ?? this.classe;
    if (this.simples && (pedida === 'miudo' || pedida === 'mato' || pedida === 'escrito')) return;
    const classe = this.simples && pedida === 'grosso' ? 'longe' : pedida;
    const p0 = pontos[0]!;
    let [nx, ny, nz] = [0, 0, 0];
    // Newell: aguenta ponto repetido e quase alinhado
    for (let i = 0; i < pontos.length; i++) {
      const [a1, b1] = [pontos[i]!, pontos[(i + 1) % pontos.length]!];
      nx += (a1[1] - b1[1]) * (a1[2] + b1[2]);
      ny += (a1[2] - b1[2]) * (a1[0] + b1[0]);
      nz += (a1[0] - b1[0]) * (a1[1] + b1[1]);
    }
    const t = Math.hypot(nx, ny, nz);
    if (t < 1e-9) return;
    [nx, ny, nz] = [nx / t, ny / t, nz / t];
    const mx = nx * q.dx - nz * q.dz;
    const mz = nx * q.dz + nz * q.dx;
    // mesma conta do shader: chão usa o mapa; no resto a tangente fica na horizontal e o v sobe a face
    const plano = Math.hypot(mx, mz);
    const deitada = plano < 0.24;
    const [tx, tz] = deitada ? [1, 0] : [mz / plano, -mx / plano];
    const [bx, by, bz] = [ny * tz, mz * tx - mx * tz, -ny * tx];

    const cx = pontos.reduce((s, p) => s + p[0], 0) / pontos.length;
    const cz = pontos.reduce((s, p) => s + p[2], 0) / pontos.length;
    const [wx, wz] = this.noMapa(cx, cz);
    const chave = this.trecho(classe, wx, wz);
    let b = this.baldes.get(chave);
    if (!b) this.baldes.set(chave, (b = new Balde()));
    b.abrir(pontos.length);
    const base = b.n;
    const aspereza = Math.min(63, Math.round(a.aspereza * 32)) | (a.metal ? 128 : 0) | (o.girar ? 64 : 0);
    const aperto = o.aperto ?? 1;
    const { pos, nor, uv: uvs, camada, cor, gasto } = b;
    const [cima, baixo, falha] = [CAMADA[a.camada], CAMADA[a.baixo], a.falha * 255];
    // número a número: uma lista nova por canto pesava na conta de cada bloco
    pontos.forEach((p, i) => {
      const k = b.n++;
      const [k2, k3, k4] = [k * 2, k * 3, k * 4];
      const [x, z] = this.noMapa(p[0], p[2]);
      pos[k3] = x;
      pos[k3 + 1] = p[1] + q.y;
      pos[k3 + 2] = z;
      const n = o.normais?.[i];
      const [ax, ay, az] = n ? [n[0] * q.dx - n[2] * q.dz, n[1], n[0] * q.dz + n[2] * q.dx] : [mx, ny, mz];
      nor[k4] = ax * 127;
      nor[k4 + 1] = ay * 127;
      nor[k4 + 2] = az * 127;
      nor[k4 + 3] = 0;
      const uv = o.uvs?.[i];
      const u = uv ? uv[0] : (x * tx + z * tz) * aperto;
      const v = uv ? uv[1] : (deitada ? -z * Math.sign(ny) : x * bx + p[1] * by + z * bz) * aperto;
      uvs[k2] = o.girar ? v : u;
      uvs[k2 + 1] = o.girar ? -u : v;
      camada[k4] = cima;
      camada[k4 + 1] = baixo;
      camada[k4 + 2] = falha;
      camada[k4 + 3] = aspereza;
      cor[k4] = a.tinta[0] * 255;
      cor[k4 + 1] = a.tinta[1] * 255;
      cor[k4 + 2] = a.tinta[2] * 255;
      cor[k4 + 3] = this.luz * (a.luz ?? 1) * (o.luzes?.[i] ?? 1) * 255;
      const d = o.dados?.[i];
      if (d) gasto.set(d, k4);
      else {
        gasto[k4] = ny > 0.6 ? LISO_LONGE : p[1] - this.solo;
        gasto[k4 + 1] = o.topo === undefined ? LISO_LONGE : o.topo - p[1];
        gasto[k4 + 2] = a.sujeira;
        gasto[k4 + 3] = this.semente;
      }
    });
    b.partilha.dar(this.dono, b.idx.length, (pontos.length - 2) * 3);
    for (let i = 1; i + 1 < pontos.length; i++) {
      b.idx.push(base, base + i, base + i + 1);
      if (this.registrar) {
        for (const p of [p0, pontos[i]!, pontos[i + 1]!]) {
          const [x, z] = this.noMapa(p[0], p[2]);
          (this.parte ??= { nome: '', pontos: [] }).pontos.push(x, p[1] + q.y, z);
        }
      }
    }
  }

  /** Os triângulos de uma geometria pronta, já na base local. As normais dela valem; a textura se encaixa em metros. */
  geometria(g: BufferGeometry, a: Acabamento): void {
    const [p, n, i] = [g.attributes.position!, g.attributes.normal, g.index];
    const ler = (v: typeof p, k: number): P3 => [v.getX(k), v.getY(k), v.getZ(k)];
    for (let t = 0; t + 2 < (i?.count ?? p.count); t += 3) {
      const [u, v, w] = [0, 1, 2].map((k) => i?.getX(t + k) ?? t + k) as [number, number, number];
      const [pu, pv, pw] = [ler(p, u), ler(p, v), ler(p, w)];
      this.face([pu, pv, pw], a, n ? { normais: [ler(n, u), ler(n, v), ler(n, w)] } : {});
    }
  }

  /** Retângulo em pé, virado para a rua, na profundidade z. */
  placa(x0: number, x1: number, y0: number, y1: number, z: number, a: Acabamento, o: OpcoesFace = {}): void {
    this.face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], a, o);
  }

  /** Retângulo deitado, virado para cima (ou para baixo). */
  piso(x0: number, x1: number, y: number, z0: number, z1: number, a: Acabamento, paraBaixo = false, o: OpcoesFace = {}): void {
    if (paraBaixo) this.face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], a, o);
    else this.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], a, o);
  }

  /** Caixa entre dois cantos. `faces` escolhe quais lados saem: frente, trás, esquerda, direita, cima (c), baixo (b). */
  caixa(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, a: Acabamento, faces = 'ftedcb', o: OpcoesFace = {}): void {
    const tem = (f: string) => faces.includes(f);
    if (tem('f')) this.placa(x0, x1, y0, y1, z1, a, o);
    if (tem('t')) this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], a, o);
    if (tem('e')) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], a, o);
    if (tem('d')) this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], a, o);
    if (tem('c')) this.piso(x0, x1, y1, z0, z1, a, false, o);
    if (tem('b')) this.piso(x0, x1, y0, z0, z1, a, true, o);
  }

  /** Cano reto entre dois pontos, com luz de coisa redonda. `r1` afina a ponta e `tampa` fecha o fim. */
  tubo(p: P3, q: P3, r0: number, a: Acabamento, lados = 6, r1 = r0, tampa = false): void {
    const eixo = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const c = Math.hypot(...eixo);
    const [ex, ey, ez] = [eixo[0] / c, eixo[1] / c, eixo[2] / c];
    // dois lados quaisquer perpendiculares ao eixo
    const [ux, uy, uz] = Math.abs(ey) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let [ax, ay, az] = [uy * ez - uz * ey, uz * ex - ux * ez, ux * ey - uy * ex];
    const la = Math.hypot(ax, ay, az);
    [ax, ay, az] = [ax / la, ay / la, az / la];
    const [bx, by, bz] = [ey * az - ez * ay, ez * ax - ex * az, ex * ay - ey * ax];
    const volta = Array.from({ length: lados + 1 }, (_, i): P3 => {
      const t = (i / lados) * Math.PI * 2;
      const [s, k] = [Math.sin(t), Math.cos(t)];
      return [ax * k + bx * s, ay * k + by * s, az * k + bz * s];
    });
    const em = (o: P3, n: P3, r: number): P3 => [o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r];
    for (let i = 0; i < lados; i++) {
      const [n0, n1] = [volta[i]!, volta[i + 1]!];
      const [u0, u1] = [(i / lados) * Math.PI * 2 * r0, ((i + 1) / lados) * Math.PI * 2 * r0];
      this.face([em(p, n0, r0), em(p, n1, r0), em(q, n1, r1), em(q, n0, r1)], a, { normais: [n0, n1, n1, n0], uvs: [[u0, 0], [u1, 0], [u1, c], [u0, c]] });
    }
    if (tampa) this.face(volta.slice(0, lados).map((n) => em(q, n, r1)), a);
  }

  montar(m: MateriaisMalha): Group {
    this.fecharParte();
    const grupo = new Group();
    for (const [chave, b] of this.baldes) {
      const classe = chave.split('|')[0] as Classe;
      const objeto = montarClasse(classe, b.geometria(), m);
      b.partilha.entregar((objeto instanceof LOD ? objeto.levels[0]!.object : objeto) as Mesh);
      grupo.add(objeto);
    }
    this.baldes.clear();
    grupo.updateMatrixWorld(true);
    return grupo;
  }
}
