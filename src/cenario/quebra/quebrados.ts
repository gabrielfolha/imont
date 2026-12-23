import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, type Material, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { type V3, girar, juntar, limitar, soma, somaVezes, sub, tamanho, vezes } from '../../fisica/matematica';
import { type EspeciePlantada, medidasDaArvore } from '../../mapa/arvores';
import type { Objeto } from '../../mapa/objetos';
import { type Impacto, type Mexido, type Quebra, type Rombo, foraDePrumo, giroDoTombo, peDe, poseEntre, velocidadeDe } from '../../quebra/quebra';
import { type Reacao, energiaParaSoltar, plantadaEm, reacaoDe } from '../../quebra/reacoes';
import type { Alvenaria, Fatia, Peca } from '../malha';
import { desenhar } from '../pintura';
import type { Vao } from '../rua/fiacao';
import { sorteio } from '../ruido';
import { type Guardado, devolver, esconder, extrair } from './fatias';
import { FiosSoltos } from './fios';
import { Marcas } from './marcas';
import { MurosAbertos } from './muros';
import { Particulas } from './particulas';
import { amassar, cortar, dobrar, farpas, vincar } from './talho';

const PASSO = 1 / 240;
/** Onde o cano da placa dobra, a partir do chão. */
const DOBRA = [0.05, 0.4] as const;
const MAXIMO_DE_VERTICES = 16_000;

const liso = (color: string, roughness: number) => new MeshStandardMaterial({ color, roughness });
/** Quanto o pé da placa arrancada entorta, em rad. */
const PE_TORTO = 0.6;

const VERDES = ['#3d6529', '#4b7a30', '#5c8b3a', '#739a45'];
/** Cor do que cai da copa, quando não é só folha verde. */
const FLORES: Partial<Record<EspeciePlantada, string[]>> = { ipe: ['#f2b705', '#ffcf2b', '#e59d04'], extremosa: [...VERDES, '#c9447e', '#d9679a'] };
/** Onde fica a lâmpada no braço do poste, nas medidas de quem o desenha. */
const LAMPADA = { x: -1.74, y: 6.545, l: 0.44, c: 0.16 } as const;
const PO: Partial<Record<Reacao['materia'], string>> = { concreto: '#bdb6aa', reboco: '#cdc2b0', barro: '#b98263', madeira: '#968e83', plastico: '#a9a69e', metal: '#a9a69e' };
const CACO: Partial<Record<Reacao['materia'], string[]>> = {
  concreto: ['#a9a297', '#8f887d', '#bdb6aa'], reboco: ['#c9bda9', '#b3a48e', '#a35a3c'], barro: ['#a5552f', '#b9653b', '#3f2d20'], madeira: ['#c9a672', '#b48c57', '#5a4a3b'], plastico: ['#dd4d14', '#2b2d31', '#e6e2d6'],
};

interface Balanco {
  para: readonly [number, number];
  amplitude: number;
  hora: number;
  /** Idas e voltas por segundo e quanto perde por segundo. */
  ritmo: number;
  freio: number;
}

/** O que um pedaço do mapa desenhou e pode sair do lugar, quebrar ou se marcar. */
export interface Desenhadas {
  derrubaveis: readonly Peca[];
  vaos: readonly Vao[];
  alvenarias: readonly Alvenaria[];
}

/** Um objeto fora do desenho em grupo, com malha própria. */
interface Vivo {
  objeto: Objeto;
  reacao: Reacao;
  pe: V3;
  /** A posição do objeto quando `pe` foi medido. */
  em: V3;
  peca: Peca;
  /** O que estava em cada trecho de malha de onde ela saiu. */
  guardados: Map<Fatia, Guardado>;
  grupo: Group;
  malhas: Mesh[];
  /** A placa antes de entortar, para dobrar sempre a partir dela. */
  retas: BufferGeometry[] | null;
  curva: number;
  /** Com que tombo a placa está dobrada agora, para não refazer a dobra parada. */
  dobrada: readonly [number, number] | null;
  /** Inclinação desenhada agora. */
  tombo: [number, number];
  balanco: Balanco | null;
  toco: Group | null;
  luz: { material: MeshStandardMaterial; pisca: number } | null;
  /** Até onde a folha de um portão estufou, e para que lado: caída, é nessa barriga que ela se apoia. */
  barriga: V3;
  /** Ficou com marca: não volta mais para o grupo. */
  marcado: boolean;
  /** Com que pose já está desenhado o que parou: enquanto ela não muda, não há o que fazer. */
  parada: Mexido['agora'] | null;
  longe: boolean;
}

/** Distância de um ponto ao trecho de alvenaria, vista de cima. */
function longeDe({ a, b }: Alvenaria, x: number, z: number): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = limitar(((x - a[0]) * dx + (z - a[1]) * dz) / Math.max(1e-9, dx * dx + dz * dz), 0, 1);
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
}

const coresDaFolha = (o: Objeto): string[] => FLORES[plantadaEm(o).especie] ?? VERDES;
const chave = (nome: string, x: number, z: number) => `${nome}|${Math.floor(x)}|${Math.floor(z)}`;
/** Poste de rua, com fiação: o de iluminação é de ferro e entorta como as placas. */
const deConcreto = (v: Vivo) => v.objeto.nome === 'poste' && v.reacao.materia === 'concreto';
/** Folha de portão, de chapa ou de barras. */
const eFolha = (o: Objeto, r: Reacao) => o.nome === 'portao' || (o.nome === 'grade' && r.jeito === 'tomba');
/** Afunda onde o carro pegou, mesmo sem sair do lugar. */
const eChapa = (o: Objeto, r: Reacao) => r.jeito === 'amassa' || eFolha(o, r);
const esconderTodas = (fatias: readonly Fatia[]) => new Map(fatias.map((f) => [f, esconder(f)]));
const devolverTodas = (guardados: ReadonlyMap<Fatia, Guardado>) => guardados.forEach((g, f) => devolver(f, g));
const perto = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z) < 0.35;

/** Um metro e pouco de poste, aberto em volta: concreto lascado no meio, onde o carro pegou, e trincas dando a volta. */
function texturaDeTrincas() {
  const L = 512;
  return desenhar(L, L, (c) => {
    const r = sorteio(417);
    c.clearRect(0, 0, L, L);
    // cada trinca fecha a volta no mesmo ponto em que começou, e afina para trás do poste
    for (let k = 0; k < 9; k++) {
      const meio = L * (0.55 + (k - 4) * 0.075 + (r() - 0.5) * 0.03);
      const [f1, f2, f3] = [r() * 6, r() * 6, r() * 6];
      const y = (x: number) => {
        const a = (x / L) * Math.PI * 2;
        return meio + Math.sin(a + f1) * 9 + Math.sin(a * 5 + f2) * 4 + Math.sin(a * 13 + f3) * 2.6;
      };
      const grossa = 6.5 - Math.abs(k - 4) * 1.15;
      for (let x = 0; x < L; x += 6) {
        const perto = 0.35 + 0.65 * Math.cos(((x - L / 2) / L) * Math.PI) ** 2;
        if (k % 3 === 1 && perto < 0.6) continue;
        c.strokeStyle = `rgba(30,27,24,${0.95 * perto})`;
        c.lineWidth = Math.max(0.8, grossa * perto * (0.6 + r() * 0.7));
        c.beginPath();
        c.moveTo(x, y(x));
        c.lineTo(x + 6.5, y(x + 6.5));
        c.stroke();
      }
    }
    // racha em pé, ligando as voltas
    c.strokeStyle = 'rgba(30,27,24,.8)';
    for (let k = 0; k < 7; k++) {
      let [x, y] = [L * (0.5 + (r() - 0.5) * 0.55), L * (0.34 + r() * 0.2)];
      c.lineWidth = 1.5 + r() * 2;
      c.beginPath();
      c.moveTo(x, y);
      for (let e = 0; e < 7; e++) c.lineTo((x += (r() - 0.5) * 16), (y += 9 + r() * 10));
      c.stroke();
    }
    const casca = (raio: number, cor: string) => {
      c.fillStyle = cor;
      c.beginPath();
      for (let a = 0; a < 26; a++) {
        const d = raio * (0.75 + r() * 0.4);
        c.lineTo(L / 2 + Math.cos(a * 0.2417) * d * 1.25, L * 0.55 + Math.sin(a * 0.2417) * d);
      }
      c.fill();
    };
    // a capa saltou: beirada clara, miolo escuro com pedrisco e o ferro à vista
    casca(74, '#c2bbae');
    casca(62, '#6d665c');
    for (let k = 0; k < 150; k++) {
      const [a, d] = [r() * 6.28, Math.sqrt(r()) * 50];
      c.fillStyle = ['#8d857a', '#57514a', '#a39a8c'][Math.floor(r() * 3)]!;
      c.beginPath();
      c.ellipse(L / 2 + Math.cos(a) * d * 1.25, L * 0.55 + Math.sin(a) * d, 2 + r() * 4, 1.5 + r() * 3, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#553524';
    c.fillRect(L / 2 - 26, L * 0.55 - 44, 5, 88);
    c.fillRect(L / 2 + 31, L * 0.55 - 36, 5, 74);
  });
}

/**
 * Desenha o que a física derrubou. Enquanto ninguém bate, a rua continua inteira nas malhas em grupo e isto aqui não
 * faz nada; na batida, a peça sai do grupo no mesmo quadro, com a mesma cara, e passa a andar sozinha.
 */
export class Quebrados {
  readonly grupo = new Group();
  private readonly pecas = new Map<string, Peca[]>();
  /** O desenho do que anda sozinho: não se acha pelo lugar. */
  private readonly donos = new Map<Objeto, Peca>();
  private readonly vivos = new Map<Objeto, Vivo>();
  private readonly daPeca = new Map<Peca, Vivo>();
  private readonly fios = new Map<Vao, { solto: FiosSoltos; guardados: Map<Fatia, Guardado> }>();
  private readonly voando: Particulas;
  private readonly marcas = new Marcas();
  private readonly muros = new MurosAbertos();
  private readonly trinca: MeshStandardMaterial;
  /** Cores lisas do que só aparece quando quebra. */
  private readonly miolo = liso('#c9a672', 0.95);
  private readonly partido = liso('#aca59a', 1);
  private readonly ferrugem = liso('#6b3a22', 0.95);
  private readonly fio = liso('#17181a', 0.8);
  private vaos: readonly Vao[] = [];
  private alvenarias: readonly Alvenaria[] = [];
  private quebra: Quebra | null = null;
  private soltar: (() => void)[] = [];
  private relogio = 0;
  private ensaio: Object3D | null = null;
  private readonly sorte = sorteio(58);

  constructor(private readonly chao: (x: number, z: number) => number) {
    this.voando = new Particulas(chao);
    this.trinca = new MeshStandardMaterial({ map: texturaDeTrincas(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.grupo.add(this.voando.grupo, this.marcas.malha, this.muros.grupo);
  }

  /** Um pedaço do mapa acabou de entrar: as peças dele, a fiação e onde há reboco. As posições são do mundo. */
  registrar({ derrubaveis, vaos, alvenarias }: Desenhadas): void {
    this.vaos = [...this.vaos, ...vaos];
    this.alvenarias = [...this.alvenarias, ...alvenarias];
    this.muros.registrar(derrubaveis);
    for (const p of derrubaveis) {
      const k = chave(p.nome, p.x, p.z);
      const lista = this.pecas.get(k);
      if (lista) lista.push(p);
      else this.pecas.set(k, [p]);
    }
  }

  /** `peca` é o desenho deste objeto, que não fica sempre no mesmo lugar. */
  registrarDono(objeto: Objeto, peca: Peca): void {
    this.donos.set(objeto, peca);
  }

  /** O pedaço do mapa saiu: esquece as peças dele, com o que delas estava caído. */
  largar({ derrubaveis, vaos, alvenarias }: Desenhadas): void {
    const [semVaos, semAlvenarias] = [new Set(vaos), new Set(alvenarias)];
    this.vaos = this.vaos.filter((v) => !semVaos.has(v));
    this.alvenarias = this.alvenarias.filter((v) => !semAlvenarias.has(v));
    const saem = new Set(derrubaveis);
    this.muros.largar(saem);
    for (const p of derrubaveis) {
      const k = chave(p.nome, p.x, p.z);
      this.pecas.set(k, this.pecas.get(k)?.filter((x) => x !== p) ?? []);
    }
    for (const v of [...this.vivos.values()]) if (saem.has(v.peca)) this.juntar(v);
    for (const vao of [...this.fios.keys()]) if (semVaos.has(vao)) this.juntarFios(vao);
  }

  /** Esta peça está fora do grupo: caída, torta ou ainda balançando. */
  tem(peca: Peca): boolean {
    return this.daPeca.has(peca) || this.muros.tem(peca) || [...this.fios.keys()].some((v) => v.peca === peca);
  }

  /** As malhas grandes em que a peça aparece mudaram: outra versão do pedaço entrou ou saiu. Fora do grupo, ela some também das novas. */
  redesenhou(peca: Peca, fatias: readonly Fatia[]): void {
    peca.fatias = fatias;
    if (this.muros.tem(peca)) return this.muros.redesenhou(peca, fatias);
    const fora = this.daPeca.get(peca) ?? [...this.fios].find(([v]) => v.peca === peca)?.[1];
    if (fora) fora.guardados = new Map(fatias.map((f) => [f, fora.guardados.get(f) ?? esconder(f)]));
  }

  /** Longe de quem joga, o que está caído nem é desenhado. */
  mostrar(peca: Peca, sim: boolean): void {
    this.muros.mostrar(peca, sim);
    const v = this.daPeca.get(peca);
    if (!v || v.longe !== sim) return;
    v.longe = !sim;
    v.parada = null;
    v.grupo.visible = sim;
    if (v.toco) v.toco.visible = sim;
  }

  /** O mapa inteiro saiu. */
  largarTudo(): void {
    this.reporTudo();
    this.pecas.clear();
    this.donos.clear();
    this.vaos = this.alvenarias = [];
  }

  /** Passa a mostrar as batidas desta partida. */
  ligar(quebra: Quebra): void {
    this.desligar();
    this.quebra = quebra;
    this.soltar = [quebra.ouvir((i) => this.bateu(i)), quebra.ouvirReposicao((objetos) => (quebra.mexidos.size === 0 ? this.reporTudo() : this.repor(new Set(objetos))))];
    quebra.cheioEm = (x, z) => this.trechoEm(x, z)?.topo ?? null;
  }

  desligar(): void {
    for (const f of this.soltar) f();
    this.soltar = [];
    this.quebra = null;
    this.reporTudo();
  }

  /** Um quadro. `entre` é quanto do último passo da física já se vê. */
  atualizar(dt: number, entre: number): void {
    this.relogio += dt;
    if (this.ensaio) return;
    this.voando.avancar(dt);
    for (const v of this.vivos.values()) this.mover(v, dt, entre);
    this.muros.atualizar(entre);
    for (const [vao, f] of this.fios) this.balancarFios(vao, f.solto, dt);
  }

  /** Mostra um de cada efeito, para a placa de vídeo preparar tudo antes do jogo; depois guarda. */
  ensaiar(sim: boolean): void {
    this.muros.ensaiar(sim);
    if (sim) {
      this.voando.ensaiar();
      this.marcas.por([0, 0.02, 0], [0, 1, 0], 0.001, 0.001);
      this.ensaio = new Mesh(new CylinderGeometry(0.001, 0.001, 0.001, 3), this.trinca);
      this.grupo.add(this.ensaio);
    } else {
      this.ensaio?.removeFromParent();
      this.ensaio = null;
      this.voando.limpar();
      this.marcas.limpar();
    }
  }

  /** Faz uma vez as contas de uma queda, com um desenho qualquer: a primeira de verdade já as acha prontas. */
  ensaiarQueda(fatias: readonly Fatia[], fios: Vao['fios']): void {
    for (const f of fatias) {
      const g = extrair(f, [0, 0, 0]);
      const { cima } = cortar(g, 0.4);
      vincar(g, [0.1, 0.3]);
      if (cima && g.attributes.position!.count < 600) amassar(cima, [0, 0.5, 0], [0, 0, 1], { fundo: 0.1, borda: 0 }, 0.4);
    }
    const solto = new FiosSoltos({ postes: [{ x: 0, z: 0 }, null], fios, peca: { nome: 'fio', x: 0, z: 0, dx: 1, dz: 0, fatias: [] } }, this.fio, this.chao);
    for (let k = 0; k < 20; k++) solto.avancar(1 / 60, (lado, p) => (lado ? somaVezes(p, [0, -0.2, 0.3], k) : p));
    solto.destruir();
  }

  // ---- batidas

  private bateu(i: Impacto): void {
    const { objeto } = i;
    const r = reacaoDe(objeto);
    this.espalhar(i, objeto, r);
    if (i.efeito === 'baque') return;
    if (i.rombo) {
      this.muros.abrir(i.rombo);
      return this.desabar(i.rombo, i);
    }
    // muro que racha perde o reboco
    if (r.jeito === 'abre' && i.velocidade > 0.7) return this.marcar(i);
    if (i.efeito === 'aguenta') {
      if (r.jeito === 'marca' && (r.materia === 'reboco' || r.materia === 'concreto') && i.velocidade > 0.7) this.marcar(i);
      if (!eChapa(objeto, r) || i.velocidade < 0.7) return;
    }
    const v = this.tirar(objeto, r);
    if (!v) return;
    const parte = Math.min(1, i.energia / energiaParaSoltar(r));
    const para: [number, number] = [i.direcao[0], i.direcao[2]];
    const onde = sub(i.onde, v.pe);
    if (eChapa(objeto, r) && i.efeito !== 'solta') this.afundar(v, onde, i);
    if (i.efeito === 'solta') this.partir(v, r, onde, i);
    else if (objeto.nome === 'arvore') v.balanco = { para, amplitude: r.fica && r.cede === 1 ? 0.006 + 0.05 * Math.sqrt(parte) : 0.03 + 0.16 * Math.sqrt(parte), hora: this.relogio, ritmo: r.cede === 1 ? 1.1 : 1.8, freio: 1.1 };
    else if (objeto.nome === 'poste') v.balanco = { para, amplitude: 0.005 + 0.02 * Math.sqrt(parte), hora: this.relogio, ritmo: 2.3, freio: 1.1 };
    else if (objeto.nome === 'placa') v.balanco = { para, amplitude: 0.04 + 0.1 * parte, hora: this.relogio, ritmo: 5, freio: 3.2 };
    if (deConcreto(v)) this.sofrerPoste(v, i);
  }

  /** Poeira, folhas, lascas e faíscas de uma batida. */
  private espalhar(i: Impacto, o: Objeto, r: Reacao): void {
    const { velocidade: v, onde, direcao } = i;
    if (v < 0.6) return;
    const { voando } = this;
    const baque = i.efeito === 'baque';
    const forca = Math.min(1, v / 11);
    const volta = vezes(direcao, -v * 0.1);
    const cor = PO[i.materia];
    const peso = Math.min(1, r.massa / 40 + (r.massa === 0 ? 1 : 0));
    if (cor && (v > 1.5 || r.massa === 0)) voando.poeira({ onde, quantos: Math.round((baque ? 5 : 15) * (0.3 + forca) * (0.4 + peso)), vai: soma(volta, [0, 0.5, 0]), espalha: 0.7 + v * 0.13, cor }, 0.2 + 0.32 * forca * (0.4 + peso));
    const cacos = CACO[i.materia];
    // cone e saco não soltam pedaço
    if (!baque && cacos && v > 1.2 && !(i.materia === 'plastico' && r.massa < 20)) {
      const madeira = i.materia === 'madeira' && i.efeito === 'solta' && r.jeito === 'parte';
      const quantos = madeira ? 26 : Math.round(22 * forca * (i.materia === 'plastico' ? 0.3 : 1));
      voando.lasca({ onde, quantos, vai: soma(vezes(direcao, v * (madeira ? 0.25 : -0.12)), [0, 0.9, 0]), espalha: 0.8 + v * 0.14, cor: cacos[0]! }, madeira ? [0.018, 0.13, 0.022] : [0.06, 0.038, 0.05], 0.1, cacos);
    }
    if (i.materia === 'metal' && v > 5) voando.faisca(onde, Math.round(v * 1.2));
    if (o.nome === 'arvore') this.desfolhar(i, o);
  }

  /** Onde o muro cai sobe a poeira do reboco, e a parte que o para-choque pegou vira caco de tijolo. */
  private desabar({ buraco: { paineis, para } }: Rombo, i: Impacto): void {
    const forca = Math.min(1, i.velocidade / 14);
    for (const { pe, meia, cheio, esfarela, coluna, banda } of paineis) {
      if (cheio < 0.1) continue;
      const onde = soma(pe, [0, meia[1], 0]);
      const vai: V3 = [para[0] * i.velocidade * 0.22, 0.5, para[1] * i.velocidade * 0.22];
      if (esfarela || (coluna + banda) % 2 === 0) this.voando.poeira({ onde, quantos: Math.round(4 + 7 * forca), vai, espalha: 0.9 + 0.8 * forca, cor: PO.reboco! }, 0.42 + 0.3 * forca);
      if (esfarela) this.voando.lasca({ onde, quantos: Math.round(10 + 12 * forca), vai: soma(vezes(vai, 1.6), [0, 0.6, 0]), espalha: 1.4 + forca, cor: CACO.barro![0]! }, [0.075, 0.045, 0.06], 0.3, [...CACO.barro!, CACO.reboco![0]!]);
    }
  }

  private desfolhar(i: Impacto, o: Objeto): void {
    if (i.efeito === 'aguenta') return;
    const { copa, raioCopa, fina } = medidasDaArvore(plantadaEm(o));
    const cores = coresDaFolha(o);
    const m = this.quebra!.mexidos.get(o);
    const pe = peDe(o);
    const meio = m?.solto ? soma(m.agora.pos, girar(m.agora.rot, [0, copa, 0])) : soma(pe, [0, copa, 0]);
    const quantos = i.efeito === 'solta' ? 60 : i.efeito === 'baque' ? Math.min(45, Math.round(i.velocidade * 9)) : fina ? 14 : 18 + Math.round(i.velocidade * 4);
    this.voando.folha({ onde: meio, quantos, vai: vezes(i.direcao, i.efeito === 'baque' ? 0 : i.velocidade * 0.12), espalha: 0.7 + i.velocidade * 0.12, cor: cores[0]! }, cores, raioCopa * 0.62);
  }

  /** O muro não cai: fica sem reboco onde o carro pegou. */
  private marcar(i: Impacto): void {
    const t = Math.hypot(i.direcao[0], i.direcao[2]);
    if (t < 0.7) return;
    const fora: V3 = [-i.direcao[0] / t, 0, -i.direcao[2] / t];
    const v = Math.min(14, i.velocidade);
    const altura = 0.2 + v * 0.04;
    // na frente dos terrenos só há reboco até certa altura: dali para cima é grade, e no vão do portão, chapa
    const [x, y, z] = i.onde;
    const { objeto: o } = i;
    const topo = o.cheio === undefined ? (this.trechoEm(x, z)?.topo ?? Infinity) : peDe(o)[1] + o.cheio;
    const cabe = Math.min(y, topo - altura / 2);
    if (cabe < y - 0.3) return;
    this.marcas.por([x, cabe, z], fora, 0.26 + v * 0.075, altura);
  }

  private trechoEm(x: number, z: number): Alvenaria | null {
    let [achado, perto]: [Alvenaria | null, number] = [null, 0.5];
    for (const a of this.alvenarias) {
      const longe = longeDe(a, x, z);
      if (longe < perto) [achado, perto] = [a, longe];
    }
    return achado;
  }

  /** Chapa amassa: o miolo afunda e a beirada estufa. */
  private afundar(v: Vivo, onde: V3, i: Impacto): void {
    // cada batida divide a chapa mais um pouco: chega uma hora em que já está amassada o bastante
    if (v.malhas.reduce((s, m) => s + m.geometry.attributes.position!.count, 0) > MAXIMO_DE_VERTICES) return;
    const forca = Math.min(1, i.velocidade / 9);
    const { nome } = v.objeto;
    const folha = eFolha(v.objeto, v.reacao);
    // chapa grossa de caçamba quase não cede; a de portão vinca, afunda e só na batida que o arranca fica dobrada no meio
    const fundo = folha ? { solta: 0.1 + 0.14 * forca, cede: 0.05 + 0.12 * forca }[i.efeito as string] ?? 0.022 : nome === 'cacamba' ? 0.02 + 0.06 * forca : 0.08 + 0.22 * forca;
    v.malhas = v.malhas.map((malha) => {
      const nova = amassar(malha.geometry, onde, i.direcao, { fundo, borda: folha ? 0.02 + 0.07 * forca : 0 }, 0.3 + 0.35 * forca);
      malha.geometry.dispose();
      malha.geometry = nova;
      return malha;
    });
    if (folha && fundo > tamanho(v.barriga)) v.barriga = vezes(i.direcao, fundo);
    v.marcado = true;
  }

  private partir(v: Vivo, r: Reacao, onde: V3, i: Impacto): void {
    v.balanco = null;
    v.marcado = true;
    if (r.jeito === 'entorta') {
      this.preparar(v);
      return;
    }
    if (r.toco === 0) {
      if (r.materia === 'metal' && i.velocidade > 5) this.afundar(v, onde, i);
      return;
    }
    const poste = deConcreto(v);
    const toco = (v.toco = new Group());
    toco.position.set(...v.pe);
    toco.quaternion.set(...giroDoTombo(v.tombo));
    const por = (g: BufferGeometry, material: Material, pai: Object3D) => {
      const malha = new Mesh(g, material);
      malha.castShadow = malha.receiveShadow = true;
      pai.add(malha);
      return malha;
    };
    for (const malha of [...v.malhas]) {
      malha.geometry.computeBoundingBox();
      if (malha.geometry.boundingBox!.min.y >= r.toco) continue;
      const { cima, baixo, corte } = cortar(malha.geometry, r.toco);
      if (baixo) por(baixo, malha.material as Material, toco);
      malha.geometry.dispose();
      if (cima) malha.geometry = cima;
      else {
        malha.removeFromParent();
        v.malhas = v.malhas.filter((x) => x !== malha);
      }
      if (!corte) continue;
      const alto = poste ? 0.07 : corte.raio * 1.3;
      const miolo = poste ? this.partido : this.miolo;
      por(farpas(corte, r.toco, alto, true, this.sorte), miolo, toco);
      v.malhas.push(por(farpas(corte, r.toco, alto, false, this.sorte), miolo, v.grupo));
      if (poste) for (const pai of [toco, v.grupo]) this.ferros(corte, r.toco, pai, pai === toco, por);
    }
    this.grupo.add(toco);
  }

  /** Vergalhões tortos saindo do concreto partido. */
  private ferros({ x, z, raio }: { x: number; z: number; raio: number }, y: number, pai: Object3D, cima: boolean, por: (g: BufferGeometry, m: Material, pai: Object3D) => Mesh): void {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.5;
      const l = 0.16 + this.sorte() * 0.16;
      const g = new CylinderGeometry(0.006, 0.006, l, 5);
      g.translate(0, (cima ? l : -l) / 2, 0);
      g.rotateX((this.sorte() - 0.3) * 0.9).rotateZ((this.sorte() - 0.5) * 0.9);
      g.translate(x + Math.cos(a) * raio * 0.68, y, z + Math.sin(a) * raio * 0.68);
      por(g, this.ferrugem, pai);
    }
  }

  /** O poste trinca no pé, a luz pisca e os fios balançam. */
  private sofrerPoste(v: Vivo, i: Impacto): void {
    if (i.efeito === 'cede' && !v.marcado && v.objeto.forma.tipo === 'cilindro') {
      const { raio } = v.objeto.forma;
      const anel = new Mesh(new CylinderGeometry(raio + 0.001, raio + 0.005, 1.1, 14, 1, true), this.trinca);
      anel.position.y = 0.55;
      // o meio do desenho fica virado para quem bateu
      anel.rotation.y = Math.atan2(i.direcao[0], i.direcao[2]);
      anel.receiveShadow = true;
      v.grupo.add(anel);
      v.marcado = true;
    }
    v.luz ??= this.acender(v);
    v.luz.pisca = this.relogio + (i.efeito === 'balanca' ? 1.6 : i.efeito === 'cede' ? 4.5 : 0.9);
    const [x, , z] = v.pe;
    for (const vao of this.vaos) if (vao.postes.some((p) => p && perto(p, x, z))) this.tirarFios(vao);
  }

  // ---- do grupo para fora e de volta

  private achar(nome: string, x: number, z: number): Peca | undefined {
    for (let i = -1; i <= 1; i++) {
      for (let k = -1; k <= 1; k++) {
        const p = this.pecas.get(chave(nome, x + i, z + k))?.find((q) => perto(q, x, z));
        if (p) return p;
      }
    }
    return undefined;
  }

  private tirar(objeto: Objeto, reacao: Reacao): Vivo | null {
    const ja = this.vivos.get(objeto);
    if (ja) return ja;
    const pe = peDe(objeto);
    const peca = this.donos.get(objeto) ?? this.achar(objeto.nome, pe[0], pe[2]);
    if (!peca) return null;
    // coisa com mais de um corpo, como a caçamba, tem um desenho só
    const dela = this.daPeca.get(peca);
    if (dela) return dela;
    const grupo = new Group();
    grupo.position.set(...pe);
    const malhas = (peca.refazer?.() ?? peca.fatias).map((f) => {
      const malha = new Mesh(extrair(f, pe), f.malha.material);
      malha.castShadow = f.malha.castShadow;
      malha.receiveShadow = f.malha.receiveShadow;
      return malha;
    });
    grupo.add(...malhas);
    this.grupo.add(grupo);
    const v: Vivo = { objeto, reacao, pe, em: objeto.pos, peca, guardados: esconderTodas(peca.fatias), grupo, malhas, retas: null, curva: 0, dobrada: null, tombo: [0, 0], balanco: null, toco: null, luz: null, barriga: [0, 0, 0], marcado: false, parada: null, longe: false };
    this.vivos.set(objeto, v);
    this.daPeca.set(peca, v);
    return v;
  }

  /** Devolve a peça ao grupo, inteira. */
  private juntar(v: Vivo): void {
    devolverTodas(v.guardados);
    for (const g of [v.grupo, v.toco]) {
      g?.traverse((o) => (o as Mesh).geometry?.dispose());
      g?.removeFromParent();
    }
    v.retas?.forEach((g) => g.dispose());
    v.luz?.material.dispose();
    this.vivos.delete(v.objeto);
    this.daPeca.delete(v.peca);
  }

  private tirarFios(vao: Vao): void {
    const ja = this.fios.get(vao);
    if (ja) return ja.solto.acordar();
    const solto = new FiosSoltos(vao, this.fio, this.chao);
    this.grupo.add(solto.malha);
    this.fios.set(vao, { solto, guardados: esconderTodas(vao.peca.fatias) });
  }

  private juntarFios(vao: Vao): void {
    const f = this.fios.get(vao)!;
    devolverTodas(f.guardados);
    f.solto.destruir();
    this.fios.delete(vao);
  }

  /** Só estes voltaram ao lugar. */
  private repor(objetos: ReadonlySet<Objeto>): void {
    this.muros.repor(objetos);
    for (const v of [...this.vivos.values()]) if (objetos.has(v.objeto)) this.juntar(v);
  }

  private reporTudo(): void {
    this.muros.repor();
    for (const v of [...this.vivos.values()]) this.juntar(v);
    for (const vao of [...this.fios.keys()]) this.juntarFios(vao);
    this.voando.limpar();
    this.marcas.limpar();
  }

  // ---- cada quadro

  private mover(v: Vivo, dt: number, entre: number): void {
    const m = this.quebra?.mexidos.get(v.objeto);
    if (v.luz) this.piscar(v.luz);
    if (m?.sumiu) return void (v.grupo.visible = false);
    if (m?.solto) {
      if (v.longe || (m.parado && v.parada === m.agora)) return;
      this.levar(v, m, dt, entre);
      // a placa ainda enrola o pé um pouco depois de parar
      v.parada = m.parado && (v.reacao.jeito !== 'entorta' || v.curva >= PE_TORTO) ? m.agora : null;
      return;
    }
    if (v.em !== v.objeto.pos) {
      [v.pe, v.em] = [peDe(v.objeto), v.objeto.pos];
      v.grupo.position.set(...v.pe);
    }
    // a inclinação chega aos poucos, em vez de saltar de um quadro para o outro
    const k = 1 - Math.exp(-dt * 22);
    const alvo = m?.tombo ?? [0, 0];
    v.tombo = [v.tombo[0] + (alvo[0] - v.tombo[0]) * k, v.tombo[1] + (alvo[1] - v.tombo[1]) * k];
    const [bx, bz] = this.vaivem(v);
    const tombo = [v.tombo[0] + bx, v.tombo[1] + bz] as const;
    if (v.reacao.jeito === 'entorta') this.entortar(v, tombo);
    else v.grupo.quaternion.set(...giroDoTombo(tombo));
    if (!m && !v.marcado && !v.balanco && (!v.luz || v.luz.pisca < this.relogio) && ![...this.fios.keys()].some((f) => f.postes.some((p) => p && perto(p, v.pe[0], v.pe[2])))) this.juntar(v);
  }

  private vaivem(v: Vivo): readonly [number, number] {
    const b = v.balanco;
    if (!b) return [0, 0];
    const t = this.relogio - b.hora;
    const a = b.amplitude * Math.exp(-t * b.freio);
    if (a < 0.0006) {
      v.balanco = null;
      return [0, 0];
    }
    const s = a * Math.sin(t * b.ritmo * Math.PI * 2);
    return [b.para[0] * s, b.para[1] * s];
  }

  private levar(v: Vivo, m: Mexido, dt: number, entre: number): void {
    const { pos, rot } = poseEntre(m, entre);
    const giro = juntar(rot, giroDoTombo(m.tombo));
    v.grupo.position.set(pos[0], pos[1] + Math.max(0, -girar(giro, v.barriga)[1]), pos[2]);
    if (v.reacao.jeito === 'entorta') {
      // o pé enrola enquanto a placa voa; o resto segue o corpo da física
      v.curva = Math.min(PE_TORTO, v.curva + dt * 6);
      const [x, z] = m.tombo;
      const t = Math.hypot(x, z);
      const para: readonly [number, number] = t > 0.01 ? [x / t, z / t] : [0, 1];
      const mais = Math.max(0, v.curva - t);
      this.entortar(v, [x + para[0] * mais, z + para[1] * mais]);
      v.grupo.quaternion.set(...juntar(rot, giroDoTombo([-para[0] * mais, -para[1] * mais])));
    } else v.grupo.quaternion.set(...giro);
    if (v.objeto.nome === 'arvore' && !m.parado && dt > 0) this.pingarFolhas(v, m, dt);
  }

  /** A árvore vai largando folha enquanto cai ou é arrastada. */
  private pingarFolhas(v: Vivo, m: Mexido, dt: number): void {
    if (velocidadeDe(m, PASSO) + foraDePrumo(m.agora.rot) < 0.4 || this.sorte() > dt * 14) return;
    const { copa, raioCopa } = medidasDaArvore(plantadaEm(v.objeto));
    const cores = coresDaFolha(v.objeto);
    this.voando.folha({ onde: soma(m.agora.pos, girar(m.agora.rot, [0, copa, 0])), quantos: 2, vai: [0, 0, 0], espalha: 0.6, cor: cores[0]! }, cores, raioCopa * 0.6);
  }

  private preparar(v: Vivo): void {
    if (v.retas) return;
    const [de, ate] = DOBRA;
    v.retas = v.malhas.map((malha) => vincar(malha.geometry, [0, 1, 2, 3, 4].map((k) => de + ((ate - de) * k) / 4)));
    v.malhas.forEach((malha, i) => {
      malha.geometry.dispose();
      malha.geometry = v.retas![i]!.clone();
    });
  }

  private entortar(v: Vivo, [x, z]: readonly [number, number]): void {
    this.preparar(v);
    if (v.dobrada && Math.hypot(v.dobrada[0] - x, v.dobrada[1] - z) < 1e-4) return;
    v.dobrada = [x, z];
    const a = Math.hypot(x, z);
    v.malhas.forEach((malha, i) => dobrar(malha.geometry, v.retas![i]!, a > 1e-5 ? [x / a, z / a] : [0, 1], a, DOBRA[0], DOBRA[1]));
  }

  /** De dia a lâmpada está apagada: só aparece no mau contato. */
  private acender({ peca: { dx, dz }, grupo }: Vivo): NonNullable<Vivo['luz']> {
    const { x, y, l, c } = LAMPADA;
    const material = new MeshStandardMaterial({ color: '#f3efe2', emissive: '#fff3dc', emissiveIntensity: 0 });
    const lampada = new Mesh(new BoxGeometry(l, 0.03, c), material);
    lampada.position.set(x * dx, y, x * dz);
    lampada.rotation.y = -Math.atan2(dz, dx);
    grupo.add(lampada);
    return { material, pisca: 0 };
  }

  /** Mau contato: a lâmpada falha sem ritmo certo e depois apaga. */
  private piscar(luz: NonNullable<Vivo['luz']>): void {
    const t = this.relogio;
    const falha = Math.sin(t * 47) + Math.sin(t * 31.7) + Math.sin(t * 13.1);
    luz.material.emissiveIntensity = luz.pisca > t ? (falha > 0.5 ? 6 : falha > -0.4 ? 1.2 : 0) : 0;
  }

  private balancarFios(vao: Vao, solto: FiosSoltos, dt: number): void {
    const postes = vao.postes.map((p) => p && [...this.vivos.values()].find((v) => v.objeto.nome === 'poste' && perto(p, v.pe[0], v.pe[2])));
    const mexidos = this.quebra?.mexidos;
    const andando = postes.some((v) => {
      const m = v && mexidos?.get(v.objeto);
      return v?.balanco || (m?.solto && !m.parado);
    });
    if (andando) solto.acordar();
    if (solto.quietos) {
      if (postes.every((v) => !v || !mexidos?.has(v.objeto))) this.juntarFios(vao);
      return;
    }
    const estouros = solto.avancar(dt, (lado, p) => {
      const v = postes[lado];
      if (!v) return p;
      const { position: o, quaternion: q } = v.grupo;
      return somaVezes([o.x, o.y, o.z], girar([q.x, q.y, q.z, q.w], sub(p, v.pe)), 1);
    });
    for (const e of estouros) this.voando.faisca(e, 14);
  }
}
