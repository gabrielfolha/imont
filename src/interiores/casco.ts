import { construir } from '../cenario/construcao';
import { type Abertura, Malha, type RaioX } from '../cenario/malha';
import type { Lugar3D } from '../mapa/pedaco';
import { trazer } from '../mapa/pedaco';
import { chaoVisto, naVagaDeMarco, radiografarComercio } from '../marcos/bloco';
import type { TipoComercio } from '../marcos/tipos';
import { terrenoDe } from '../real/fachadas';
import type { Predio } from '../real/formato';
import { type Vizinhanca, divisasDe, eMorada, edificioDe, obraDe } from '../real/moradas';
import type { Chao } from '../real/terreno';

/*
 * O que um prédio da cidade diz de si a quem quer entrar nele. A construção é a mesma que se vê da rua, só que contando onde
 * abre em vez de se desenhar: porta e janela de dentro caem no lugar das de fora, qualquer que seja o contorno.
 */

export type Ponto = readonly [x: number, z: number];

/** Uma porta por onde se entra e o que há atrás dela, no quadro da porta: x para a direita de quem olha da rua, z para a rua. */
export interface Unidade {
  predio: Predio;
  /** O ramo, quando é comércio; `edificio` é o prédio de apartamentos do bairro. */
  ramo: TipoComercio | 'edificio' | null;
  /** O que a vitrine mostra, pelo número em `INTERIORES`. */
  vitrine?: number;
  semente: number;
  /** O meio da porta, na linha da parede e na altura do piso. */
  lugar: Lugar3D;
  porta: { tipo: 'porta' | 'vidro' | 'aco' | 'vao'; meia: number; y0: number; y1: number; recuo: number };
  /** Até onde a sala vai para cada lado, quando o térreo é dividido com outras. */
  faixa: readonly [number, number] | null;
  /** Do térreo para cima; `y` a partir do piso dele. */
  andares: { y: number; pe: number; contorno: Ponto[]; janelas: Janela[] }[];
  /** O terreno em (x, z), a partir do piso. */
  terreno(x: number, z: number): number;
}

export interface Janela {
  a: Ponto;
  b: Ponto;
  y0: number;
  y1: number;
  recuo: number;
  vitrine: boolean;
}

/** Quanto a soleira pode ficar acima do piso e ainda ser porta. */
const SOLEIRA = 0.6;
const ORDEM: readonly Abertura['tipo'][] = ['porta', 'vidro', 'aco', 'vao'];

const vistos = new WeakMap<Chao, ReturnType<typeof chaoVisto>>();

/** Nulo para o que não é prédio: terreno vazio e ponto conhecido da cidade. */
export function radiografar(p: Predio, chao: Chao, viz: Vizinhanca): { raioX: RaioX; ramo: Unidade['ramo'] } | null {
  if (p.uso === 'terreno' || naVagaDeMarco(p)) return null;
  const m = new Malha();
  const raioX: RaioX = (m.raioX = { aberturas: [], andares: [] });
  const edificio = edificioDe(p, chao, viz);
  if (edificio) {
    edificio.desenhar(m);
    return { raioX, ramo: 'edificio' };
  }
  let visto = vistos.get(chao);
  if (!visto) vistos.set(chao, (visto = chaoVisto(chao.altura)));
  const ramo = radiografarComercio(m, p, visto, (x, z) => chao.medir(x, z).borda, viz.andares);
  if (ramo) return { raioX, ramo };
  const obra = obraDe(p, chao, viz);
  if (obra) obra.desenhar(m);
  else construir(m, terrenoDe(p, chao, eMorada(p) ? divisasDe(p, viz) : (p.divisas ?? [])));
  return { raioX, ramo: null };
}

/** Lote sem parede nenhuma, como estacionamento e posto sem loja: não há porta em que bater. */
export function semParede(p: Predio, chao: Chao, viz: Vizinhanca): boolean {
  const visto = radiografar(p, chao, viz);
  return !visto || !(visto.raioX.andares.length + visto.raioX.aberturas.length);
}

const perto = (p: Ponto, q: Ponto, d = 0.06): boolean => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
const comprimento = ({ a, b }: Pick<Abertura, 'a' | 'b'>): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** As portas de um prédio, cada uma com o que há atrás dela. Vazio quando não há por onde entrar. */
export function unidadesDe(p: Predio, chao: Chao, viz: Vizinhanca): Unidade[] {
  const visto = radiografar(p, chao, viz);
  if (!visto?.raioX.andares.length) return [];
  const { raioX: { aberturas, andares }, ramo } = visto;
  const terreo = Math.min(...andares.map((a) => a.y));
  // o buraco da parede e o que se desenhou nele são a mesma abertura: fica quem sabe mais
  const donas = aberturas.filter((v) => v.tipo !== 'vao' || !aberturas.some((o) => o !== v && o.tipo !== 'vao' && Math.abs(o.y0 - v.y0) < 0.2 && perto(o.a, v.a) && perto(o.b, v.b)));
  const pisoDe = (v: Abertura): number => {
    if (v.loja) return v.loja.piso;
    const debaixo = andares.filter((a) => a.y < v.y0 + 0.15 && a.y > v.y0 - SOLEIRA);
    return debaixo.length ? Math.max(...debaixo.map((a) => a.y)) : NaN;
  };
  const passa = (v: Abertura): boolean => ORDEM.includes(v.tipo) && comprimento(v) > 0.66 && v.y1 - v.y0 > 1.85 && v.y0 < terreo + 1.6 && Math.abs(v.y0 - pisoDe(v)) < SOLEIRA;
  const portas = donas.filter(passa);
  if (!portas.length) return [];
  const [f, g] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  const [fx, fz] = [(f[0] + g[0]) / 2, (f[1] + g[1]) / 2];
  const longe = (v: Abertura): number => Math.hypot((v.a[0] + v.b[0]) / 2 - fx, (v.a[1] + v.b[1]) / 2 - fz);
  portas.sort((v, w) => ORDEM.indexOf(v.tipo) - ORDEM.indexOf(w.tipo) || longe(v) - longe(w));
  const largura = Math.hypot(g[0] - f[0], g[1] - f[1]);
  const dividido = portas.some((v) => v.loja && v.loja.sala[1] - v.loja.sala[0] < largura * 0.8);
  const escolhidas: Abertura[] = [];
  for (const v of dividido ? portas : portas.slice(0, 1)) {
    // duas portas da mesma sala levam ao mesmo lugar
    const [mx, mz] = [(v.a[0] + v.b[0]) / 2, (v.a[1] + v.b[1]) / 2];
    if (escolhidas.some((o) => { const [x, z] = trazer(lugarDe(o, 0), mx, mz); const s = faixaDe(o); return Math.abs(z) < 0.4 && x > s[0] && x < s[1]; })) continue;
    escolhidas.push(v);
  }
  return escolhidas.map((v, k): Unidade => {
    const piso = pisoDe(v);
    const lugar = lugarDe(v, piso);
    const daqui = (q: Ponto): Ponto => trazer(lugar, q[0], q[1]);
    const meia = comprimento(v) / 2;
    // sem dizer nada, o andar de cima é de quem mora ou trabalha embaixo; no térreo dividido, só do hall
    const embaixo = andares.filter((a) => Math.abs(a.y - piso) < SOLEIRA || a.y <= piso).sort((a, b) => Math.abs(a.y - piso) - Math.abs(b.y - piso))[0] ?? andares[0]!;
    const cima = andares.filter((a) => a.y > piso + 2).sort((a, b) => a.y - b.y);
    const doAndar = (y: number, pe: number): Janela[] => donas.filter((w) => w !== v && w.y0 > y - 0.1 && w.y0 < y + pe - 0.3).map((w) => ({ a: daqui(w.a), b: daqui(w.b), y0: w.y0 - y, y1: Math.min(w.y1 - y, pe - 0.12), recuo: w.recuo, vitrine: w.tipo === 'vitrine' }));
    return {
      predio: p, ramo, semente: (Math.imul(p.semente ^ 0x5bd1, 2654435761) + k * 7919) >>> 0, lugar,
      ...(v.loja && { vitrine: v.loja.interior }),
      porta: { tipo: v.tipo as Unidade['porta']['tipo'], meia, y0: v.y0 - piso, y1: v.y1 - piso, recuo: v.recuo },
      faixa: dividido ? faixaDe(v) : null,
      andares: [{ y: 0, pe: embaixo.y + embaixo.pe - piso, contorno: embaixo.contorno.map(daqui), janelas: doAndar(piso, embaixo.y + embaixo.pe - piso) }, ...cima.map((a) => ({ y: a.y - piso, pe: a.pe, contorno: a.contorno.map(daqui), janelas: doAndar(a.y, a.pe) }))],
      terreno: (x, z) => {
        const [s, c] = [Math.sin(lugar.rumo), Math.cos(lugar.rumo)];
        return chao.altura(lugar.x + x * c + z * s, lugar.z - x * s + z * c) - piso;
      },
    };
  });
}

function lugarDe({ a, b }: Pick<Abertura, 'a' | 'b'>, y: number): Lugar3D {
  return { x: (a[0] + b[0]) / 2, y, z: (a[1] + b[1]) / 2, rumo: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) };
}

/** Da sala, para cada lado do meio da porta. A porta de aço fechada só conta o próprio vão. */
function faixaDe(v: Abertura): readonly [number, number] {
  const meia = comprimento(v) / 2;
  return v.loja ? [v.loja.sala[0] - meia, v.loja.sala[1] - meia] : [-meia - 0.15, meia + 0.15];
}
