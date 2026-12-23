import {
  BoxGeometry, type BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Objeto, SEM_GIRO } from '../mapa/objetos';
import type { LuzDosCarros } from '../noite/carros';
import { relogio } from '../noite/relogio';
import { FIRME } from '../quebra/reacoes';
import type { Servico } from '../vida/servicos';
import type { PosteDeFarol } from './rede';
import type { Semaforo } from './semaforo';

/** Medidas, em metros. */
const POSTE = { raio: 0.075, alto: 5.55, braco: 3.1 };
const LENTE = 0.2;
const CAIXA = { largura: 0.34, altura: 0.98, fundo: 0.2 };
/** Altura do meio das duas caixas de quem chega de carro: a do poste, que se vê parado na linha, e a do braço. */
const BAIXA = 2.95;
const PE = { altura: 2.35, largura: 0.34, caixa: 0.72, fundo: 0.16 };

/** Quadrinhos do desenho das luzes, em ordem: lâmpada, parado, andando, e os algarismos. */
const COLUNAS = 13;
const DESENHO = { lampada: 0, parado: 1, andando: 2, zero: 3 } as const;

let figuras: CanvasTexture | undefined;

/** Pontinhos de LED: a lâmpada redonda, os dois bonecos e os números de segmentos. */
function desenharFiguras(): CanvasTexture {
  const L = 64;
  const c = document.createElement('canvas');
  c.width = L * COLUNAS;
  c.height = L;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.beginPath();
  g.arc(L / 2, L / 2, 29, 0, 7);
  g.fill();
  const boneco = (i: number, linhas: readonly (readonly [number, number, number, number, number])[]) => {
    g.beginPath();
    g.arc(L * i + 32, 12, 6.5, 0, 7);
    g.fill();
    for (const [x0, y0, x1, y1, w] of linhas) {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(L * i + x0, y0);
      g.lineTo(L * i + x1, y1);
      g.stroke();
    }
  };
  boneco(DESENHO.parado, [[32, 25, 32, 38, 12], [23, 25, 22, 40, 5], [41, 25, 42, 40, 5], [28, 40, 28, 58, 6], [36, 40, 36, 58, 6]]);
  boneco(DESENHO.andando, [[32, 25, 31, 38, 11], [32, 25, 20, 36, 5], [34, 25, 45, 34, 5], [30, 40, 18, 57, 6], [32, 40, 41, 48, 6], [41, 48, 42, 58, 6]]);
  // segmentos: alto, alto direita, baixo direita, baixo, baixo esquerda, alto esquerda, meio
  const barras = [[20, 8, 44, 8], [47, 11, 47, 29], [47, 35, 47, 53], [20, 56, 44, 56], [17, 35, 17, 53], [17, 11, 17, 29], [20, 32, 44, 32]] as const;
  const acesas = ['012345', '12', '01346', '01236', '1256', '02356', '023456', '012', '0123456', '012356'];
  g.lineWidth = 7;
  acesas.forEach((lista, n) => {
    for (const k of lista) {
      const [x0, y0, x1, y1] = barras[Number(k)]!;
      g.beginPath();
      g.moveTo(L * (DESENHO.zero + n) + x0, y0);
      g.lineTo(L * (DESENHO.zero + n) + x1, y1);
      g.stroke();
    }
  });
  // a malha de LEDs aparece de perto, sem tirar metade da luz de quem olha de longe
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = 0.4;
  g.lineWidth = 1;
  for (let i = 0; i <= c.width; i += 4) {
    g.fillRect(i, 0, 1, L);
    if (i <= L) g.fillRect(0, i, c.width, 1);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearFilter;
  t.generateMipmaps = false;
  return t;
}

/** O poste de quem chega de carro também leva o boneco; do outro lado da rua, um mais baixo só para ele. */
const alturasDos = (p: PosteDeFarol) => [[p.direita, p.grupo ? POSTE.alto : PE.altura + 0.55], [p.esquerda, PE.altura + 0.55]] as const;

/** Os postes, para a física e para quem anda na calçada. */
const postesFirmes = (postes: readonly PosteDeFarol[], altura: (x: number, z: number) => number): Objeto[] => postes.flatMap((p) => alturasDos(p).map(([[x, z], alto]): Objeto => ({
  nome: 'poste', forma: { tipo: 'cilindro', raio: 0.11, altura: alto }, pos: [x, altura(x, z) + alto / 2, z], rot: SEM_GIRO, reacao: FIRME,
})));

/** Um quadradinho aceso por cópia: `quadro` escolhe o desenho. */
export function materialDasLuzes(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ map: (figuras ??= desenharFiguras()), transparent: true, depthWrite: false, fog: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float quadro;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + quadro) / ${COLUNAS}.0;`);
  };
  m.customProgramCacheKey = () => 'luzes-farol';
  return m;
}

/** Mais fortes que isto, o tom do filme desbota o vermelho para salmão. */
const CORES = { vermelho: new Color(2.2, 0.03, 0.02), amarelo: new Color(2.3, 0.95, 0.02), verde: new Color(0.04, 1.9, 0.72), apagada: new Color(0.028, 0.026, 0.024), branco: new Color(2.3, 2.3, 2.2) };

/** Quanto acima do meio da caixa fica cada cor. */
const ALTURA_DA_COR = { vermelho: 0.31, amarelo: 0, verde: -0.31 } as const;

/** Uma luz do farol: a cópia dela na malha e o que ela mostra agora. */
interface Luz {
  i: number;
  mostra(t: number): { cor: Color; quadro?: number };
}

/** O clarão da lâmpada à noite: a cor, e o raio dela em metros. É ele que se vê a uma quadra de distância. */
const CLARAO = { vermelho: [1, 0.035, 0.02], amarelo: [1, 0.5, 0.03], verde: [0.05, 0.95, 0.42] } as const;
const RAIO = 0.11;

const pintada = (g: BufferGeometry, cor: string): BufferGeometry => {
  const c = new Color(cor);
  const n = g.attributes.position!.count;
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  g.deleteAttribute('uv');
  return g;
};

/** Daqui para lá não se desenha o farol, em metros. */
const LONGE = 190;

/** Os faróis dos cruzamentos em volta de quem joga. Só os de perto dos olhos são desenhados. */
export class SemaforosNaRua {
  readonly grupo = new Group();
  private readonly todos = new Map<string, { x: number; z: number; firmes: Objeto[]; f: FaroisDoCruzamento }>();
  private readonly materiais = { luz: materialDasLuzes(), ferro: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }) };

  constructor(private readonly altura: (x: number, z: number) => number) {}

  /** Ergue os que faltam e tira os que não são mais destes, um cruzamento de cada vez. */
  *trocar(postes: readonly PosteDeFarol[], farois: ReadonlyMap<string, Semaforo>): Servico {
    const ficam = new Set<string>();
    for (const [no, farol] of farois) {
      const daqui = postes.filter((p) => p.cruzamento === no);
      if (!daqui.length) continue;
      // o farol é uma conta sobre o relógio: com as mesmas fases, o de antes serve
      const nome = [no, ...farol.fases.flatMap((q) => [...q.verdes, ...q.pes])].join(' ');
      ficam.add(nome);
      if (this.todos.has(nome)) continue;
      const f = new FaroisDoCruzamento(daqui, farol, this.altura, this.materiais.luz, this.materiais.ferro);
      this.todos.set(nome, { x: daqui[0]!.direita[0], z: daqui[0]!.direita[1], firmes: postesFirmes(daqui, this.altura), f });
      this.grupo.add(f.grupo);
      yield;
    }
    for (const [nome, { f }] of this.todos) {
      if (ficam.has(nome)) continue;
      this.todos.delete(nome);
      this.grupo.remove(f.grupo);
      f.destruir();
    }
  }

  /** Os postes que seguram um carro. */
  get firmes(): Objeto[] {
    return [...this.todos.values()].flatMap((c) => c.firmes);
  }

  /** Acende o que está aceso neste instante do trânsito. */
  atualizar(t: number, olho?: { x: number; z: number }, noite?: LuzDosCarros | null): void {
    for (const { x, z, f } of this.todos.values()) {
      f.grupo.visible = !olho || Math.hypot(x - olho.x, z - olho.z) < LONGE;
      if (!f.grupo.visible) continue;
      f.atualizar(t);
      if (noite && relogio.noite.value > 0) f.brilhar(t, relogio.noite.value, noite);
    }
  }
}

/** Os faróis de um cruzamento: postes numa malha, luzes noutra. */
class FaroisDoCruzamento {
  readonly grupo = new Group();
  private readonly luzes: Luz[] = [];
  private readonly acesas: InstancedMesh;
  private readonly doCarro: { p: Vector3; frente: Vector3; grupo: string }[] = [];
  private readonly quadros: InstancedBufferAttribute;
  private readonly partes: BufferGeometry[] = [];
  private readonly lugares: Matrix4[] = [];

  constructor(postes: readonly PosteDeFarol[], private readonly farol: Semaforo, private readonly altura: (x: number, z: number) => number, luz: MeshBasicMaterial, ferro: MeshStandardMaterial) {
    for (const p of postes) this.erguer(p);
    const quadrado = new PlaneGeometry(1, 1);
    this.quadros = new InstancedBufferAttribute(new Float32Array(this.lugares.length), 1);
    quadrado.setAttribute('quadro', this.quadros);
    this.acesas = new InstancedMesh(quadrado, luz, this.lugares.length);
    this.lugares.forEach((m, i) => {
      this.acesas.setMatrixAt(i, m);
      this.acesas.setColorAt(i, CORES.apagada);
    });
    this.acesas.computeBoundingSphere();
    const malha = new Mesh(mergeGeometries(this.partes), ferro);
    malha.castShadow = malha.receiveShadow = true;
    this.grupo.add(malha, this.acesas);
  }

  destruir(): void {
    for (const m of this.grupo.children as Mesh[]) m.geometry.dispose();
    this.acesas.dispose();
  }

  atualizar(t: number): void {
    for (const l of this.luzes) {
      const { cor, quadro } = l.mostra(t);
      this.acesas.setColorAt(l.i, cor);
      if (quadro !== undefined) this.quadros.setX(l.i, quadro);
    }
    this.acesas.instanceColor!.needsUpdate = this.quadros.needsUpdate = true;
  }

  /** À noite, a lâmpada acesa de cada farol de carro tem um clarão em volta. */
  brilhar(t: number, quanto: number, noite: LuzDosCarros): void {
    for (const { p, frente, grupo } of this.doCarro) {
      const cor = this.farol.cor(grupo, t);
      const [r, g, b] = CLARAO[cor];
      noite.lampada(p.x, p.y + ALTURA_DA_COR[cor], p.z, RAIO, frente, r * quanto, g * quanto, b * quanto);
    }
  }

  private erguer(p: PosteDeFarol): void {
    const { farol } = this;
    const atravessa = Math.atan2(p.esquerda[0] - p.direita[0], p.esquerda[1] - p.direita[1]);
    for (const [onde, alto] of alturasDos(p)) this.poste(onde, alto);
    this.boneco(p.direita, atravessa, farol, p.faixa);
    this.boneco(p.esquerda, atravessa + Math.PI, farol, p.faixa);
    if (!p.grupo) return;
    const [x, z] = p.direita;
    const y = this.altura(x, z);
    const para = [Math.sin(atravessa), Math.cos(atravessa)] as const;
    const braco = new CylinderGeometry(0.045, 0.06, POSTE.braco, 10).rotateZ(Math.PI / 2).rotateY(atravessa - Math.PI / 2);
    this.partes.push(pintada(braco.translate(x + (para[0] * POSTE.braco) / 2, y + POSTE.alto - 0.12, z + (para[1] * POSTE.braco) / 2), '#5d6264'));
    this.carros([x, y + BAIXA, z], p.rumo, farol, p.grupo);
    this.carros([x + para[0] * (POSTE.braco - 0.15), y + POSTE.alto - 0.34, z + para[1] * (POSTE.braco - 0.15)], p.rumo, farol, p.grupo);
  }

  private poste([x, z]: readonly [number, number], alto: number): void {
    const y = this.altura(x, z);
    this.partes.push(pintada(new CylinderGeometry(POSTE.raio * 0.85, POSTE.raio, alto, 12).translate(x, y + alto / 2, z), '#5d6264'));
    this.partes.push(pintada(new CylinderGeometry(POSTE.raio * 1.7, POSTE.raio * 1.9, 0.12, 12).translate(x, y + 0.06, z), '#4a4e50'));
  }

  private caixa(p: readonly [number, number, number], rumo: number, l: number, a: number, f: number, cor: string): void {
    this.partes.push(pintada(new BoxGeometry(l, a, f).rotateY(rumo).translate(...p), cor));
  }

  /** Uma luz de `lado` por `alto` metros, virada para `rumo`, no ponto. */
  private luz(p: Vector3, rumo: number, lado: number, alto: number, mostra: Luz['mostra']): void {
    this.luzes.push({ i: this.lugares.length, mostra });
    this.lugares.push(new Matrix4().compose(p, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rumo), new Vector3(lado, alto, 1)));
  }

  /** Vermelho, amarelo e verde, virados para quem chega andando em `rumo`. */
  private carros(p: readonly [number, number, number], rumo: number, farol: Semaforo, grupo: string): void {
    const olha = rumo + Math.PI;
    const frente = new Vector3(Math.sin(olha), 0, Math.cos(olha));
    const lado = new Vector3(Math.cos(olha), 0, -Math.sin(olha));
    const meio = new Vector3(...p).addScaledVector(frente, POSTE.raio + CAIXA.fundo / 2 + 0.02);
    this.caixa([meio.x, meio.y, meio.z], olha, CAIXA.largura, CAIXA.altura, CAIXA.fundo, '#15171a');
    // chapa preta com borda clara, para a luz aparecer contra o céu; atrás ela é toda preta
    const chapa = (folga: number, recuo: number, cor: string) => {
      const q = meio.clone().addScaledVector(frente, recuo - CAIXA.fundo / 2);
      this.caixa([q.x, q.y, q.z], olha, CAIXA.largura + folga, CAIXA.altura + folga, 0.012, cor);
    };
    chapa(0.2, -0.004, '#17191c');
    chapa(0.2, 0.008, '#d9d6cc');
    chapa(0.15, 0.02, '#101214');
    this.doCarro.push({ p: meio.clone().addScaledVector(frente, CAIXA.fundo / 2 + 0.03), frente, grupo });
    (['vermelho', 'amarelo', 'verde'] as const).forEach((cor) => {
      const c = meio.clone().addScaledVector(frente, CAIXA.fundo / 2 + 0.006);
      c.y += ALTURA_DA_COR[cor];
      this.luz(c, olha, LENTE * 1.24, LENTE * 1.24, (t) => ({ cor: farol.cor(grupo, t) === cor ? CORES[cor] : CORES.apagada }));
      // pala
      const pala = c.clone().addScaledVector(frente, 0.08);
      this.caixa([pala.x, pala.y + 0.135, pala.z], olha, 0.27, 0.015, 0.17, '#15171a');
      for (const s of [-1, 1]) this.caixa([pala.x + lado.x * s * 0.132, pala.y + 0.075, pala.z + lado.z * s * 0.132], olha, 0.014, 0.13, 0.17, '#15171a');
    });
  }

  /** O boneco, com os segundos que faltam, virado para o outro lado da rua (`rumo`). */
  private boneco([x, z]: readonly [number, number], rumo: number, farol: Semaforo, faixa: string): void {
    const frente = new Vector3(Math.sin(rumo), 0, Math.cos(rumo));
    const lado = new Vector3(Math.cos(rumo), 0, -Math.sin(rumo));
    const meio = new Vector3(x, this.altura(x, z) + PE.altura, z).addScaledVector(frente, POSTE.raio + PE.fundo / 2 + 0.015);
    this.caixa([meio.x, meio.y, meio.z], rumo, PE.largura, PE.caixa, PE.fundo, '#15171a');
    const c = (dx: number, dy: number) => meio.clone().addScaledVector(frente, PE.fundo / 2 + 0.006).addScaledVector(lado, dx).setY(meio.y + dy);
    this.luz(c(0, 0.17), rumo, 0.29, 0.29, (t) => ({ cor: farol.pe(faixa, t).cor === 'vermelho' ? CORES.vermelho : CORES.apagada, quadro: DESENHO.parado }));
    // o verde divide o quadro de baixo com a contagem
    this.luz(c(-0.085, -0.17), rumo, 0.17, 0.27, (t) => {
      const { cor, resta } = farol.pe(faixa, t);
      const aceso = cor === 'verde' || (cor === 'pisca' && resta % 0.8 > 0.35);
      return { cor: aceso ? CORES.verde : CORES.apagada, quadro: DESENHO.andando };
    });
    const algarismo = (casa: 1 | 10) => (t: number) => {
      const { cor, resta } = farol.pe(faixa, t);
      const n = Math.ceil(resta);
      if (cor === 'vermelho' || (casa === 10 && n < 10)) return { cor: CORES.apagada, quadro: DESENHO.zero + 8 };
      return { cor: cor === 'pisca' ? CORES.amarelo : CORES.verde, quadro: DESENHO.zero + (Math.floor(n / casa) % 10) };
    };
    this.luz(c(0.045, -0.17), rumo, 0.085, 0.17, algarismo(10));
    this.luz(c(0.12, -0.17), rumo, 0.085, 0.17, algarismo(1));
  }
}
