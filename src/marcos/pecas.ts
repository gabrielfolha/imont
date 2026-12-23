import { type Acabamento, type Cor, acabamento, cor, misturarCor } from '../cenario/camadas';
import { enrolar, vidro } from '../cenario/construcao/aberturas';
import type { Canteiro } from '../cenario/construcao/corpo';
import type { Olhar } from '../cenario/construcao/empena';
import { CONCRETO, type Sorte, chance, entre, escolher } from '../cenario/construcao/paleta';
import { type Ponto, type Vao, areaDe } from '../cenario/construcao/paredes';
import type { Malha, P3 } from '../cenario/malha';
import type { Colados } from './colados';
import { INTERIORES, type Interior } from './interiores';
import { type Recorte, letreiroDe, recorteIcone } from './letras';
import type { Icone } from './nomes';
import type { Erguido, LojaDoTerreo } from './tipos';

/** Tudo que se sabe da obra. Base local: x ao longo da frente, z para a rua, y a altura do mapa. */
export interface Obra {
  m: Malha;
  x: Colados;
  r: Sorte;
  /** Só para o que fica na calçada. A versão de longe, de onde sai a física, gasta menos de `r`; daqui as duas tiram o mesmo. */
  sorteRua: Sorte;
  /** O mesmo terreno no feitio das peças do cenário. */
  c: Canteiro;
  L: number;
  contorno: Ponto[];
  chao(a: number, d?: number): number;
  andares: number;
  recuo: number;
  /** Metros sem carro na frente: o recuo mais a calçada. */
  livre: number;
  nome: string;
  feito: Erguido;
  /** Para onde dá cada lado do contorno; o primeiro é a frente. */
  olhares: readonly Olhar[];
  /** O mesmo sorteio para o lado `i` na versão de longe e na de perto. */
  sorteLado(i: number): Sorte;
  terreo: readonly LojaDoTerreo[];
  centro: boolean;
}

export const ACM = (c: string | Cor, sujeira = 0.12): Acabamento => acabamento('liso', c, { aspereza: 0.5, sujeira });
export const ALUMINIO = acabamento('liso', '#aeb3b5', { aspereza: 0.45, metal: true });
export const PRETO = acabamento('liso', '#202224', { aspereza: 0.5 });
export const BRANCO = acabamento('liso', '#e4e3dd', { aspereza: 0.55, sujeira: 0.15 });
export const INOX = acabamento('liso', '#b4b6b6', { aspereza: 0.32, metal: true });
export const AMARELO = acabamento('liso', '#d8a91f', { aspereza: 0.7, sujeira: 0.3 });
export const BORRACHA = acabamento('liso', '#1a1a1b', { aspereza: 1.1 });
export const TINTA_BRANCA = acabamento('liso', '#cfccc2', { aspereza: 1.2, baixo: 'asfaltoVelho', falha: 0.18 });
export const LUZ = '#fff6df';
const JUNTA = acabamento('liso', '#3a3c3d', { aspereza: 0.8 });

/** A primeira cor que se lê em cima do fundo; sem nenhuma, grafite ou creme. Tijolo e madeira contam como fundo médio. */
export function legivel(fundo: Acabamento, ...cores: readonly string[]): string {
  const luz = (c: Cor) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const f = luz(fundo.tinta) * (['tijolinho', 'pedra', 'madeira'].includes(fundo.camada) ? 0.45 : 0.9);
  return [...cores, '#2c2d2f', '#f2efe6'].find((c) => Math.abs(luz(cor(c)) - f) > 0.36) ?? (f > 0.5 ? '#2c2d2f' : '#f2efe6');
}

/** Escreve centrado num retângulo, com o maior corpo que cabe. Devolve onde ficou. */
export function escrever(o: Pick<Obra, 'm' | 'x'>, texto: string, x0: number, x1: number, y0: number, y1: number, z: number, c: string, e: { icone?: Icone; brilho?: number; relevo?: number; lado?: 'meio' | 'esquerda'; corIcone?: string; /** Quanto a placa deita para trás a cada metro que sobe. */ deita?: number } = {}): readonly [number, number] {
  if (!texto) return [x0, x0];
  const t = letreiroDe(texto);
  const vaoIcone = e.icone ? 1.3 : 0;
  const h = Math.min(y1 - y0, (x1 - x0) / (t.razao + vaoIcone));
  const l = h * (t.razao + vaoIcone);
  const x = e.lado === 'esquerda' ? x0 : (x0 + x1 - l) / 2;
  const y = (y0 + y1 - h) / 2;
  const relevo = e.relevo ?? 0;
  const k = e.deita ?? 0;
  const por = (qual: Recorte, a: number, b: number, zi: number, tom: Cor, brilho: number) =>
    o.x.letraEm(o.m, qual, [[a, y, zi - (y - y0) * k], [b, y, zi - (y - y0) * k], [b, y + h, zi - (y + h - y0) * k], [a, y + h, zi - (y + h - y0) * k]], tom, brilho);
  const escura = misturarCor(cor(c), [0.05, 0.05, 0.05], 0.55);
  const a0 = x + h * vaoIcone;
  // letra caixa: fatias escuras por trás fazem a lateral. No texto composto, que são muitas letras, basta uma e só de perto
  const fatias = !relevo ? [] : t.pedacos.length === 1 ? [0, 1 / 3, 2 / 3] : o.m.simples ? [] : [0.4];
  for (const f of fatias) for (const q of t.pedacos) por(q.r, a0 + q.x0 * h, a0 + q.x1 * h, z + relevo * f, escura, 0);
  for (const q of t.pedacos) por(q.r, a0 + q.x0 * h, a0 + q.x1 * h, z + relevo, cor(c), e.brilho ?? 0);
  if (e.icone) por(recorteIcone(e.icone), x, x + h, z + relevo, cor(e.corIcone ?? c), e.brilho ?? 0);
  return [x, x + l];
}

/** Placa de fachada em chapa, com as juntas entre as folhas. */
export function painel(o: Obra, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, a: Acabamento, faces = 'fedcb', folha = 1.3): void {
  const { m } = o;
  m.caixa(x0, x1, y0, y1, z0, z1, a, faces, { topo: y1 });
  m.com({ classe: 'miudo' }, () => {
    const n = Math.round((x1 - x0) / folha);
    for (let i = 1; i < n; i++) m.placa(x0 + ((x1 - x0) * i) / n - 0.006, x0 + ((x1 - x0) * i) / n + 0.006, y0, y1, z1 + 0.003, JUNTA);
  });
}

export interface FachadaVidro {
  interior: Interior;
  sala: readonly [number, number];
  piso: number;
  esquadria?: Acabamento;
  /** Porta dentro do pano de vidro: começo e fim em x. */
  porta?: readonly [number, number];
  /** Mureta debaixo da vitrine, fora da porta. */
  mureta?: number;
  acabamentoMureta?: Acabamento;
  folha?: number;
  /** Porta de correr automática ou de empurrar. */
  correr?: boolean;
}

/** Quanto a esquadria sai do vidro, e a mureta também. */
const [ESQUADRIA, MURETA] = [0.05, 0.14];

/** Desenho de vão que diz também onde há mureta na frente do vidro, para a física. */
interface DesenhoDeVidro {
  (m: Malha, v: Vao): void;
  muretas(v: Vao): (readonly [x0: number, x1: number, alto: number])[];
}

/** Pano de vidro com a loja atrás, montantes, porta com puxador e mureta. */
export function fachadaDeVidro(o: Obra, f: FachadaVidro): DesenhoDeVidro {
  const a = f.esquadria ?? ALUMINIO;
  const interior = INTERIORES.indexOf(f.interior);
  const mureta = f.mureta ?? 0;
  const portaDe = (v: Vao) => f.porta ?? ([v.x1, v.x1] as const);
  const trechosDe = (v: Vao): [number, number][] => {
    const [p0, p1] = portaDe(v);
    return ([[v.x0, p0], [p1, v.x1]] as [number, number][]).filter(([p, q]) => q - p > 0.15);
  };
  const desenhar = (m: Malha, v: Vao): void => {
    const { x0, x1, y0, y1, recuo } = v;
    const z = -recuo;
    o.x.vitrine(m, x0, x1, y0, y1, z, interior, f.piso, f.sala);
    const [p0, p1] = portaDe(v);
    const e = ESQUADRIA;
    for (const [p, q] of trechosDe(v)) {
      if (mureta) m.caixa(p, q, y0, y0 + mureta, z, z + MURETA, f.acabamentoMureta ?? CONCRETO, 'fedc');
      m.caixa(p, q, y0 + mureta, y0 + mureta + e, z, z + 0.05, a, 'fc');
      const n = Math.max(1, Math.round((q - p) / (f.folha ?? 1.5)));
      m.com({ classe: 'miudo' }, () => {
        for (let i = q === p0 ? 0 : 1; i <= (p === p1 ? n : n - 1); i++) {
          const x = Math.min(Math.max(p + ((q - p) * i) / n, x0 + e / 2), x1 - e / 2);
          m.caixa(x - e / 2, x + e / 2, y0 + mureta, y1, z, z + 0.05, a, 'fed');
        }
      });
    }
    m.caixa(x0, x1, y1 - e, y1, z, z + 0.05, a, 'fb');
    if (!f.porta) return;
    const alto = Math.min(y1 - e, y0 + 2.2);
    m.com({ classe: 'miudo' }, () => {
      const folhas = p1 - p0 > 1.3 ? 2 : 1;
      m.caixa(p0, p1, alto, alto + 0.06, z, z + 0.07, a, 'fcb');
      for (const x of [p0, p1]) m.caixa(x - 0.035, x + 0.035, y0, alto, z, z + 0.07, a, 'fed');
      for (let i = 0; i < folhas; i++) {
        const [q0, q1] = [p0 + ((p1 - p0) * i) / folhas + 0.035, p0 + ((p1 - p0) * (i + 1)) / folhas - 0.035 * (i === folhas - 1 ? 1 : 0)];
        m.caixa(q0, q1, y0 + 0.01, y0 + 0.11, z, z + 0.045, a, 'fc');
        m.caixa(q0, q1, alto - 0.07, alto, z, z + 0.045, a, 'fb');
        if (i) m.caixa(q0 - 0.03, q0 + 0.03, y0, alto, z, z + 0.05, a, 'fed');
        const px = folhas === 1 ? q1 - 0.12 : i ? q0 + 0.13 : q1 - 0.13;
        m.tubo([px, y0 + 0.75, z + 0.09], [px, y0 + 1.45, z + 0.09], 0.016, INOX, 6);
        for (const y of [0.82, 1.38]) m.caixa(px - 0.012, px + 0.012, y0 + y - 0.012, y0 + y + 0.012, z, z + 0.09, INOX, 'fcb');
        // faixa de segurança no vidro, para ninguém dar de cara
        m.placa(q0 + 0.03, q1 - 0.03, y0 + 1.02, y0 + 1.08, z + 0.004, BRANCO);
      }
      if (f.correr) m.caixa(p0 - 0.6, p1 + 0.6, alto + 0.02, alto + 0.2, z, z + 0.12, a, 'fedcb');
    });
    // capacho
    m.com({ classe: 'tinta' }, () => m.piso(p0 + 0.1, p1 - 0.1, f.piso + 0.02, z + 0.08, Math.max(0.05, z + 0.62), BORRACHA));
  };
  return Object.assign(desenhar, { muretas: (v: Vao) => (mureta ? trechosDe(v).map(([p, q]) => [p, q, mureta] as const) : []) });
}

/** Toldo de lona: água reta com listras, saia na frente e as abas dos lados. */
export function toldo(m: Malha, x0: number, x1: number, y: number, sai: number, cores: readonly [string, string], listra = 0.42): void {
  const queda = sai * 0.5;
  const n = Math.max(1, Math.round((x1 - x0) / listra));
  const lona = cores.map((c) => acabamento('liso', c, { aspereza: 0.95, sujeira: 0.25 })) as [Acabamento, Acabamento];
  const [yb, saia] = [y - queda, 0.24];
  for (let i = 0; i < n; i++) {
    const a = lona[i % 2]!;
    const [p, q] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    m.face([[p, yb, sai], [q, yb, sai], [q, y, 0.02], [p, y, 0.02]], a);
    const meio = (p + q) / 2;
    m.face([[p, yb - saia * 0.75, sai], [meio, yb - saia, sai], [q, yb - saia * 0.75, sai], [q, yb, sai], [p, yb, sai]], a);
  }
  m.com({ luz: 0.55 }, () => m.face([[x1, yb - 0.01, sai], [x0, yb - 0.01, sai], [x0, y - 0.01, 0.02], [x1, y - 0.01, 0.02]], lona[1]));
  m.face([[x0, yb, 0.02], [x0, yb, sai], [x0, y, 0.02]], lona[0]);
  m.face([[x1, yb, sai], [x1, yb, 0.02], [x1, y, 0.02]], lona[0]);
}

/** Laje ou caixa em balanço por cima da calçada, com o forro na sombra e luminárias. */
export function marquise(o: Obra, x0: number, x1: number, y: number, sai: number, esp: number, a: Acabamento, luzes = true): void {
  const { m } = o;
  m.caixa(x0, x1, y, y + esp, 0, sai, a, 'fedc', { topo: y + esp });
  m.com({ luz: 0.55 }, () => m.piso(x0, x1, y, 0, sai, BRANCO, true));
  if (!luzes) return;
  const n = Math.max(1, Math.round((x1 - x0) / 2.6));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    luminaria(o, x, y - 0.005, sai * 0.55);
  }
}

/** Plafon embutido, virado para baixo. */
export function luminaria(o: Pick<Obra, 'm' | 'x'>, x: number, y: number, z: number, lado = 0.3): void {
  o.x.letraEm(o.m, CHEIO, [[x - lado, y, z - lado / 2], [x + lado, y, z - lado / 2], [x + lado, y, z + lado / 2], [x - lado, y, z + lado / 2]], cor(LUZ), 1.4);
}
const cheio = recorteIcone('pneu');
/** Pedaço todo branco da folha: o miolo do pneu. */
export const CHEIO = (() => {
  const [u, v] = [(cheio.u0 + cheio.u1) / 2, (cheio.v0 + cheio.v1) / 2];
  const [du, dv] = [(cheio.u1 - cheio.u0) * 0.05, (cheio.v1 - cheio.v0) * 0.05];
  return { u0: u - du, u1: u + du, v0: v - dv, v1: v + dv, razao: 1 };
})();

/** Placa saindo da parede, para quem vem andando na calçada. */
export function bandeira(o: Obra, x: number, y: number, z: number, a: Acabamento, icone: Icone, c: string, lado = 0.85): void {
  const { m } = o;
  m.com({ classe: 'miudo' }, () => { for (const d of [0.15, lado - 0.15]) m.caixa(x - 0.02, x + 0.02, y + d - 0.02, y + d + 0.02, z, z + 0.25, ALUMINIO, 'edcb'); });
  m.caixa(x - 0.07, x + 0.07, y, y + lado, z + 0.2, z + 0.2 + lado, a, 'fedcb', { topo: y + lado });
  const r = recorteIcone(icone);
  const [f, g] = [lado * 0.14, lado * 0.72];
  o.x.letraEm(m, r, [[x - 0.075, y + f, z + 0.2 + f], [x - 0.075, y + f, z + 0.2 + f + g], [x - 0.075, y + f + g, z + 0.2 + f + g], [x - 0.075, y + f + g, z + 0.2 + f]], cor(c), 0.8);
  o.x.letraEm(m, r, [[x + 0.075, y + f, z + 0.2 + f + g], [x + 0.075, y + f, z + 0.2 + f], [x + 0.075, y + f + g, z + 0.2 + f], [x + 0.075, y + f + g, z + 0.2 + f + g]], cor(c), 0.8);
}

/** Degraus ou rampinha entre a calçada e a soleira. */
export function subida(o: Obra, x0: number, x1: number, piso: number): void {
  const { m } = o;
  const baixo = Math.min(o.chao(x0, 0.3), o.chao(x1, 0.3));
  const h = piso - baixo;
  if (h < 0.05) return;
  const n = Math.max(1, Math.round(h / 0.17));
  for (let i = 1; i < n; i++) {
    const topo = piso - (h * i) / n;
    m.caixa(x0 - 0.1, x1 + 0.1, baixo - 0.3, topo, 0, 0.29 * (n - i), CONCRETO, 'fedc');
    anotarSolido(o, x0 - 0.1, x1 + 0.1, baixo - 0.3, topo, 0, 0.29 * (n - i));
  }
}

/** O pé da parede que aparece quando a rua desce e o piso fica alto, um pouco saltado. */
export function embasamento(o: Obra, piso: number, baixo: number, sai: number, a: Acabamento): void {
  if (piso - baixo <= 0.25) return;
  o.m.com({ solo: baixo }, () => o.m.caixa(0, o.L, baixo - 0.4, piso - 0.02, 0, sai, a, 'fedc'));
  anotarSolido(o, 0, o.L, baixo - 0.4, piso - 0.02, 0, sai);
}

/** Janela de andar alto: vidro no fundo do vão, um montante e o peitoril. */
export function janelaAlta(o: Obra, a: Acabamento, folhas = 2, peitoril: Acabamento | null = CONCRETO): NonNullable<Vao['desenhar']> {
  const cortina = chance(o.r, 0.3) ? 1 : entre(o.r, 0, 0.7);
  return (m, { x0, x1, y0, y1, recuo }) => {
    vidro(m, x0, x1, y0, y1, -recuo, o.r, cortina);
    m.com({ classe: 'miudo' }, () => {
      for (let i = 1; i < folhas; i++) {
        const x = x0 + ((x1 - x0) * i) / folhas;
        m.caixa(x - 0.025, x + 0.025, y0, y1, -recuo, -recuo + 0.04, a, 'fed');
      }
      m.placa(x0, x1, y1 - 0.045, y1, -recuo + 0.03, a);
      m.placa(x0, x1, y0, y0 + 0.045, -recuo + 0.03, a);
    });
    if (peitoril) m.caixa(x0 - 0.04, x1 + 0.04, y0 - 0.05, y0, 0, 0.05, peitoril, 'fcb');
  };
}

/** Vidro colado na parede, para fundo e lado que quase ninguém vê. */
export function vidroRaso(m: Malha, x0: number, x1: number, y0: number, y1: number, a: Acabamento): void {
  m.placa(x0 - 0.05, x1 + 0.05, y0 - 0.05, y1 + 0.05, 0.012, a);
  vidro(m, x0, x1, y0, y1, 0.02, () => 0.5, 0.5);
}

export const portaDeAco = (o: Obra, tom?: string): NonNullable<Vao['desenhar']> => enrolar(acabamento('enrolar', tom ?? escolher(o.r, ['#a3a6a5', '#8d9390', '#b9b6ab']), { sujeira: 0.6 }));

/** Rumo do mapa para uma direção da base local. */
export function rumoDe(m: Malha, dx: number, dz: number): number {
  const [a, b] = [m.noMapa(0, 0), m.noMapa(dx, dz)];
  return Math.atan2(b[0] - a[0], b[1] - a[1]);
}

/** Caixa sólida na base local. O que se desenha na altura do carro tem a sua, do tamanho do desenho. */
export function anotarSolido(o: Obra, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  if (Math.min(x1 - x0, y1 - y0, z1 - z0) < 0.01) return;
  const [x, z] = o.m.noMapa((x0 + x1) / 2, (z0 + z1) / 2);
  o.feito.solidos.push({ x, y: (y0 + y1) / 2, z, rumo: rumoDe(o.m, 0, 1), meia: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] });
}

/** Vão que começa mais alto que isto em cima do chão é janela, e o carro bate na parede debaixo dela. */
const PEITORIL = 0.9;

/**
 * As paredes de um prédio para a física, com porta e vitrine recuadas até onde a peça está desenhada: o carro só para quando
 * encosta no que se vê. O primeiro lado de `c` é a frente; os vãos são os do térreo, em x da base local.
 */
export function anotarCorpo(o: Obra, c: readonly Ponto[], base: number, topo: number, vaos: readonly Vao[]): void {
  const z = c[0]![1];
  const bocas = vaos.filter((v) => v.y0 < Math.max(o.chao(v.x0, z), o.chao(v.x1, z)) + PEITORIL).sort((a, b) => a.x0 - b.x0).map((v) => ({ v, fundo: z - v.recuo + ESQUADRIA }));
  const erguer = (volta: readonly Ponto[], de: number, ate: number) => o.feito.corpo.push({ contorno: volta.map(([x, d]) => o.m.noMapa(x, d)), base: de, topo: ate });
  // daqui para cima a parede é reta: carro nenhum entra num vão por cima
  const verga = Math.min(topo, bocas.reduce((y, { v }) => Math.max(y, v.y1), -Infinity));
  if (bocas.length) erguer([c[0]!, ...bocas.flatMap(({ v, fundo }): Ponto[] => [[v.x0, z], [v.x0, fundo], [v.x1, fundo], [v.x1, z]]), ...c.slice(1)], base, verga);
  erguer(c, bocas.length ? verga : base, topo);
  for (const { v, fundo } of bocas) {
    anotarSolido(o, v.x0, v.x1, base, v.y0, fundo, z);
    for (const [p, q, alto] of (v.desenhar as Partial<DesenhoDeVidro> | undefined)?.muretas?.(v) ?? []) anotarSolido(o, p, q, v.y0, v.y0 + alto, z - v.recuo, z - v.recuo + MURETA);
  }
}

/** Placa de cimento, em metros. */
const PLACA = 3;

/** Piso que acompanha o terreno: miúdo o bastante para a dobra da terra não passar por cima dele. */
export function piso(o: Obra, x0: number, x1: number, z0: number, z1: number, a: Acabamento, alto = 0.015): void {
  const passo = o.m.simples ? 3 : 1;
  const [nx, nz] = [Math.max(1, Math.ceil((x1 - x0) / passo)), Math.max(1, Math.ceil((z1 - z0) / passo))];
  // piso de cimento é feito de placas: cada uma envelheceu de um jeito e poucas foram trocadas
  const placas = a.camada === 'cimentado' || a.camada === 'cimentadoVelho';
  const { semente } = o.m;
  const inteira = { ...a, falha: 0 };
  // cada ponta serve a seis triângulos: a altura se mede uma vez só
  const nos = Array.from({ length: (nx + 1) * (nz + 1) }, (_, k): P3 => {
    const [x, z] = [x0 + ((x1 - x0) * Math.floor(k / (nz + 1))) / nx, z0 + ((z1 - z0) * (k % (nz + 1))) / nz];
    return [x, o.chao(x, z) + alto, z];
  });
  o.m.com({ classe: 'chao', solo: -99 }, () => {
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const [pi, pj] = [Math.floor(((x1 - x0) * i) / nx / PLACA + 0.01), Math.floor(((z1 - z0) * j) / nz / PLACA + 0.01)];
        const sorte = placas ? Math.abs(Math.sin((pi * 12.9898 + pj * 78.233 + semente * 37.7) * 1.7) * 43758.5453) % 1 : 0;
        if (placas) o.m.semente = semente + sorte * 5;
        const f = sorte > 0.55 ? inteira : a;
        const no = (p: number, q: number) => nos[(i + p) * (nz + 1) + j + q]!;
        // dois triângulos: o terreno pode torcer
        o.m.face([no(0, 1), no(1, 1), no(1, 0)], f);
        o.m.face([no(0, 1), no(1, 0), no(0, 0)], f);
      }
    }
  });
}

/** Faixa pintada no chão entre dois pontos, com a largura dada. */
export function faixa(o: Obra, x0: number, z0: number, x1: number, z1: number, largura: number, a: Acabamento, alto = 0.02): void {
  const l = Math.hypot(x1 - x0, z1 - z0);
  const [nx, nz] = [(-(z1 - z0) / l) * (largura / 2), ((x1 - x0) / l) * (largura / 2)];
  const n = Math.max(1, Math.ceil(l / 3));
  o.m.com({ classe: 'tinta', solo: -99 }, () => {
    for (let i = 0; i < n; i++) {
      const no = (t: number, s: number): P3 => {
        const [x, z] = [x0 + (x1 - x0) * t + nx * s, z0 + (z1 - z0) * t + nz * s];
        return [x, o.chao(x, z) + alto, z];
      };
      o.m.face([no(i / n, 1), no((i + 1) / n, 1), no((i + 1) / n, -1), no(i / n, -1)], a);
    }
  });
}

/** Desenho pintado no chão, lido por quem está em +z. */
export function noChao(o: Obra, icone: Icone, x: number, z: number, lado: number, c: string): void {
  const p = (dx: number, dz: number): P3 => [x + dx, o.chao(x + dx, z + dz) + 0.026, z + dz];
  const k = lado / 2;
  o.x.letraEm(o.m, recorteIcone(icone), [p(-k, k), p(k, k), p(k, -k), p(-k, -k)], cor(c));
}

/** Vagas em pé na frente da loja, com a passagem da porta livre. Devolve se coube alguma. */
export function vagasNaFrente(o: Obra, x0: number, x1: number, porta: readonly [number, number], pisoPatio: Acabamento): boolean {
  const { m, recuo } = o;
  if (recuo < 1) return false;
  piso(o, x0, x1, 0.02, recuo, pisoPatio);
  if (recuo < 4.7) return false;
  const comprimento = Math.min(5, recuo - 0.25);
  const z0 = recuo - comprimento;
  const [a, b] = [porta[0] - 0.3, porta[1] + 0.3];
  let n = 0;
  const total = Math.max(0, Math.floor((a - x0 - 0.1) / 2.4)) + Math.max(0, Math.floor((x1 - 0.1 - b) / 2.4));
  const lado = (p: number, q: number) => {
    const k = Math.floor((q - p) / 2.4);
    if (k < 1) return;
    const l = Math.min(2.7, (q - p) / k);
    for (let i = 0; i < k; i++) {
      const [e, d] = [p + l * i, p + l * (i + 1)];
      const reservada = n === 0 && total > 2;
      if (i === 0) faixa(o, e, z0, e, recuo, 0.1, TINTA_BRANCA);
      faixa(o, d, z0, d, recuo, 0.1, TINTA_BRANCA);
      const meio = (e + d) / 2;
      // batente de roda
      const y = o.chao(meio, z0 + 0.5);
      m.caixa(meio - 0.8, meio + 0.8, y - 0.05, y + 0.1, z0 + 0.42, z0 + 0.56, reservada ? acabamento('liso', '#2c62a0', { aspereza: 0.8, sujeira: 0.4 }) : AMARELO, 'ftedc');
      if (reservada) noChao(o, 'cadeirante', meio, z0 + comprimento * 0.6, 1.3, '#dfe6ee');
      const [mx, mz] = m.noMapa(meio, z0 + comprimento / 2);
      o.feito.vagas.push({ x: mx, y: o.chao(meio, z0 + comprimento / 2), z: mz, rumo: rumoDe(m, 0, -1), largura: l, comprimento, reservada });
      n++;
    }
  };
  lado(x0 + 0.1, a);
  lado(b, x1 - 0.1);
  return n > 0;
}

/** Bandeira de vento: mastro curvo com a lona em pé, na cor da casa. */
export function bandeiraDeVento(o: Obra, x: number, z: number, fundo: string, icone: Icone, letra: string): void {
  const { m } = o;
  const y = o.chao(x, z) + 0.01;
  anotarSolido(o, x - 0.25, x + 0.28, y, y + 2.4, z - 0.03, z + 0.03);
  if (m.simples) return;
  const lona = ACM(fundo, 0.2);
  m.com({ classe: 'miudo' }, () => {
    m.caixa(x - 0.2, x + 0.2, y, y + 0.05, z - 0.2, z + 0.2, PRETO, 'ftedc');
    m.tubo([x - 0.24, y + 0.05, z], [x - 0.24, y + 2.1, z], 0.014, ALUMINIO, 5);
    // a ponta de cima dobra como uma vela
    const vela: [number, number][] = [[-0.24, 0.45], [0.26, 0.6], [0.3, 1.7], [0.22, 2.1], [0.02, 2.36], [-0.24, 2.42]];
    m.face(vela.map(([a, h]) => [x + a, y + h, z + 0.012]), lona);
    m.face(vela.map(([a, h]): [number, number, number] => [x + a, y + h, z - 0.012]).reverse(), lona);
  });
  const icon = recorteIcone(icone);
  const claro = cor(letra);
  o.x.letra(m, icon, x - 0.18, x + 0.22, y + 1.2, y + 1.6, z + 0.02, claro, 0.1);
}

/** Mesa de plástico com duas cadeiras. */
export function mesaDeBar(o: Obra, x: number, y: number, z: number, tom: string): void {
  const { m } = o;
  anotarSolido(o, x - 0.36, x + 0.36, y, y + 0.74, z - 0.36, z + 0.36);
  const a = acabamento('liso', tom, { aspereza: 0.55, sujeira: 0.2 });
  if (!m.simples) m.caixa(x - 0.36, x + 0.36, y + 0.7, y + 0.74, z - 0.36, z + 0.36, a, 'ftedcb');
  m.com({ classe: 'miudo' }, () => {
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.tubo([x + dx * 0.33, y, z + dz * 0.33], [x + dx * 0.28, y + 0.7, z + dz * 0.28], 0.018, a, 4);
  });
  for (const [dx, dz] of [[-1, 0], [1, 0]] as const) {
    m.em({ x: x + dx * 0.62, z: z + dz * 0.62, dx: dz, dz: -dx }, () => {
      // assento e encosto à parte: por cima do assento o capô passa até o encosto
      anotarSolido(o, -0.2, 0.2, y, y + 0.45, -0.2, 0.2);
      anotarSolido(o, -0.2, 0.2, y + 0.45, y + 0.84, 0.18, 0.21);
      if (m.simples) return;
      // o encosto fica para fora da mesa
      m.caixa(-0.2, 0.2, y + 0.41, y + 0.45, -0.2, 0.2, a, 'ftedcb');
      m.caixa(-0.2, 0.2, y + 0.45, y + 0.84, 0.18, 0.21, a, 'ftedc');
      m.com({ classe: 'miudo' }, () => { for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.caixa(p * 0.18 - 0.015, p * 0.18 + 0.015, y, y + 0.41, q * 0.18 - 0.015, q * 0.18 + 0.015, a, 'fted'); });
    });
  }
}

/** Botijões presos na gaiola, ao lado da porta. */
export function gaiolaDeGas(o: Obra, x: number, y: number, z: number): void {
  const { m } = o;
  const azul = acabamento('liso', '#3d6d9c', { aspereza: 0.6, sujeira: 0.5 });
  anotarSolido(o, x - 0.02, x + 1.14, y, y + 1.13, z, z + 0.46);
  m.com({ classe: 'miudo' }, () => {
    for (let k = 0; k < 2; k++) for (let i = 0; i < 3; i++) {
      const b: P3 = [x + 0.2 + i * 0.37, y + 0.05 + k * 0.5, z + 0.22];
      m.tubo(b, [b[0], b[1] + 0.34, b[2]], 0.165, azul, 8);
      m.tubo([b[0], b[1] + 0.34, b[2]], [b[0], b[1] + 0.42, b[2]], 0.165, azul, 8, 0.07, true);
    }
    for (let i = 0; i <= 8; i++) m.caixa(x + i * 0.14 - 0.006, x + i * 0.14 + 0.006, y, y + 1.1, z + 0.44, z + 0.452, AMARELO, 'fed');
    for (const h of [0, 0.52, 1.08]) m.caixa(x - 0.02, x + 1.14, y + h, y + h + 0.03, z + 0.42, z + 0.46, AMARELO, 'fcb');
    // os lados da gaiola
    for (const h of [0.4, 0.8]) {
      m.caixa(x - 0.02, x, y + h, y + h + 0.03, z, z + 0.44, AMARELO, 'ec');
      m.caixa(x + 1.12, x + 1.14, y + h, y + h + 0.03, z, z + 0.44, AMARELO, 'dc');
    }
  });
  m.caixa(x - 0.03, x + 1.15, y + 1.1, y + 1.13, z, z + 0.47, AMARELO, 'fedcb');
}

/** Freezer de gelo ou sorvete encostado na parede. */
export function freezer(o: Obra, x: number, y: number, z: number, tom: string): void {
  const { m } = o;
  m.caixa(x, x + 1.1, y + 0.06, y + 1.75, z, z + 0.62, ACM('#dfe5e8'), 'fedc', { topo: y + 1.75 });
  anotarSolido(o, x, x + 1.1, y, y + 1.75, z, z + 0.62);
  m.caixa(x + 0.06, x + 1.04, y + 1.4, y + 1.7, z + 0.62, z + 0.63, ACM(tom), 'f');
  m.com({ classe: 'miudo' }, () => {
    for (const s of [0, 1]) {
      m.placa(x + 0.08 + s * 0.49, x + 0.53 + s * 0.49, y + 0.2, y + 1.34, z + 0.625, ACM('#c3ced4'));
      m.caixa(x + 0.5 + s * 0.06, x + 0.53 + s * 0.06, y + 0.6, y + 1.0, z + 0.625, z + 0.66, PRETO, 'fed');
    }
  });
}

/** Maior retângulo alinhado com a frente que cabe no contorno (por amostragem). Devolve x0, x1, z0, z1. */
export function retanguloDentro(c: readonly Ponto[]): readonly [number, number, number, number] {
  const dentro = (x: number, z: number) => {
    let d = false;
    for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
      const [a, b] = [c[i]!, c[j]!];
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
    }
    return d;
  };
  const [xs, zs] = [c.map((p) => p[0]), c.map((p) => p[1])];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  if (areaDe(c) > (x1 - x0) * (z1 - z0) * 0.985) return [x0, x1, z0, z1];
  const [nx, nz] = [28, 28];
  const [px, pz] = [(x1 - x0) / nx, (z1 - z0) / nz];
  const cheio = Array.from({ length: nz }, (_, j) => Array.from({ length: nx }, (_, i) => dentro(x0 + (i + 0.5) * px, z0 + (j + 0.5) * pz)));
  let melhor: readonly [number, number, number, number] = [x0, x1, z0, z1];
  let maior = 0;
  const altura = new Array<number>(nx).fill(0);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) altura[i] = cheio[j]![i] ? altura[i]! + 1 : 0;
    for (let i = 0; i < nx; i++) {
      let h = altura[i]!;
      for (let k = i; k < nx && h > 0; k++) {
        h = Math.min(h, altura[k]!);
        const s = h * pz * (k - i + 1) * px;
        if (s > maior) [maior, melhor] = [s, [x0 + i * px, x0 + (k + 1) * px, z0 + (j + 1 - h) * pz, z0 + (j + 1) * pz]];
      }
    }
  }
  return melhor;
}
