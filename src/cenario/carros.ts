import { BufferAttribute, type BufferGeometry, Color, Euler, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type FabricaCarro, type FichaCarro, type ModeloCarro, criarHatch91Estacionado, criarLumiar4Estacionado } from '../carros';
import { Dobradica, cortar, soltarEspelhos } from '../carros/comum/espelhos';
import type { FotoCarro } from '../fisica/carro';
import type { CarroDaRua } from '../fisica/frota';
import { baixado, carregarCarro, catalogo } from '../garagem/catalogo';
import type { Visual } from '../garagem/visual';
import { posicionar } from '../tela/carro';
import { SombraDeContato } from '../tela/contato';
import { SO_SOMBRA } from './ceu';
import { type PlacaParada, criarPlacas, moverPlaca } from './placas';
import { silhueta } from './silhueta';

/** Versão leve de cada carro que já vem com o jogo, pelo id da ficha. As dos outros vêm com a pasta deles. */
const PRONTOS: Record<string, FabricaCarro> = { hatch91: criarHatch91Estacionado, lumiar4: criarLumiar4Estacionado };

/** Versão leve do carro com este id, ou o modelo inteiro de quem não tem uma. Nulo enquanto ele não foi baixado. */
export function fabricaLeve(id: string): FabricaCarro | null {
  const m = baixado(id);
  return PRONTOS[id] ?? m?.criarEstacionado ?? m?.criar ?? null;
}

/** Uma malha do modelo leve. */
interface Parte {
  geometria: BufferGeometry;
  material: Material | Material[];
  /** Onde ela aparece no carro: uma vez na carroceria, ou uma em cada roda. */
  lugares: Lugar[];
  /** De que retrovisor de fora ela é (0 o esquerdo, 1 o direito), ou -1. */
  espelho: number;
  /** Recebe a cor do carro. */
  pintada: boolean;
  /** São as placas do carro: cada um escreve a sua. */
  placa: boolean;
  /** A mancha de contato no chão, que acompanha os pneus e não a lataria. */
  sombra: SombraDeContato | null;
  /** Não aparece: é o carro inteiro numa malha só, para o sol fazer a sombra dele. */
  silhueta: boolean;
}

interface Lugar {
  /** Que roda leva esta peça (de, dd, te, td), ou -1 se ela é da carroceria. */
  roda: number;
  /** O lugar dela na roda ou no carro. */
  lugar: Matrix4;
}

const COR_TESTE = '#12a4b6';
/** Um modelo desmontado em partes. */
interface Molde {
  partes: Parte[];
  /** As mesmas com os retrovisores soltos, para quem tem algum dobrado. São mais desenhos, e por isso só esses usam. */
  soltas: Parte[] | null;
  vidros: [Mesh, Mesh];
  pes: [Dobradica, Dobradica];
}
/** Ficam prontos para o próximo mapa. */
const moldes = new Map<string, Molde>();

const LANTERNAS = ['freio', 're', 'setaEsquerda', 'setaDireita'];
/** Uma lente só para todos os modelos: a cor vem de cada ponto da malha. */
const lentes = new Map<string, MeshStandardMaterial>();

/** Carro sem ninguém tem as luzes apagadas: freio, ré e setas são o mesmo plástico em outra cor, e viram uma peça. */
function juntarLanternas(lista: Parte[]): void {
  const grupos = new Map<string, Parte[]>();
  for (const p of lista) {
    const m = p.material;
    if (!(m instanceof MeshStandardMaterial) || !LANTERNAS.includes(m.name) || m.emissiveIntensity > 0) continue;
    const chave = [m.normalMap?.uuid, m.roughness, m.metalness].join();
    grupos.set(chave, [...(grupos.get(chave) ?? []), p]);
  }
  for (const [chave, partes] of grupos) {
    if (partes.length < 2) continue;
    const pecas = partes.map((p) => {
      const g = p.geometria.clone().applyMatrix4(p.lugares[0]!.lugar);
      const { color } = p.material as MeshStandardMaterial;
      const cores = new Float32Array(g.attributes.position!.count * 3);
      for (let i = 0; i < cores.length; i += 3) color.toArray(cores, i);
      return g.setAttribute('color', new BufferAttribute(cores, 3));
    });
    const geometria = mergeGeometries(pecas) as BufferGeometry | null;
    if (!geometria) continue;
    let material = lentes.get(chave);
    if (!material) {
      material = (partes[0]!.material as MeshStandardMaterial).clone();
      material.name = 'lanternas';
      material.color.set('#ffffff');
      material.vertexColors = true;
      lentes.set(chave, material);
    }
    lista.splice(lista.indexOf(partes[0]!), 1, { ...partes[0]!, geometria, material, lugares: [{ roda: -1, lugar: new Matrix4() }] });
    for (const p of partes.slice(1)) lista.splice(lista.indexOf(p), 1);
  }
}

const CONTORNO = new MeshBasicMaterial({ name: 'silhueta' });

/** O que na malha de um carro faz sombra. Farol e lanterna ficam dentro do contorno da lataria: a sombra é a mesma sem eles. */
const fazSombra = ({ material, placa, sombra }: Parte) => !sombra && !placa && (Array.isArray(material) || !SEM_SOMBRA.includes(material.name));

function moldeDe(ficha: FichaCarro, criar: FabricaCarro): Molde {
  let molde = moldes.get(ficha.id);
  if (molde) return molde;
  const modelo = criar(ficha);
  modelo.definirCor(COR_TESTE);
  modelo.grupo.position.set(0, 0, 0);
  modelo.grupo.updateMatrixWorld(true);
  const { de, dd, te, td } = modelo.rodas;
  const rodas: Object3D[] = [de, dd, te, td];
  const cor = new Color(COR_TESTE);
  const { esquerdo, direito } = modelo.retrovisores;
  const vidros: Molde['vidros'] = [esquerdo, direito];
  const lista: Parte[] = [];
  const pintadas = new Set<MeshStandardMaterial>();
  modelo.grupo.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    const material = o.material as Material | Material[];
    const pintada = material instanceof MeshStandardMaterial && material.color.equals(cor);
    if (pintada) pintadas.add(material);
    let pai: Object3D | null = o;
    while (pai && !rodas.includes(pai)) pai = pai.parent;
    const lugar = pai ? pai.matrixWorld.clone().invert().multiply(o.matrixWorld) : o.matrixWorld.clone();
    const roda = pai ? rodas.indexOf(pai) : -1;
    const geometria = o.geometry as BufferGeometry;
    // as quatro rodas são a mesma malha: saem num desenho só
    const igual = roda < 0 ? undefined : lista.find((p) => p.geometria === geometria && p.material === material);
    if (igual) igual.lugares.push({ roda, lugar });
    else lista.push({ geometria, material, lugares: [{ roda, lugar }], espelho: vidros.indexOf(o), pintada, placa: o.name === 'placa', sombra: null, silhueta: false });
  });
  juntarLanternas(lista);
  // as rodas entram como estão no modelo: o pouco que elas viram não muda a mancha no chão
  const contorno = silhueta(lista.filter(fazSombra).map(({ geometria, material, lugares }) => ({ geometria, material, lugares: lugares.map(({ roda, lugar }) => (roda < 0 ? lugar : rodas[roda]!.matrixWorld.clone().multiply(lugar))) })));
  lista.push({ geometria: contorno, material: CONTORNO, lugares: [{ roda: -1, lugar: new Matrix4() }], espelho: -1, pintada: false, placa: false, sombra: null, silhueta: true });
  const sombra = new SombraDeContato(ficha);
  lista.push({ geometria: sombra.geometry as BufferGeometry, material: sombra.material as Material, lugares: [{ roda: -1, lugar: sombra.matrix }], espelho: -1, pintada: false, placa: false, sombra, silhueta: false });
  // a cor de cada carro vem por cima do branco
  for (const m of pintadas) m.color.set('#ffffff');
  moldes.set(ficha.id, (molde = { partes: lista, soltas: null, vidros, pes: [new Dobradica(1, esquerdo), new Dobradica(-1, direito)] }));
  return molde;
}

const PARADA = new Matrix4();

function soltasDe(ficha: FichaCarro): Parte[] {
  const { partes, vidros, pes, soltas } = moldes.get(ficha.id)!;
  if (soltas) return soltas;
  const centros = [vidros[0].position, vidros[1].position] as const;
  return (moldes.get(ficha.id)!.soltas = partes.flatMap((p) => {
    const { roda, lugar } = p.lugares[0]!;
    const inteira = roda >= 0 || p.espelho >= 0 || p.placa || p.sombra || p.silhueta || !p.geometria.index || !lugar.equals(PARADA);
    const c = inteira ? null : cortar(p.geometria, centros, ficha.largura);
    if (!c) return [p];
    return [{ ...p, geometria: c.resto }, ...c.conchas.flatMap((k, i): Parte[] => {
      if (!k) return [];
      pes[i]!.medir(k);
      return [{ ...p, geometria: k.geometria, espelho: i }];
    })];
  }));
}

/** Os que já vêm com o jogo. */
export const adiantaveis: readonly string[] = Object.keys(PRONTOS);
/** Desmonta um carro já baixado antes de alguém o ver. */
export function adiantarMolde(id: string): void {
  const [c, criar] = [catalogo.find((x) => x.id === id), fabricaLeve(id)];
  if (c && criar) moldeDe(c.ficha, criar);
}

/** Lado do quadrado em que carros vizinhos são desenhados juntos: o que está fora da vista não custa nada. */
const VIZINHANCA = 36;
const MEIO_ANDAR = 2.5;
const SEM_SOMBRA = ['farol', 'lanternas', ...LANTERNAS];
/** Lugares de uma turma aberta por quem chega depois: os próximos entram nela. */
const RESERVA = 6;
/** Quadros entre uma leva de placas novas e a outra, para quem vai chegando aos poucos. */
const ESPERA_PLACAS = 20;

/** Carros iguais e vizinhos: uma malha por peça, com uma cópia para cada um (quatro, nas rodas). */
interface Turma {
  /** Modelo e quadrado do mapa. Os de retrovisor dobrado ficam numa turma à parte no mesmo quadrado. */
  chave: string;
  dobrada: boolean;
  cabem: number;
  /** Os primeiros lugares, sem buraco no meio. */
  copias: Copia[];
  pecas: { parte: Parte; malha: InstancedMesh }[];
}

/** Um carro na turma dele. */
interface Copia {
  turma: Turma;
  /** Posição dele nas malhas da turma. */
  vez: number;
  placas: PlacaParada[];
  /** A pose que está na tela. Nula: ainda não apareceu ou está escondido. */
  foto: FotoCarro | null;
}

/** Um carro com pintura ou roda que as cópias não têm. */
interface Avulso {
  modelo: ModeloCarro;
  foto: FotoCarro | null;
}

const UM = new Vector3(1, 1, 1);
const SUMIDO = new Vector3(0, 0, 0);

/**
 * Os carros em que não há ninguém, na versão leve do modelo, na cor e com a placa de cada um, onde a física os deixou.
 * Os iguais e vizinhos saem num desenho só por peça, e quem está quieto não custa conta nenhuma.
 */
export class CarrosNaRua {
  readonly grupo = new Group();
  private readonly copias = new Map<CarroDaRua, Copia>();
  private readonly avulsos = new Map<CarroDaRua, Avulso>();
  private readonly pedidos = new Set<string>();
  private placas: { malha: Mesh; de: Map<PlacaParada, number> } | null = null;
  private refazerPlacas = false;
  private esperaPlacas = 0;
  private readonly turmas = new Map<string, Turma[]>();

  /** `proprio` diz como é o carro que tem visual só dele; nulo para os outros, que só têm cor. */
  constructor(private readonly proprio: (c: CarroDaRua) => Visual | null = () => null, private readonly vizinhanca = VIZINHANCA) {}

  /** O modelo só dele, de quem tem visual próprio. */
  avulso(c: CarroDaRua): ModeloCarro | null {
    return this.avulsos.get(c)?.modelo ?? null;
  }

  /** Lugar de cada peça de um carro desenhado junto com os iguais, com o nome do material dela. */
  copia(c: CarroDaRua): { nome: string; roda: number; lugar: Matrix4; cor: Color | null }[] | null {
    const copia = this.copias.get(c);
    if (!copia) return null;
    return [
      ...copia.turma.pecas.filter((p) => !p.parte.silhueta).flatMap(({ parte: { lugares, pintada }, malha }) => lugares.map(({ roda }, k) => {
        const [lugar, cor, i] = [new Matrix4(), pintada ? new Color() : null, copia.vez * lugares.length + k];
        malha.getMatrixAt(i, lugar);
        if (cor) malha.getColorAt(i, cor);
        return { nome: malha.name, roda, lugar, cor };
      })),
      ...copia.placas.map((p) => ({ nome: `placa ${p.texto}`, roda: -1, lugar: p.lugar.clone(), cor: null })),
    ];
  }

  /** Mudou a pintura ou a roda deste carro. */
  refazer(c: CarroDaRua): void {
    const a = this.avulsos.get(c);
    if (a) this.grupo.remove(a.modelo.grupo);
    this.avulsos.delete(c);
  }

  /** O carro foi embora. */
  tirar(c: CarroDaRua): void {
    this.refazer(c);
    const copia = this.copias.get(c);
    if (!copia) return;
    this.esconder(c, copia);
    this.copias.delete(c);
    this.refazerPlacas = true;
    this.sairDaTurma(copia);
  }

  /** O último da turma ocupa o lugar de quem saiu; sem ninguém, a turma acaba. */
  private sairDaTurma({ turma, vez }: Copia): void {
    const { copias, pecas } = turma;
    const ultima = copias.pop()!;
    const [m, cor] = [new Matrix4(), new Color()];
    for (const { parte, malha } of pecas) {
      const n = parte.lugares.length;
      malha.count = copias.length * n;
      for (let k = 0; ultima.vez !== vez && k < n; k++) {
        malha.getMatrixAt(ultima.vez * n + k, m);
        malha.setMatrixAt(vez * n + k, m);
        malha.instanceMatrix.needsUpdate = true;
        if (!malha.instanceColor) continue;
        malha.getColorAt(ultima.vez * n + k, cor);
        malha.setColorAt(vez * n + k, cor);
        malha.instanceColor.needsUpdate = true;
      }
      if (copias.length > 0) malha.computeBoundingSphere();
      else {
        this.grupo.remove(malha);
        malha.dispose();
      }
    }
    if (ultima.vez !== vez) {
      ultima.vez = vez;
      copias[vez] = ultima;
    }
    if (copias.length > 0) return;
    const outras = this.turmas.get(turma.chave)!.filter((t) => t !== turma);
    if (outras.length > 0) this.turmas.set(turma.chave, outras);
    else this.turmas.delete(turma.chave);
  }

  /** Põe cada um no lugar. `inteiro` é o que está na tela com o modelo completo, e aqui some. */
  atualizar(carros: readonly CarroDaRua[], inteiro: CarroDaRua | null, foto: (c: CarroDaRua) => FotoCarro): void {
    const novos = carros.filter((c) => !this.copias.has(c) && !this.avulsos.has(c));
    if (novos.length > 0) this.receber(novos);
    for (const c of carros) {
      const copia = this.copias.get(c);
      if (copia) {
        if (c === inteiro) this.esconder(c, copia);
        else this.por(c, copia, foto(c));
      }
      const avulso = this.avulsos.get(c);
      if (!avulso) continue;
      avulso.modelo.grupo.visible = c !== inteiro;
      if (c === inteiro) continue;
      const agora = foto(c);
      if (agora === avulso.foto) continue;
      avulso.foto = agora;
      posicionar(avulso.modelo, agora, c.carro.pedais.volante * c.carro.geometria.volanteMaximo);
    }
    this.esperaPlacas--;
    if (this.refazerPlacas && this.esperaPlacas <= 0) this.escreverPlacas();
  }

  private receber(novos: readonly CarroDaRua[]): void {
    const vizinhos = new Map<string, { ficha: FichaCarro; criar: FabricaCarro; carros: CarroDaRua[] }>();
    for (const c of novos) {
      const { ficha } = c.carro;
      const criar = fabricaLeve(ficha.id);
      if (!criar) {
        this.pedir(ficha.id);
        continue;
      }
      const visual = this.proprio(c);
      if (visual) {
        this.avulsos.set(c, this.montar(c, criar, visual));
        continue;
      }
      const [x, y, z] = c.objeto.pos;
      const chave = [ficha.id, Math.floor(x / this.vizinhanca), Math.floor(z / this.vizinhanca), Math.round(y / MEIO_ANDAR)].join();
      let t = vizinhos.get(chave);
      if (!t) vizinhos.set(chave, (t = { ficha, criar, carros: [] }));
      t.carros.push(c);
    }
    const primeiros = this.copias.size === 0;
    for (const [chave, { ficha, criar, carros }] of vizinhos) this.juntar(chave, carros, moldeDe(ficha, criar).partes, primeiros);
  }

  private pedir(id: string): void {
    if (this.pedidos.has(id)) return;
    this.pedidos.add(id);
    void carregarCarro(id).catch(() => this.pedidos.delete(id));
  }

  private montar(c: CarroDaRua, criar: FabricaCarro, { cor, acabamento, roda }: Visual): Avulso {
    const modelo = criar(c.carro.ficha);
    if (cor) modelo.definirCor(cor, acabamento);
    if (roda) modelo.definirRoda(roda);
    modelo.definirPlaca?.(c.identidade.placa);
    soltarEspelhos(modelo, c.carro.ficha);
    modelo.grupo.name = `carro ${c.identidade.placa}`;
    modelo.grupo.add(new SombraDeContato(c.carro.ficha));
    this.grupo.add(modelo.grupo);
    return { modelo, foto: null };
  }

  /** `juntos`: chegaram todos de uma vez, e a turma é do tamanho exato deles. */
  private juntar(chave: string, carros: readonly CarroDaRua[], molde: readonly Parte[], juntos: boolean): void {
    const placas = molde.filter((p) => p.placa);
    carros.forEach((c, i) => {
      const escritas = placas.map((p): PlacaParada => ({ geometria: p.geometria, lugar: new Matrix4(), texto: c.identidade.placa }));
      const copia: Copia = { ...this.entrar(chave, false, molde, juntos ? carros.length : Math.max(RESERVA, carros.length - i)), placas: escritas, foto: null };
      this.copias.set(c, copia);
      this.ocupar(c, copia);
      this.por(c, copia, c.carro.foto());
    });
    this.refazerPlacas = true;
  }

  /** O próximo lugar livre numa turma daqui, aberta agora se for preciso. */
  private entrar(chave: string, dobrada: boolean, molde: readonly Parte[], cabem: number): Pick<Copia, 'turma' | 'vez'> {
    const abertas = this.turmas.get(chave) ?? [];
    this.turmas.set(chave, abertas);
    let turma = abertas.find((t) => t.dobrada === dobrada && t.copias.length < t.cabem);
    if (!turma) abertas.push((turma = this.abrirTurma(chave, dobrada, molde, cabem)));
    return { turma, vez: turma.copias.length };
  }

  private ocupar(c: CarroDaRua, copia: Copia): void {
    const { turma, vez } = copia;
    turma.copias.push(copia);
    for (const { parte, malha } of turma.pecas) {
      const n = parte.lugares.length;
      malha.count = turma.copias.length * n;
      if (!parte.pintada) continue;
      for (let k = 0; k < n; k++) malha.setColorAt(vez * n + k, new Color(c.identidade.cor));
      malha.instanceColor!.needsUpdate = true;
    }
  }

  private abrirTurma(chave: string, dobrada: boolean, molde: readonly Parte[], cabem: number): Turma {
    const pecas = molde.filter((p) => !p.placa).map((parte) => {
      const malha = new InstancedMesh(parte.geometria, parte.material, cabem * parte.lugares.length);
      if (!Array.isArray(parte.material)) malha.name = parte.material.name;
      malha.castShadow = parte.silhueta;
      malha.receiveShadow = !parte.sombra;
      if (parte.silhueta) malha.layers.set(SO_SOMBRA);
      if (parte.sombra) malha.renderOrder = parte.sombra.renderOrder;
      this.grupo.add(malha);
      return { parte, malha };
    });
    return { chave, dobrada, cabem, copias: [], pecas };
  }

  private por(c: CarroDaRua, copia: Copia, foto: FotoCarro): void {
    if (foto === copia.foto) return;
    const { ficha } = c.carro;
    const { turma } = copia;
    const dobrada = foto.espelhos.some((a) => a !== 0);
    if (dobrada !== turma.dobrada) {
      this.sairDaTurma(copia);
      Object.assign(copia, this.entrar(turma.chave, dobrada, dobrada ? soltasDe(ficha) : moldes.get(ficha.id)!.partes, RESERVA));
      this.ocupar(c, copia);
    }
    copia.foto = foto;
    this.colocar(c, copia, foto, UM);
  }

  /** Some sem sair da turma: do tamanho de um ponto, no lugar em que estava. */
  private esconder(c: CarroDaRua, copia: Copia): void {
    if (!copia.foto) return;
    this.colocar(c, copia, copia.foto, SUMIDO);
    copia.foto = null;
  }

  private colocar(c: CarroDaRua, { turma, vez, placas }: Copia, foto: FotoCarro, tamanho: Vector3): void {
    const carro = new Matrix4().compose(new Vector3(...foto.pos), new Quaternion(...foto.rot), tamanho);
    const rodas = foto.rodas.map((r) => carro.clone().multiply(new Matrix4().makeRotationFromEuler(new Euler(r.giro, r.esterco, 0, 'YXZ')).setPosition(...r.centro)));
    const { partes, pes } = moldes.get(c.carro.ficha.id)!;
    const espelhos = turma.dobrada ? pes.map((pe, i) => pe.girar(foto.espelhos[i]!, new Matrix4()).premultiply(carro)) : [];
    const m = new Matrix4();
    const y = (i: number) => foto.rodas[i]!.centro[1];
    for (const { parte, malha } of turma.pecas) {
      parte.sombra?.assentar([y(0), y(1), y(2), y(3)]);
      parte.sombra?.updateMatrix();
      const { lugares, espelho } = parte;
      lugares.forEach(({ roda, lugar }, k) => malha.setMatrixAt(vez * lugares.length + k, m.multiplyMatrices(rodas[roda] ?? espelhos[espelho] ?? carro, lugar)));
      malha.instanceMatrix.needsUpdate = true;
      malha.computeBoundingSphere();
    }
    const molde = partes.filter((p) => p.placa);
    placas.forEach((p, i) => {
      p.lugar.multiplyMatrices(carro, molde[i]!.lugares[0]!.lugar);
      const de = this.placas?.de.get(p);
      if (de !== undefined) moverPlaca(this.placas!.malha, de, p);
    });
  }

  private escreverPlacas(): void {
    this.refazerPlacas = false;
    this.esperaPlacas = ESPERA_PLACAS;
    if (this.placas) {
      this.grupo.remove(this.placas.malha);
      this.placas.malha.geometry.dispose();
      this.placas = null;
    }
    const lista = [...this.copias.values()].flatMap((c) => c.placas);
    const malha = criarPlacas(lista);
    if (!malha) return;
    const de = new Map<PlacaParada, number>();
    let n = 0;
    for (const p of lista) {
      de.set(p, n);
      n += p.geometria.index!.count;
    }
    this.placas = { malha, de };
    this.grupo.add(malha);
  }

  /** Devolve a memória das cópias. Os moldes ficam para o próximo mapa. */
  destruir(): void {
    for (const { pecas } of [...this.turmas.values()].flat()) for (const { malha } of pecas) malha.dispose();
    this.turmas.clear();
    this.placas?.malha.geometry.dispose();
    this.copias.clear();
    this.avulsos.clear();
  }
}

/** Some com tudo do grupo que foi feito só para ele. Os materiais são de todos e ficam. */
export function descartarGeometrias(o: Object3D): void {
  o.traverse((x) => x instanceof Mesh && (x.geometry as BufferGeometry).dispose());
}
