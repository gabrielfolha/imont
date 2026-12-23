import { BoxGeometry, type BufferAttribute, type BufferGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, RepeatWrapping, Vector3 } from 'three';
import { type V3, girar, juntar, limitar, soma } from '../../fisica/matematica';
import { type Mexido, type Rombo, poseEntre } from '../../quebra/quebra';
import type { Buraco } from '../../quebra/buraco';
import type { Fatia, Peca } from '../malha';
import { desenhar } from '../pintura';
import { sorteio } from '../ruido';
import { type Guardado, devolver, esconder, extrair } from './fatias';
import { type Miolo, mioloDasBeiradas, mioloDoPainel, painelEm, repartir } from './repartir';

/** Tijolos soltos desenhados ao mesmo tempo. */
const MAXIMO_TIJOLOS = 72;

/** Um trecho de muro que já não está inteiro: o que ficou em pé tem malha própria, no lugar da que estava com as outras. */
interface Furado {
  peca: Peca;
  origem: V3;
  guardados: Map<Fatia, Guardado>;
  grupo: Group;
  malhas: Mesh[];
  longe: boolean;
}

/** Um pedaço no chão ou a caminho dele. */
interface Caido {
  mexido: Mexido;
  grupo: Group;
  /** Com que pose já está desenhado, depois de parado. */
  parada: Mexido['agora'] | null;
}

interface Aberto {
  rombo: Rombo;
  furados: Furado[];
  caidos: Caido[];
}

/** Tijolo cortado: à esquerda a ponta, com os oito furos entre duas capas de reboco; à direita o lado riscado, com a massa. */
function texturaDoMiolo() {
  const [L, A] = [256, 128];
  const t = desenhar(L * 2, A, (c) => {
    const r = sorteio(733);
    c.fillStyle = '#a89f90';
    c.fillRect(0, 0, L * 2, A);
    // a ponta: barro, massa em cima e as capas dos lados
    c.fillStyle = '#b0603d';
    c.fillRect(24, 0, L - 48, A - 14);
    c.fillStyle = '#c8bfae';
    c.fillRect(0, 0, 22, A);
    c.fillRect(L - 22, 0, 22, A);
    for (let x = 0; x < 2; x++) {
      for (let y = 0; y < 3; y++) {
        c.fillStyle = '#7d3e27';
        c.fillRect(38 + x * 94, 10 + y * 34, 84, 26);
        c.fillStyle = '#2a1610';
        c.fillRect(42 + x * 94, 14 + y * 34, 76, 20);
      }
    }
    // o lado: riscos do molde e restos de massa
    c.fillStyle = '#b5663f';
    c.fillRect(L, 0, L, A);
    for (let y = 6; y < A; y += 9) {
      c.fillStyle = y % 2 ? 'rgba(90,40,22,.35)' : 'rgba(214,140,104,.35)';
      c.fillRect(L, y, L, 3);
    }
    for (let k = 0; k < 60; k++) {
      c.fillStyle = `rgba(${k % 3 ? '178,170,156' : '120,60,40'},${0.35 + r() * 0.5})`;
      c.beginPath();
      c.ellipse(L + r() * L, r() * A, 4 + r() * 16, 2 + r() * 7, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    // lasca e sujeira por cima de tudo
    for (let k = 0; k < 420; k++) {
      c.fillStyle = ['rgba(60,30,20,.35)', 'rgba(205,190,170,.35)', 'rgba(150,80,52,.5)'][k % 3]!;
      c.fillRect(r() * L * 2, r() * A, 1 + r() * 4, 1 + r() * 3);
    }
  });
  t.wrapT = RepeatWrapping;
  return t;
}

/** O tijolo inteiro: furos nas duas pontas e o lado riscado no resto. */
function umTijolo(): BufferGeometry {
  const g = new BoxGeometry(0.29, 0.19, 0.14);
  const uv = g.attributes.uv as BufferAttribute;
  // as duas primeiras faces da caixa são as pontas
  for (let i = 0; i < uv.count; i++) uv.setXY(i, i < 8 ? 0.05 + uv.getX(i) * 0.4 : 0.52 + uv.getX(i) * 0.46, uv.getY(i) * (i < 8 ? 0.88 : 1));
  return g;
}

/** Desenha os muros que um carro abriu: o que fica, o que cai e o tijolo que aparece no corte. */
export class MurosAbertos {
  readonly grupo = new Group();
  private readonly pecas = new Set<Peca>();
  private readonly furados = new Map<Peca, Furado>();
  private abertos: Aberto[] = [];
  private readonly material: MeshStandardMaterial;
  private readonly tijolos: InstancedMesh;
  /** Os que já pararam não mudam mais de lugar: a conta só é refeita quando algum anda. */
  private contados = -1;

  constructor() {
    this.material = new MeshStandardMaterial({ map: texturaDoMiolo(), roughness: 0.96 });
    this.tijolos = new InstancedMesh(umTijolo(), this.material, MAXIMO_TIJOLOS);
    this.tijolos.instanceMatrix.setUsage(DynamicDrawUsage);
    this.tijolos.castShadow = this.tijolos.receiveShadow = true;
    this.tijolos.frustumCulled = false;
    this.tijolos.count = 0;
    this.tijolos.visible = false;
    this.grupo.add(this.tijolos);
  }

  registrar(pecas: readonly Peca[]): void {
    for (const p of pecas) if (p.nome === 'muro') this.pecas.add(p);
  }

  largar(pecas: ReadonlySet<Peca>): void {
    for (const p of pecas) this.pecas.delete(p);
    this.fechar((a) => a.furados.some((f) => pecas.has(f.peca)));
  }

  tem(peca: Peca): boolean {
    return this.furados.has(peca);
  }

  redesenhou(peca: Peca, fatias: readonly Fatia[]): void {
    const f = this.furados.get(peca);
    if (f) f.guardados = new Map(fatias.map((x) => [x, f.guardados.get(x) ?? esconder(x)]));
  }

  mostrar(peca: Peca, sim: boolean): void {
    const f = this.furados.get(peca);
    if (!f || f.longe !== sim) return;
    f.longe = !sim;
    f.grupo.visible = sim;
    for (const a of this.abertos) if (a.furados.includes(f)) for (const c of a.caidos) c.grupo.visible = a.furados.some((x) => !x.longe) && !c.mexido.sumiu;
  }

  /** Um muro acabou de abrir: no mesmo quadro o trecho sai do desenho em grupo e volta em pedaços. */
  abrir(rombo: Rombo): void {
    const { buraco: b, cacos } = rombo;
    const painel = painelEm(b);
    const miolo: Miolo = { de: Infinity, ate: -Infinity, topo: 0 };
    const caidos = new Map<number, Caido>();
    for (const { painel: i, mexido } of cacos) {
      if (i === null) continue;
      const grupo = new Group();
      grupo.position.set(...mexido.pe);
      caidos.set(i, { mexido, grupo, parada: null });
    }
    const furados = [...this.pecas].filter((p) => atravessada(b, p)).map((p) => this.furar(p));
    for (const f of furados) {
      const ficam: Mesh[] = [];
      for (const malha of f.malhas) {
        const { fica, cai } = repartir(malha.geometry, f.origem, b, painel, miolo);
        malha.geometry.dispose();
        if (fica) {
          malha.geometry = fica;
          ficam.push(malha);
        } else malha.removeFromParent();
        for (const [i, g] of cai) {
          const c = caidos.get(i);
          if (!c) continue;
          const { pe } = c.mexido;
          c.grupo.add(this.malha(g.translate(f.origem[0] - pe[0], f.origem[1] - pe[1], f.origem[2] - pe[2]), malha));
        }
      }
      f.malhas = ficam;
    }
    // o corte só existe onde havia muro cheio; grade e cerca não têm miolo
    if (miolo.ate > miolo.de && miolo.topo > 0.2 && furados[0]) {
      const f = furados[0];
      const beira = mioloDasBeiradas(b, miolo, f.origem);
      if (beira) f.grupo.add(this.malha(beira));
      for (const [i, c] of caidos) {
        const g = mioloDoPainel(b, i, painel, miolo, c.mexido.pe);
        if (g) c.grupo.add(this.malha(g));
      }
    }
    for (const c of caidos.values()) this.grupo.add(c.grupo);
    this.abertos.push({ rombo, furados, caidos: [...caidos.values()] });
    this.contados = -1;
  }

  /** Estes objetos voltaram ao lugar: os muros deles se refazem. Sem dizer quais, todos. */
  repor(objetos?: ReadonlySet<unknown>): void {
    this.fechar((a) => !objetos || a.rombo.muros.some((o) => objetos.has(o)));
  }

  /** Um quadro. */
  atualizar(entre: number): void {
    if (this.abertos.length === 0) return;
    let [n, andando] = [0, false];
    for (const { rombo, caidos } of this.abertos) {
      for (const c of caidos) {
        const m = c.mexido;
        if (m.sumiu) c.grupo.visible = false;
        if (m.sumiu || !m.solto || (m.parado && c.parada === m.agora)) continue;
        const { pos, rot } = poseEntre(m, entre);
        c.grupo.position.set(...pos);
        c.grupo.quaternion.set(...rot);
        c.parada = m.parado ? m.agora : null;
      }
      for (const { painel, mexido } of rombo.cacos) {
        if (painel !== null || !mexido.solto) continue;
        n++;
        andando ||= !mexido.parado;
      }
    }
    if (!andando && n === this.contados) return;
    this.contados = andando ? -1 : n;
    let i = 0;
    for (const { rombo } of this.abertos) for (const { painel, mexido } of rombo.cacos) {
      if (painel !== null || !mexido.solto || i >= MAXIMO_TIJOLOS) continue;
      const { pos, rot } = poseEntre(mexido, entre);
      const giro = juntar(rot, mexido.objeto.rot);
      this.tijolos.setMatrixAt(i++, MATRIZ.compose(LUGAR.set(...soma(pos, girar(rot, [0, 0.095, 0]))), GIRO.set(...giro), TAMANHO));
    }
    this.tijolos.count = i;
    this.tijolos.visible = i > 0;
    this.tijolos.instanceMatrix.needsUpdate = true;
  }

  /** Um tijolo do tamanho de um grão, para a placa de vídeo já conhecer o material antes da primeira batida. */
  ensaiar(sim: boolean): void {
    this.tijolos.setMatrixAt(0, MATRIZ.makeScale(1e-3, 1e-3, 1e-3));
    this.tijolos.instanceMatrix.needsUpdate = true;
    this.tijolos.count = sim ? 1 : 0;
    this.tijolos.visible = sim;
  }

  private furar(peca: Peca): Furado {
    const ja = this.furados.get(peca);
    if (ja) return ja;
    const origem: V3 = [peca.x, 0, peca.z];
    const grupo = new Group();
    grupo.position.set(...origem);
    const malhas = (peca.refazer?.() ?? peca.fatias).map((f) => this.malha(extrair(f, origem), f.malha));
    grupo.add(...malhas);
    this.grupo.add(grupo);
    const f: Furado = { peca, origem, guardados: new Map(peca.fatias.map((x) => [x, esconder(x)])), grupo, malhas, longe: false };
    this.furados.set(peca, f);
    return f;
  }

  private malha(g: BufferGeometry, como?: Mesh): Mesh {
    const m = new Mesh(g, como?.material ?? this.material);
    m.castShadow = como?.castShadow ?? true;
    m.receiveShadow = como?.receiveShadow ?? true;
    return m;
  }

  private fechar(quais: (a: Aberto) => boolean): void {
    // um trecho com dois buracos volta inteiro de uma vez: os dois saem juntos
    const saem = new Set(this.abertos.filter(quais));
    for (let mudou = true; mudou; ) {
      mudou = false;
      const pecas = new Set([...saem].flatMap((a) => a.furados));
      for (const a of this.abertos) if (!saem.has(a) && a.furados.some((f) => pecas.has(f))) {
        saem.add(a);
        mudou = true;
      }
    }
    for (const a of saem) {
      for (const f of a.furados) {
        if (!this.furados.delete(f.peca)) continue;
        for (const [x, g] of f.guardados) devolver(x, g);
        largarGrupo(f.grupo);
      }
      for (const c of a.caidos) largarGrupo(c.grupo);
    }
    if (saem.size === 0) return;
    this.abertos = this.abertos.filter((a) => !saem.has(a));
    this.contados = -1;
    if (this.abertos.length === 0) this.tijolos.visible = false;
  }
}

const [MATRIZ, LUGAR, GIRO, TAMANHO] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(1, 1, 1)];

function largarGrupo(g: Group): void {
  g.traverse((o) => (o as Mesh).geometry?.dispose());
  g.removeFromParent();
}

/** Esta peça do desenho passa pelo buraco. */
function atravessada(b: Buraco, p: Peca): boolean {
  const [dx, dz] = [p.x - b.pe[0], p.z - b.pe[2]];
  const longe = Math.abs(-dx * b.ao[1] + dz * b.ao[0]);
  if (longe > b.espessura + 0.35 || Math.abs(p.dx * b.ao[0] + p.dz * b.ao[1]) < 0.9) return false;
  const s = dx * b.ao[0] + dz * b.ao[1];
  const meio = p.meio ?? 0.15;
  return limitar(s, b.colunas[0]! - 0.4 - meio, b.colunas.at(-1)! + 0.4 + meio) === s;
}
