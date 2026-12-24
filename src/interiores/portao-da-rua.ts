import { Group, Mesh, type Scene } from 'three';
import { type Guardado, devolver, esconder, extrair } from '../cenario/quebra/fatias';
import { acabamento } from '../cenario/camadas';
import { type Fatia, Malha, type MateriaisMalha } from '../cenario/malha';
import { CAMADA, type JoltModulo } from '../fisica/jolt';
import type { V3 } from '../fisica/matematica';
import type { Mundo } from '../fisica/mundo';
import type { DaRua, RuaQueQuebra } from '../real/rua-que-quebra';
import { deFaces, rampaDoPortao } from './rampa';

/** Mais largo que isto (m) é portão de carro, e corre; o de gente gira para dentro. */
const DE_CARRO = 1.7;
/** De quão perto se alcança um portão, e a que distância de quem joga ele se fecha sozinho, em metros. */
const [ALCANCE, FECHA] = [1.35, 13];
const [GIRO, LEVA] = [1.45, 0.7];
const CONCRETO = acabamento('concreto', '#b9b4a8', { sujeira: 0.5 });

interface Aberto {
  c: DaRua;
  grupo: Group;
  escondidas: Map<Fatia, Guardado>;
  /** A dobradiça, no mapa. */
  pe: V3;
  a: number;
  quer: 0 | 1;
  /** A que vence o degrau entre o quintal e a calçada, enquanto ele está aberto. */
  rampa: { desenho: Group; corpo: JoltModulo.Body } | null;
}

/** Metros de um ponto ao portão, visto de cima. */
const ate = ({ peca: { x, z, dx, dz, meio = 0.5 } }: DaRua, px: number, pz: number): number => {
  const s = Math.max(-meio, Math.min(meio, (px - x) * dx + (pz - z) * dz));
  return Math.hypot(px - x - dx * s, pz - z - dz * s);
};

/** Os portões do bairro que a mão de quem joga abre. O que está aberto se desenha sozinho e não segura ninguém. */
export class PortoesDaRua {
  private readonly abertos: Aberto[] = [];

  constructor(private readonly cena: Scene, private readonly mundo: Mundo, private readonly rua: RuaQueQuebra, private readonly unicos: MateriaisMalha) {}

  /** O portão em que se põe a mão daqui, olhando para `rumo`. */
  perto(x: number, z: number, rumo: number): { portao: DaRua; aberto: boolean } | null {
    let melhor: { c: DaRua; d: number } | null = null;
    for (const c of this.rua.portoes(x, z, ALCANCE)) {
      const d = ate(c, x, z);
      const [vx, vz] = [c.peca.x - x, c.peca.z - z];
      if (d > ALCANCE || (d > 0.35 && vx * Math.sin(rumo) + vz * Math.cos(rumo) < 0) || (melhor && melhor.d < d)) continue;
      melhor = { c, d };
    }
    return melhor && { portao: melhor.c, aberto: this.abertos.some((a) => a.c === melhor!.c && a.quer === 1) };
  }

  /** `y` é a altura de quem abre. */
  mexer(c: DaRua, y: number): void {
    const ja = this.abertos.find((a) => a.c === c);
    if (ja) return void (ja.quer = ja.quer ? 0 : 1);
    const { peca } = c;
    const { x, z, dx, dz, meio = 0.5 } = peca;
    const pe: V3 = [x - dx * meio, 0, z - dz * meio];
    const grupo = new Group();
    for (const f of peca.refazer?.() ?? []) {
      const m = new Mesh(extrair(f, pe), f.malha.material);
      m.castShadow = m.receiveShadow = true;
      grupo.add(m);
      f.malha.geometry.dispose();
    }
    grupo.position.set(...pe);
    this.cena.add(grupo);
    for (const o of c.objetos) this.mundo.tirarObjeto(o);
    this.abertos.push({ c, grupo, escondidas: new Map(peca.fatias.map((f) => [f, esconder(f)])), pe, a: 0, quer: 1, rampa: this.rampa(c, y) });
  }

  private rampa({ peca: { x, z, dx, dz, meio = 0.5 } }: DaRua, y: number): Aberto['rampa'] {
    const r = rampaDoPortao({ x, z, dx, dz, meio }, (px, pz) => this.mundo.alturaAbaixo(px, y + 1.6, pz, 5));
    if (!r) return null;
    const { posicoes, indices } = deFaces(r.faces);
    const corpo = this.mundo.porMalha(posicoes, indices, [0, 0, 0], CAMADA.chao, 0.6);
    // o desenho perto da origem dele, que a textura agradece
    const m = new Malha();
    for (const f of r.faces) m.face(f.map(([a, b, c]) => [a - x, b, c - z] as const), CONCRETO);
    const desenho = m.montar(this.unicos);
    desenho.position.set(x, 0, z);
    this.cena.add(desenho);
    return { desenho, corpo };
  }

  passo(dt: number, x: number, z: number): void {
    for (const p of [...this.abertos]) {
      const { peca } = p.c;
      const longe = ate(p.c, x, z);
      if (longe > FECHA || !p.c.dentro) p.quer = 0;
      if (p.a === p.quer && p.quer) continue;
      // quem está no vão não é espremido
      if (!p.quer && longe < 0.45) p.quer = 1;
      p.a = p.quer ? Math.min(1, p.a + dt / LEVA) : longe > FECHA + 20 ? 0 : Math.max(0, p.a - dt / LEVA);
      const [t, l] = [p.a * p.a * (3 - 2 * p.a), 2 * (peca.meio ?? 0.5)];
      // o de carro corre por dentro do muro; o de gente gira para dentro
      const [corre, atras] = [t * (l - 0.25), t * 0.14];
      if (l > DE_CARRO) p.grupo.position.set(p.pe[0] + peca.dx * corre + peca.dz * atras, 0, p.pe[2] + peca.dz * corre - peca.dx * atras);
      else p.grupo.rotation.y = t * GIRO;
      if (!p.a && !p.quer) this.fechar(p);
    }
  }

  private fechar(p: Aberto): void {
    this.abertos.splice(this.abertos.indexOf(p), 1);
    this.cena.remove(p.grupo);
    for (const m of p.grupo.children) (m as Mesh).geometry.dispose();
    if (p.rampa) {
      this.cena.remove(p.rampa.desenho);
      p.rampa.desenho.traverse((o) => void (o as Partial<Mesh>).geometry?.dispose());
      this.mundo.tirar(p.rampa.corpo);
    }
    // o bloco pode ter ido embora com ele aberto
    for (const [f, antes] of p.escondidas) if (p.c.peca.fatias.includes(f)) devolver(f, antes);
    if (p.c.dentro) for (const o of p.c.objetos) this.mundo.por(o);
  }
}
