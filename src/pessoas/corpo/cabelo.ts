import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia, EstiloCabelo } from '../aparencia';
import { curva, degrau, mistura } from './contas';
import { P } from './molde';
import { type Obra, cortar, costurar } from './obra';
import { tecerCoque, tecerMechas, tecerRabo, tecerSolto, tecerTemporas } from './penteado';
import { acimaDoChapeu } from './acessorios';
import type { Casca } from './casca';
import type { Linha } from './recorte';

/** Altura da raiz em volta da cabeça (0 na testa, π na nuca), no corpo médio. Contorna a orelha e tem costeleta. */
const RAIZ = curva([[0, 0.8685], [0.35, 0.866], [0.66, 0.851], [0.95, 0.838], [1.07, 0.806], [1.14, 0.778], [1.34, 0.776], [1.4, 0.806], [1.56, 0.8155], [1.74, 0.8125], [1.9, 0.782], [2.2, 0.748], [2.7, 0.731], [Math.PI, 0.7285]]);
/** No corte de máquina a testa tem canto: a linha vai reta até a entrada, recua e desce de uma vez na frente da orelha. */
const RAIZ_RENTE = curva([[0, 0.871], [0.3, 0.8725], [0.52, 0.8705], [0.68, 0.862], [0.84, 0.853], [0.94, 0.842], [1.01, 0.818], [1.07, 0.786], [1.14, 0.777], [1.34, 0.776], [1.4, 0.806], [1.56, 0.8155], [1.74, 0.8125], [1.9, 0.782], [2.2, 0.748], [2.7, 0.731], [Math.PI, 0.7285]]);
/** Metros para dentro da linha do cabelo; negativo na testa e no pescoço. */
export const raizDoCabelo = ([x, y, z]: V3, rente = false): number => {
  const g = Math.atan2(Math.abs(x), z - 0.045);
  // a linha não é régua: tem fio mais comprido e mais curto
  return y - (rente ? RAIZ_RENTE : RAIZ)(g) + 0.0016 * Math.sin(g * 31) + 0.0012 * Math.sin(g * 53 + 2);
};
/** Até onde a pele entra por baixo do cabelo. Na têmpora a linha é quase em pé, e a mesma altura dá menos fundo. */
export const porBaixo = ([x, , z]: V3): number => 0.045 + 0.04 * Math.exp(-(((Math.atan2(Math.abs(x), z - 0.045) - 0.95) / 0.3) ** 2));
const linhaDoCabelo: Linha = ({ p, parte }) => (parte === P.cabeca || p[1] > 0.7 ? raizDoCabelo(p) : -1);
/** Corte de máquina: dos lados e na nuca o cabelo só ganha volume mais acima, e daí até a raiz ele é raspado na pele. */
const SOBE = curva([[0, 0], [0.72, 0], [1, 0.018], [1.2, 0.034], [1.5, 0.014], [1.9, 0.02], [2.4, 0.026], [Math.PI, 0.026]]);
/** Quanto o volume começa acima da raiz naquele lugar da cabeça, em metros. */
export const raspado = ([x, , z]: V3): number => SOBE(Math.atan2(Math.abs(x), z - 0.045));
const linhaAparada: Linha = ({ p, parte }) => (parte === P.cabeca || p[1] > 0.7 ? raizDoCabelo(p, true) - raspado(p) : -1);

interface Corte {
  alto: number;
  frente: number;
  lado: number;
  atras: number;
  nuca: number;
  /** Quanto as mechas sobem e descem. */
  mecha: number;
  cacho?: boolean;
  /** Corte de máquina, que nasce rente à pele. */
  rente?: boolean;
  /** Puxado para trás: na testa ele nasce deitado, fio a fio, sem degrau. */
  puxado?: boolean;
}
const CORTES: Record<Exclude<EstiloCabelo, 'careca' | 'raspado'> | 'joaozinho', Corte> = {
  curto: { alto: 0.0155, frente: 0.0175, lado: 0.004, atras: 0.0065, nuca: 0.0025, mecha: 0.0028, rente: true },
  joaozinho: { alto: 0.028, frente: 0.024, lado: 0.015, atras: 0.018, nuca: 0.007, mecha: 0.0035 },
  cacheado: { alto: 0.04, frente: 0.034, lado: 0.024, atras: 0.032, nuca: 0.016, mecha: 0.009, cacho: true },
  black: { alto: 0.075, frente: 0.056, lado: 0.055, atras: 0.064, nuca: 0.03, mecha: 0.007, cacho: true },
  coque: { alto: 0.02, frente: 0.014, lado: 0.01, atras: 0.014, nuca: 0.006, mecha: 0.0022, puxado: true },
  rabo: { alto: 0.02, frente: 0.014, lado: 0.01, atras: 0.014, nuca: 0.006, mecha: 0.0022, puxado: true },
  longo: { alto: 0.021, frente: 0.014, lado: 0.014, atras: 0.02, nuca: 0.02, mecha: 0.0025, puxado: true },
  chanel: { alto: 0.024, frente: 0.016, lado: 0.018, atras: 0.024, nuca: 0.022, mecha: 0.0025, puxado: true },
};

/** Redemoinho no cocuruto: os fios saem dele para todo lado. */
const COCURUTO: V3 = [0.012, 0.915, -0.012];
/** Direção em volta do redemoinho e distância dele, em metros sobre a cabeça. */
export const noRedemoinho = ([x, y, z]: V3): readonly [number, number] => {
  const [a, b, c] = [x - COCURUTO[0], y - 0.815, z - 0.035];
  const t = Math.hypot(a, b, c) || 1;
  // o polo é inclinado para trás
  const [cy, cz] = [(b * 0.905 - c * 0.425) / t, (b * 0.425 + c * 0.905) / t];
  return [Math.atan2(a / t, cz), Math.acos(Math.min(1, Math.max(-1, cy))) * 0.1];
};

const ondas = (a: number, r: number) => Math.sin(a * 9 + Math.sin(r * 60) * 1.4) * 0.5 + Math.sin(a * 23 + r * 45) * 0.32 + Math.sin(a * 41 - r * 80) * 0.18;
const bolhas = (p: V3) => Math.sin(p[0] * 210 + Math.sin(p[1] * 170)) * Math.sin(p[1] * 190 + Math.sin(p[2] * 200)) * Math.sin(p[2] * 180 + 1);

/** 0 na testa, 1 da têmpora para trás. */
const dosLados = ([x, , z]: V3) => degrau(0.55, 0.95, Math.atan2(Math.abs(x), z - 0.045));

export function espessura(c: Corte, p: V3, dentro: number): number {
  const [x, y, z] = p;
  const g = Math.atan2(Math.abs(x), z - 0.045);
  const lados = g < 1.4 ? mistura(c.frente, c.lado, degrau(0.35, 1.1, g)) : mistura(c.lado, c.atras, degrau(1.7, 2.7, g));
  const cheio = mistura(mistura(c.nuca, lados, degrau(0.74, 0.79, y)), c.alto, degrau(0.835, 0.895, y));
  const [a, r] = noRedemoinho(p);
  return (cheio * (c.cacho || c.rente || c.puxado ? 1 : mistura(1, 0.7, Math.exp(-(((g - 1) / 0.28) ** 2)))) + c.mecha * (c.cacho ? bolhas(p) : ondas(a, r))) * mistura(c.cacho ? 0 : c.rente || c.puxado ? 0.04 : 0.06, 1, c.cacho ? degrau(0, 1, Math.max(0, Math.min(1, dentro / 0.034)) ** 0.7) : degrau(0, c.puxado ? mistura(0.042, 0.026, dosLados(p)) : c.rente ? 0.034 : 0.026, dentro));
}

export const tintaDoCabelo = (a: Aparencia) => ({ cor: a.corCabelo, cor2: `#${new Color(a.corCabelo).lerp(new Color('#b98f62'), 0.2).getHexString()}`, estampa: 'fios', aspereza: 0.7 }) as const;

/** O curto de homem é de máquina, raspado dos lados; o de mulher é de tesoura, com volume até a raiz. */
export const cortado = (a: Aparencia): 'rente' | 'macio' | null => (a.cabelo !== 'curto' ? null : a.silhueta === 'm' ? 'rente' : 'macio');

export function tecerCabelo(o: Obra, roupa: Casca): void {
  const { t, a, m } = o;
  if (a.cabelo === 'careca' || a.cabelo === 'raspado') return;
  const c = CORTES[cortado(a) === 'macio' ? 'joaozinho' : a.cabelo];
  const corte = cortar(o, `cabelo-${Boolean(c.cacho)}-${Boolean(c.rente)}`, () => ({
    cabe: (p) => p === P.cabeca || p === P.tronco, cortes: [c.rente ? linhaAparada : linhaDoCabelo], fino: c.cacho ? 1 : 0, periodo: c.cacho ? 3 : 4,
    pano: ({ p }) => {
      const [ang, r] = noRedemoinho(p);
      return c.cacho ? ['cachos', (ang / Math.PI / 2) * 3, 0.05 + 0.9 * Math.abs((((r / 0.1) % 2) + 2) % 2 - 1)] : ['fios', (ang / Math.PI / 2) * 4, 0.04 + r * 2.7];
    },
  }));
  const k = o.e.escala;
  t.vestir(tintaDoCabelo(a)).medir('fios');
  const ate = corte.r.ate[0]!;
  const grossa = (i: number) => {
    const { p } = corte.r.mapa[i]!;
    const solto = espessura(c, p, ate[i]!);
    // debaixo do chapéu o cabelo fica amassado, e só volta a armar abaixo da beira
    return (a.chapeu === 'nenhum' ? solto : Math.min(solto, 0.007 + 1.3 * Math.max(0, -acimaDoChapeu(p)))) * k;
  };
  costurar(o, corte, m, {
    extra: grossa,
    // na beirada só alguns fios aparecem
    quanto: (i) => (c.cacho ? 0.74 + 0.26 * degrau(-0.001, 0.004, ate[i]!) : degrau(-0.002, c.puxado ? mistura(0.02, 0.006, dosLados(corte.r.mapa[i]!.p)) : c.rente ? mistura(0.006, 0.012, dosLados(corte.r.mapa[i]!.p)) : mistura(0.007, 0.002, dosLados(corte.r.mapa[i]!.p)), ate[i]!)),
    luz: (i, luz) => (0.55 + 0.45 * luz) * mistura(0.8, 1, degrau(0, 0.02, ate[i]!)),
    beira: 1,
  });
  t.medir('fios');
  if (c.rente && a.chapeu === 'nenhum') tecerMechas(o, corte, m, grossa);
  else if (a.cabelo === 'longo') tecerSolto(o, roupa, a.idade === 'jovem' ? 0.49 : 0.56, 0.017);
  else if (a.cabelo === 'chanel') tecerSolto(o, roupa, 0.7, 0.02);
  else if (a.cabelo === 'rabo' || a.cabelo === 'coque') {
    tecerTemporas(o);
    if (a.cabelo === 'rabo') tecerRabo(o);
    else if (a.chapeu === 'nenhum') tecerCoque(o);
  }
}
