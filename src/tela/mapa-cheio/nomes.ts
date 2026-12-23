import type { PontoDoMapa, Vista } from './vista';

/** Uma rua do começo ao fim, com os quarteirões emendados: é nela que o nome se escreve. */
export interface RuaInteira {
  nome: string;
  /** 0 é a mais importante. */
  peso: number;
  pontos: readonly PontoDoMapa[];
  /** Metros do começo até cada ponto. */
  ate: readonly number[];
}

export interface Pedaco {
  nome: string;
  peso: number;
  pontos: readonly PontoDoMapa[];
}

export interface NomeNaTela {
  texto: string;
  x: number;
  y: number;
  giro: number;
  peso: number;
}

/** Duas pontas a menos disto (m), quase na mesma direção, são a mesma rua dos dois lados do cruzamento. */
const VAO = 34;
const MESMO_RUMO = Math.cos(0.6);
/** De quantos em quantos pontos de tela o nome da mesma rua se repete. */
const REPETE = 520;
/** O pedaço de rua debaixo do nome não pode dobrar mais que isto, em radianos. */
const DOBRA = 0.3;

const curto = (nome: string): string => nome.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. ').replace(/^Travessa /, 'Tv. ').replace(/^Rodovia /, 'Rod. ');
const rumo = (a: PontoDoMapa, b: PontoDoMapa) => Math.atan2(b.x - a.x, b.z - a.z);
const giroEntre = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

/** Emenda os quarteirões de mesmo nome que continuam um no outro. */
export function emendar(pedacos: readonly Pedaco[]): RuaInteira[] {
  const porNome = new Map<string, Pedaco[]>();
  for (const p of pedacos) {
    if (!p.nome || p.pontos.length < 2) continue;
    const l = porNome.get(p.nome);
    if (l) l.push(p);
    else porNome.set(p.nome, [p]);
  }
  const saida: RuaInteira[] = [];
  for (const [nome, lista] of porNome) {
    const soltos = new Set(lista);
    for (const inicio of lista) {
      if (!soltos.delete(inicio)) continue;
      let pontos = [...inicio.pontos];
      let { peso } = inicio;
      // cresce pelo fim e, virada ao contrário, pelo começo
      for (let vez = 0; vez < 2; vez++) {
        for (let achou = true; achou; ) {
          achou = false;
          const [antes, fim] = [pontos.at(-2)!, pontos.at(-1)!];
          const [dx, dz] = [Math.sin(rumo(antes, fim)), Math.cos(rumo(antes, fim))];
          let melhor: { p: Pedaco; l: PontoDoMapa[]; d: number } | null = null;
          for (const p of soltos) {
            for (const l of [p.pontos, [...p.pontos].reverse()]) {
              const d = Math.hypot(l[0]!.x - fim.x, l[0]!.z - fim.z);
              const r = rumo(l[0]!, l[1]!);
              if (d > VAO || d >= (melhor?.d ?? Infinity) || dx * Math.sin(r) + dz * Math.cos(r) < MESMO_RUMO) continue;
              // a emenda também precisa ir para a frente, e não para a pista do lado
              if (d > 3 && ((l[0]!.x - fim.x) * dx + (l[0]!.z - fim.z) * dz) / d < MESMO_RUMO) continue;
              melhor = { p, l: [...l], d };
            }
          }
          if (!melhor) break;
          soltos.delete(melhor.p);
          peso = Math.min(peso, melhor.p.peso);
          pontos.push(...melhor.l.slice(melhor.d < 0.5 ? 1 : 0));
          achou = true;
        }
        pontos = pontos.reverse();
      }
      const ate = [0];
      for (let i = 1; i < pontos.length; i++) ate.push(ate[i - 1]! + Math.hypot(pontos[i]!.x - pontos[i - 1]!.x, pontos[i]!.z - pontos[i - 1]!.z));
      saida.push({ nome: curto(nome), peso, pontos, ate });
    }
  }
  return saida.sort((a, b) => a.peso - b.peso || b.ate.at(-1)! - a.ate.at(-1)!);
}

function ponto(r: RuaInteira, s: number): PontoDoMapa {
  let [a, b] = [1, r.ate.length - 1];
  while (a < b) {
    const m = (a + b) >> 1;
    if (r.ate[m]! < s) a = m + 1;
    else b = m;
  }
  const [p, q] = [r.pontos[a - 1]!, r.pontos[a]!];
  const f = (s - r.ate[a - 1]!) / (r.ate[a]! - r.ate[a - 1]! || 1);
  return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f };
}

/** Lugares já ocupados da tela, em quadradinhos. */
export class Ocupados {
  private readonly cheios = new Set<number>();
  constructor(private readonly lado = 13) {}

  private *casas(x: number, y: number, giro: number, comprimento: number): Iterable<number> {
    const n = Math.max(1, Math.ceil(comprimento / this.lado));
    for (let i = 0; i <= n; i++) {
      const d = (i / n - 0.5) * comprimento;
      const [a, b] = [Math.round((x + Math.cos(giro) * d) / this.lado), Math.round((y + Math.sin(giro) * d) / this.lado)];
      for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) yield (a + u) * 4096 + b + v;
    }
  }

  /** Reserva a faixa, se está livre. */
  cabe(x: number, y: number, giro: number, comprimento: number): boolean {
    const casas = [...this.casas(x, y, giro, comprimento)];
    if (casas.some((c) => this.cheios.has(c))) return false;
    for (const c of casas) this.cheios.add(c);
    return true;
  }
}

/** Onde escrever cada nome na janela: em cima da rua, sem um tapar o outro, as avenidas primeiro. */
export function escolherNomes(ruas: readonly RuaInteira[], vista: Vista, medir: (texto: string, peso: number) => number, ocupados: Ocupados): NomeNaTela[] {
  const { x0, x1, z0, z1 } = vista.janela(10);
  const saida: NomeNaTela[] = [];
  for (const r of ruas) {
    const total = r.ate.at(-1)!;
    // na escala de agora a rua inteira é menor que qualquer nome
    if (total * vista.escala < 40) continue;
    const largo = medir(r.nome, r.peso) + 12;
    const metros = largo / vista.escala;
    if (metros > total) continue;
    const vezes = Math.max(1, Math.floor((total * vista.escala) / REPETE));
    for (let i = 0; i < vezes; i++) {
      const alvo = ((i + 0.5) / vezes) * total;
      // se ali não cabe, procura um pouco para cada lado
      for (const desvio of [0, 0.7, -0.7, 1.5, -1.5]) {
        const s = Math.min(total - metros / 2, Math.max(metros / 2, alvo + desvio * metros));
        const meio = ponto(r, s);
        if (meio.x < x0 || meio.x > x1 || meio.z < z0 || meio.z > z1) continue;
        const [a, b] = [ponto(r, s - metros / 2), ponto(r, s + metros / 2)];
        if (giroEntre(rumo(a, meio), rumo(meio, b)) > DOBRA) continue;
        let giro = Math.atan2(b.z - a.z, b.x - a.x);
        if (Math.abs(giro) > Math.PI / 2) giro -= Math.sign(giro) * Math.PI;
        const [x, y] = vista.naTela({ x: (a.x + b.x + meio.x * 2) / 4, z: (a.z + b.z + meio.z * 2) / 4 });
        if (!ocupados.cabe(x, y, giro, largo)) continue;
        saida.push({ texto: r.nome, x, y, giro, peso: r.peso });
        break;
      }
    }
  }
  return saida;
}
