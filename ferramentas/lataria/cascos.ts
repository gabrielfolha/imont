/** Acha os cascos convexos que, juntos, são a lataria de um carro: uma grade de fatias que se ajusta, junta e corta sozinha. */
import type { FichaCarro, Lataria } from '../../src/carros/tipos';
import { type Casco, type P2, type P3, ateContorno, camadas, casco, contornoConvexo, enxugar, fatia } from './geometria';
import type { Vistas } from './malha';

/** Um pedaço do carro: de que altura a que altura e de onde a onde no comprimento. */
interface Celula {
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}
interface Peca {
  c: Celula;
  casco: Casco;
  /** Vista de cima da peça em cada faixa de altura. */
  faixas: P2[][];
}
interface Ponta {
  x: number;
  z: number;
  faixa: number;
  peso: number;
}

/** Peças vizinhas se sobrepõem um dedo, para não sobrar fresta. */
const SOBRA = 0.011;
const ALTURAS = [0.16, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.35];
const FIM = 99;
const CORTES_Y = [0.3, 0.36, 0.42, 0.48, 0.54, 0.6, 0.66, 0.72, 0.78, 0.84, 0.9];
/** Erro que se perdoa, em metros, e quanto um corte a mais tem de melhorar para valer o casco. */
const PERDOA = 0.006;
const VALE = 0.012;
const MAXIMO = 28;
/** O que ainda se aceita na faixa toda: daí para cima cada milímetro custa muito. */
const LIMITE = 0.01;

const cabe = ({ y0, y1, z0, z1 }: Celula, [, y, z]: P3) => y >= y0 - SOBRA && y <= y1 + SOBRA && z >= z0 - SOBRA && z <= z1 + SOBRA;
const chapa = (p: P3[]) => [0, 1, 2].some((e) => Math.max(...p.map((q) => q[e]!)) - Math.min(...p.map((q) => q[e]!)) < 0.05);

class Escultor {
  pecas: Peca[] = [];
  erro = 0;
  private readonly faixas: (readonly [number, number])[];
  private readonly pontas: Ponta[];
  /** Um ponto por casinha de 3 cm de lado, mais curta ao longo do carro, onde o para-lama começa de repente: chega para escolher os cortes. */
  private readonly poucos: P3[];
  private readonly feitas = new Map<string, Peca | null>();
  /** No acabamento as peças são feitas com todos os pontos, como vão ser gravadas. */
  private fino = false;
  private readonly z: [number, number];

  /** Os que já vêm prontos, em cada faixa. */
  private readonly prontos: { faixas: P2[][]; z: readonly [number, number] }[];

  constructor(private readonly pontos: P3[], vistas: Vistas, private readonly f: FichaCarro, prontos: readonly Casco[]) {
    const ys = [...ALTURAS.filter((y) => y < f.altura - 0.25), f.altura + 0.02];
    this.faixas = ys.slice(1).map((y, i) => [ys[i]!, y]);
    this.faixas.push([0.2, 1]);
    const eixo = f.entreEixos / 2;
    // é entre 20 cm e 1 m que um carro encosta no outro; o teto só não pode ficar de fora. O vão entre o pneu e o
    // para-lama vale pouco. A faixa toda de uma vez, que é a que encosta numa parede, vale mais que tudo
    const peso = (y: number, z: number) => (y < 0.75 ? 1 : y < 0.95 ? 0.5 : 0.04) * (y < 2 * f.raioRoda && Math.abs(Math.abs(z) - eixo) < f.raioRoda + 0.1 ? 0.25 : 1);
    const toda = this.faixas.length - 1;
    // nela entram todos os pontos: na beira da caixa de roda do ônibus, os que ficavam de fora escondiam 4 cm de erro
    this.pontas = this.faixas.flatMap(([a, b], faixa) => vistas.silhueta(a, b).filter((_, i) => faixa === toda || i % 2 === 0).map(([x, z]) => ({ x, z, faixa, peso: faixa === toda ? 40 : peso(a, z) })));
    this.prontos = prontos.map((c) => ({ faixas: this.faixas.map(([a, b]) => fatia(c, a, b)), z: [Math.min(...c.pontos.map((p) => p[2])) - 0.25, Math.max(...c.pontos.map((p) => p[2])) + 0.25] }));
    const casas = new Map<string, P3>();
    for (const p of pontos) {
      const k = `${Math.round(p[0] / 0.03)} ${Math.round(p[1] / 0.02)} ${Math.round(p[2] / 0.012)}`;
      const o = casas.get(k);
      if (!o || Math.abs(p[0]) + Math.abs(p[2]) > Math.abs(o[0]) + Math.abs(o[2])) casas.set(k, p);
    }
    this.poucos = [...casas.values()];
    this.z = this.poucos.reduce((m, p) => [Math.min(m[0], p[2]), Math.max(m[1], p[2])], [FIM, -FIM]);
  }

  private fazer(c: Celula): Peca | null {
    const { fino } = this;
    const k = [c.y0, c.y1, c.z0, c.z1].map((v) => v.toFixed(3)).join() + fino;
    let p = this.feitas.get(k);
    if (p !== undefined) return p;
    p = null;
    const dentro = (fino ? this.pontos : this.poucos).filter((q) => cabe(c, q));
    if (dentro.length > 12) {
      const casco = enxugar(camadas(dentro, fino ? 0.02 : 0.03), fino ? 0.005 : 0.007, fino ? 72 : 60);
      if (casco.pontos.length >= 6 && !chapa(casco.pontos)) p = { c, casco, faixas: this.faixas.map(([a, b]) => fatia(casco, a, b)) };
    }
    this.feitas.set(k, p);
    return p;
  }

  /** Quanto a forma passa da lataria, ou fica para dentro dela, em todos os pontos. */
  private medir(pecas: readonly Peca[]): number {
    let soma = 0;
    for (const { x, z, faixa, peso } of this.pontas) {
      let m = Infinity;
      for (const p of pecas) if (z > p.c.z0 - 0.25 && z < p.c.z1 + 0.25) m = Math.min(m, ateContorno(p.faixas[faixa]!, x, z));
      for (const p of this.prontos) if (z > p.z[0] && z < p.z[1]) m = Math.min(m, ateContorno(p.faixas[faixa]!, x, z));
      m = Math.abs(m);
      if (m <= PERDOA || m > 0.3) continue;
      soma += (m - PERDOA) ** 2 * peso;
      if (m > LIMITE && faixa === this.faixas.length - 1) soma += (m - LIMITE) ** 2 * 3000;
    }
    return soma;
  }

  private trocar(pecas: Peca[], erro: number): void {
    this.pecas = pecas;
    this.erro = erro;
  }

  /** No ônibus a caixa de roda passa de 1 m de altura e aparece como um buraco do lado: de onde a onde ele vai. */
  private vaoDaRoda(eixo: number): [number, number] | null {
    const lado = this.pontas.filter((p) => p.faixa === this.faixas.length - 1 && p.x > 0 && Math.abs(p.z - eixo) < this.f.raioRoda + 0.4);
    const fundo = Math.max(...lado.map((p) => p.x)) - 0.04;
    const largura = (z: number) => Math.max(...lado.filter((p) => Math.abs(p.z - z) < 0.03).map((p) => p.x));
    if (largura(eixo) > fundo) return null;
    let [a, b] = [eixo, eixo];
    while (largura(a) < fundo) a -= 0.01;
    while (largura(b) < fundo) b += 0.01;
    return [a, b];
  }

  /** Três andares de cinco fatias (ponta, roda, meio, roda e ponta) e a cabine. */
  private comecar(): void {
    const { entreEixos, raioRoda, altura } = this.f;
    const [e, r] = [entreEixos / 2, raioRoda];
    const roda = (eixo: number) => this.vaoDaRoda(eixo) ?? [eixo - r - 0.05, eixo + r + 0.05];
    const z = [-FIM, ...roda(-e), ...roda(e), FIM];
    const y = [0, Math.min(0.5, 2 * r - 0.12), 2 * r, Math.min(altura * 0.7, 1.15)];
    const pecas = y.slice(1).flatMap((y1, a) => z.slice(1).map((z1, i) => this.fazer({ y0: y[a]!, y1, z0: z[i]!, z1 })));
    const certas = [...pecas, this.fazer({ y0: y[3]!, y1: FIM, z0: -FIM, z1: FIM })].filter((p) => p !== null);
    this.trocar(certas, this.medir(certas));
  }

  /** Cada plano de corte anda um pouco para onde o erro cai. O corte ao comprido anda só no andar dele. */
  private deslizar(passos: readonly number[]): void {
    for (const passo of passos) for (const [de, ate] of [['y0', 'y1'], ['z0', 'z1']] as const) {
      const planos = new Map(this.pecas.flatMap(({ c }) => [c[de], c[ate]].filter((v) => v !== 0 && Math.abs(v) < FIM).map((v) => [de === 'y0' ? `${v}` : `${v} ${c.y0} ${c.y1}`, { v, y0: c.y0, y1: c.y1 }])));
      for (const { v, y0, y1 } of planos.values()) for (const s of [passo, -passo]) {
        const novas = this.pecas.map((p) => {
          if ((p.c[de] !== v && p.c[ate] !== v) || (de === 'z0' && (p.c.y0 !== y0 || p.c.y1 !== y1))) return p;
          const c = { ...p.c, [de]: p.c[de] === v ? v + s : p.c[de], [ate]: p.c[ate] === v ? v + s : p.c[ate] };
          return c[ate] - c[de] < 0.09 ? null : this.fazer(c);
        });
        if (novas.includes(null)) continue;
        const erro = this.medir(novas as Peca[]);
        if (erro >= this.erro) continue;
        this.trocar(novas as Peca[], erro);
        break;
      }
    }
  }

  /** Junta duas vizinhas enquanto separadas elas não fizerem diferença. */
  private juntar(): void {
    for (;;) {
      let melhor: { pecas: Peca[]; erro: number } | null = null;
      for (const a of this.pecas) for (const b of this.pecas) {
        const lado = a.c.y0 === b.c.y0 && a.c.y1 === b.c.y1 && a.c.z1 === b.c.z0;
        const cima = a.c.z0 === b.c.z0 && a.c.z1 === b.c.z1 && a.c.y1 === b.c.y0;
        const uma = lado || cima ? this.fazer({ ...a.c, z1: b.c.z1, y1: b.c.y1 }) : null;
        if (!uma) continue;
        const pecas = [...this.pecas.filter((p) => p !== a && p !== b), uma];
        const erro = this.medir(pecas);
        if (!melhor || erro < melhor.erro) melhor = { pecas, erro };
      }
      if (!melhor || (melhor.erro - this.erro > VALE && this.pecas.length <= MAXIMO)) return;
      this.trocar(melhor.pecas, melhor.erro);
    }
  }

  /** Corta a peça em que um corte mais ajuda, enquanto valer um casco a mais. */
  private cortar(maximo: number): void {
    while (this.pecas.length < maximo) {
      let melhor: { pecas: Peca[]; erro: number } | null = null;
      for (const p of this.pecas) {
        const { c } = p;
        const [a, b] = [Math.max(this.z[0], c.z0), Math.min(this.z[1], c.z1)];
        const n = Math.max(3, Math.min(20, Math.round((b - a) / 0.1)));
        const pares = [
          ...CORTES_Y.filter((y) => y > c.y0 + 0.09 && y < c.y1 - 0.09).map((y) => [{ ...c, y1: y }, { ...c, y0: y }] as const),
          ...Array.from({ length: n - 1 }, (_, i) => a + ((b - a) * (i + 1)) / n).map((z) => [{ ...c, z1: z }, { ...c, z0: z }] as const),
        ];
        const outras = this.pecas.filter((o) => o !== p);
        for (const [um, dois] of pares) {
          const [q, r] = [this.fazer(um), this.fazer(dois)];
          if (!q || !r) continue;
          const pecas = [...outras, q, r];
          const erro = this.medir(pecas);
          if (!melhor || erro < melhor.erro) melhor = { pecas, erro };
        }
      }
      if (!melhor || this.erro - melhor.erro < VALE) return;
      this.trocar(melhor.pecas, melhor.erro);
    }
  }

  /**
   * Uma ponta de casco que passa por cima de um rebaixo, como o do para-choque em volta da placa, recua uns milímetros:
   * a diferença fica dividida entre o rebaixo e o que está em volta dele.
   */
  private aparar(): void {
    for (const quanto of [0.006, 0.004, 0.002]) for (const i of this.pecas.keys()) for (const [e, s] of [[2, 1], [2, -1], [0, 1]] as const) {
      const p = this.pecas[i]!;
      const fim = Math.max(...p.casco.pontos.map((q) => q[e] * s)) - quanto;
      if (fim < 0) continue;
      const curto = (v: number) => (Math.abs(v) > fim && (e === 0 || v * s > 0) ? Math.sign(v) * fim : v);
      const aparado = casco(p.casco.pontos.map((q): P3 => (e === 0 ? [curto(q[0]), q[1], q[2]] : [q[0], q[1], curto(q[2])])));
      const nova = { ...p, casco: aparado, faixas: this.faixas.map(([a, b]) => fatia(aparado, a, b)) };
      const pecas = this.pecas.map((o, n) => (n === i ? nova : o));
      const erro = this.medir(pecas);
      if (this.erro - erro > 0.002) this.trocar(pecas, erro);
    }
  }

  esculpir(): Casco[] {
    this.comecar();
    this.deslizar([0.08, 0.04]);
    this.juntar();
    this.deslizar([0.06, 0.03]);
    this.cortar(MAXIMO - 4);
    this.deslizar([0.05, 0.025, 0.012, 0.006]);
    this.cortar(MAXIMO);
    this.deslizar([0.05, 0.025, 0.012, 0.006]);
    this.fino = true;
    const finas = this.pecas.map((p) => this.fazer(p.c) ?? p);
    this.trocar(finas, this.medir(finas));
    this.deslizar([0.012, 0.006, 0.003]);
    this.aparar();
    return this.pecas.map((p) => p.casco);
  }
}

const mm = (v: number) => Math.round(v * 1000);

/** Meio contorno, da frente para trás pelo lado esquerdo, com poucos pontos. */
function meioContorno(pontos: readonly P3[]): number[] {
  const todo = contornoConvexo(pontos.flatMap(([x, , z]): P2[] => [[x, z], [-x, z]]));
  const poucos = new Set<P2>();
  const mais = (f: (p: P2) => number) => todo.reduce((m, p) => (f(p) > f(m) ? p : m));
  for (const f of [(p: P2) => p[1], (p: P2) => -p[1], (p: P2) => p[0], (p: P2) => p[0] + p[1], (p: P2) => p[0] - p[1]]) poucos.add(mais(f));
  for (;;) {
    const c = contornoConvexo([...poucos].flatMap(([x, z]): P2[] => [[x, z], [-x, z]]));
    const pior = mais(([x, z]) => (x < 0 ? -1 : ateContorno(c, x, z)));
    if (ateContorno(c, ...pior) < 0.003 || poucos.has(pior)) return c.filter((p) => p[0] >= 0).sort((a, b) => b[1] - a[1] || (a[1] > 0 ? a[0] - b[0] : b[0] - a[0])).flatMap(([x, z]) => [mm(x), mm(z)]);
    poucos.add(pior);
  }
}

/**
 * A placa e a moldura dela saem uns centímetros do para-choque: sozinhas num casco, o resto da frente fica rente à lataria.
 * Devolve os pontos dela, com outros um pouco para dentro do carro, ou nulo se ela não sai.
 */
function daPlaca(placa: readonly P3[], pontos: readonly P3[]): { dela: Set<P3>; casco: Casco } | null {
  if (!placa.length) return null;
  const s = Math.sign(placa[0]![2]);
  const [baixo, alto, meia, fundo] = [Math.min(...placa.map((p) => p[1])) - 0.03, Math.max(...placa.map((p) => p[1])) + 0.03, Math.max(...placa.map((p) => p[0])) + 0.012, Math.min(...placa.map((p) => p[2] * s))];
  const naAltura = pontos.filter((p) => p[1] > baixo && p[1] < alto && p[2] * s > fundo - 0.12);
  const doLado = naAltura.filter(([x]) => Math.abs(x) > meia && Math.abs(x) < meia + 0.08).map((p) => p[2] * s);
  const dela = naAltura.filter((p) => Math.abs(p[0]) <= meia && p[2] * s > fundo - 0.015);
  if (Math.max(...dela.map((p) => p[2] * s)) - Math.max(...doLado) < 0.006) return null;
  const todos = [...dela, ...placa];
  return { dela: new Set(dela), casco: enxugar(camadas([...todos, ...todos.map(([x, y, z]): P3 => [x, y, z - s * 0.08])], 0.02), 0.002, 24) };
}

/** A forma da lataria de um carro, pronta para gravar. */
export function esculpir(vistas: Vistas, ficha: FichaCarro, placas: readonly P3[]): Lataria {
  const pontos = vistas.pontos();
  const soltas = [1, -1].map((s) => daPlaca(placas.filter((p) => p[2] * s > 0), pontos)).filter((p) => p !== null);
  const cascos = [...new Escultor(pontos.filter((p) => !soltas.some((q) => q.dela.has(p))), vistas, ficha, soltas.map((q) => q.casco)).esculpir(), ...soltas.map((q) => q.casco)];
  return {
    cascos: cascos.map((c) => c.pontos.filter((p) => p[0] >= 0).sort((a, b) => a[1] - b[1] || a[2] - b[2]).flatMap((p) => p.map(mm))),
    contorno: meioContorno(cascos.flatMap((c) => c.pontos)),
    baixo: meioContorno(pontos.filter((p) => p[1] < 0.32)),
  };
}
