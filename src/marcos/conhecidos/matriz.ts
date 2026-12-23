import { acabamento, misturarCor } from '../../cenario/camadas';
import { CONCRETO, FIBROCIMENTO, GRANITO } from '../../cenario/construcao/paleta';
import { type Ponto, arrumar, volume } from '../../cenario/construcao/paredes';
import { type Telhado, cobertura, duasAguas, platibanda, quatroAguas } from '../../cenario/construcao/telhados';
import { vidroRaso } from '../pecas';
import { arcada, aro, cruz, disco, janelaArco } from './arcos';
import { type Marco, type Obrado, solido } from './marco';
import { nivelAdro } from './praca';

/*
 * Matriz São Pedro Apóstolo, de 1965: nave alta amarelo-ocre com molduras brancas, alpendre de três arcos,
 * braços do cruzeiro com janelão e a torre do relógio atrás do braço norte. Feita olhando fotos de licença livre.
 * Base local: x para a direita de quem olha da praça (sul), z para a praça (oeste), origem no meio da fachada.
 */
const O: Ponto = [176.7, 107];
const D = { dx: -0.0929, dz: 0.99568 };
const mapa = (x: number, z: number): Ponto => [O[0] + x * D.dx - z * D.dz, O[1] + x * D.dz + z * D.dx];

const OCRE = acabamento('reboco', '#dfb765', { sujeira: 0.42 });
const OCRE_CLARO = acabamento('reboco', '#e7c57e', { sujeira: 0.35 });
const BRANCO = acabamento('reboco', '#ebe7db', { sujeira: 0.35 });
const TELHA = acabamento('telha', misturarCor([1, 1, 1], [0.82, 0.6, 0.5], 0.75), { baixo: 'mofo', falha: 0.28 });
const VENEZIANA = acabamento('enrolar', '#d9d4c6', { sujeira: 0.5 });
const ESCURO = acabamento('liso', '#2b2a28', { aspereza: 0.9 });
const PORTA = acabamento('madeira', '#6a4126');

const telhado = (beiral: number, caimento: number): Telhado => ({ telha: TELHA, beirada: BRANCO, forro: BRANCO, caimento, beiral });

const NAVE = 9.75;
const LADO = 13.7;
const BRACO = 17;
const TORRE = { x0: -17, x1: -9.8, z0: -55.7, z1: -48.5, h: 30 };

const CONTORNO: readonly Ponto[] = [mapa(-NAVE, 0), mapa(NAVE, 0), mapa(NAVE, -1), mapa(LADO, -1), mapa(LADO, -35), mapa(BRACO, -35), mapa(BRACO, -48), mapa(NAVE, -48), mapa(NAVE, -62), mapa(-NAVE, -62), mapa(-NAVE, -56), mapa(-BRACO, -56), mapa(-BRACO, -35), mapa(-LADO, -35), mapa(-LADO, -1), mapa(-NAVE, -1)];
const ANEXO: readonly Ponto[] = [[210.65, 73.86], [249.09, 78.44], [247.2, 93.6], [208.6, 89.4]];

export const matriz: Marco = {
  id: 'matriz',
  nome: 'Matriz São Pedro Apóstolo',
  centro: [208, 102],
  raio: 48,
  ocupa: [[[177.95, 93.29], [187.89, 94.24], [208.28, 96.18], [210.65, 73.86], [249.09, 78.44], [242.31, 131.38], [215.69, 128.76], [216.1, 124.58], [198.92, 122.95], [175.35, 120.7]]],
  pisos: [],
  paredes: [CONTORNO, ANEXO],
  erguer,
};

function erguer(o: Obrado): void {
  const { m, chao } = o;
  const y = nivelAdro(chao) + 0.47;
  const base = Math.min(...CONTORNO.map(([a, b]) => chao(a, b)), y) - 1;
  m.com({ solo: y - 0.4, semente: 0.37 }, () => {
    m.em({ x: O[0], z: O[1], dx: D.dx, dz: D.dz }, () => {
      nave(o, y, base);
      cruzeiro(o, y, base);
      naves(o, y, base);
      torre(o, y, base);
      alpendre(o, y);
    });
    anexo(o);
  });
}

function nave(o: Obrado, y: number, base: number): void {
  const { m } = o;
  m.marcar('nave');
  const beira = y + 13;
  for (const z of [0] as const) m.placa(-NAVE, NAVE, base, beira, z, OCRE, { topo: beira + 3 });
  m.caixa(-NAVE, NAVE, base, beira, -62, 0, OCRE, 'edt', { topo: beira });
  duasAguas(m, -NAVE, NAVE, -62, 0, beira, telhado(0.55, 0.34), 'z', OCRE);
  // cunhais e cornijas brancas da fachada
  for (const s of [-1, 1]) m.caixa(s < 0 ? -NAVE - 0.06 : NAVE - 0.5, s < 0 ? -NAVE + 0.5 : NAVE + 0.06, base, beira + 0.1, -0.4, 0.07, BRANCO, 'fed');
  // rosácea
  const yr = y + 11.3;
  disco(m, 0, yr, 0.02, 1.35, null, 22);
  aro(m, 0, yr, 0, 1.35, 1.72, 0.14, BRANCO, 22);
  if (!m.simples) m.com({ classe: 'miudo' }, () => {
    aro(m, 0, yr, 0.02, 0.36, 0.46, 0.07, BRANCO, 12);
    for (let i = 0; i < 8; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      m.tubo([c * 0.44, yr + s * 0.44, 0.05], [c * 1.36, yr + s * 1.36, 0.05], 0.035, BRANCO, 4);
    }
  });
  for (const x of [-4.4, 4.4]) janelaArco(m, x, y + 7.6, 1.05, 3, 0, { cor: BRANCO, moldura: 0.2, grade: [2, 6] });
  cruz(m, 0, y + 16.9, 0.1, 1.9, BRANCO);
  // cinco janelões de cada lado, acima do telhado das naves laterais
  for (let i = 0; i < 5; i++) {
    const z = -10.6 - i * 5.15;
    lado(o, 1, z, () => janelaArco(m, 0, y + 7.3, 1.65, 3.5, 0, { cor: BRANCO, moldura: 0.2, grade: [2, 7] }));
    lado(o, -1, z, () => janelaArco(m, 0, y + 7.3, 1.65, 3.5, 0, { cor: BRANCO, moldura: 0.2, grade: [2, 7] }));
  }
  // capela-mor
  for (const s of [1, -1] as const) if (s > 0) for (const z of [-51.5, -57]) lado(o, s, z, () => janelaArco(m, 0, y + 7.3, 1.5, 3.2, 0, { cor: BRANCO, moldura: 0.2, grade: [2, 6] }));
}

/** Base virada para a lateral da nave (s = 1 sul, -1 norte), com x = 0 na distância z da fachada. */
function lado(o: Obrado, s: 1 | -1, z: number, desenhar: () => void, x = NAVE): void {
  o.m.em({ x: s * x, z, dx: 0, dz: -s }, desenhar);
}

function cruzeiro(o: Obrado, y: number, base: number): void {
  const { m } = o;
  m.marcar('cruzeiro');
  const beira = y + 12.1;
  m.caixa(-BRACO, BRACO, base, beira, -48, -35, OCRE, 'ftde', { topo: beira });
  duasAguas(m, -BRACO, BRACO, -48, -35, beira, telhado(0.5, 0.42), 'x', OCRE);
  for (const s of [1, -1] as const) {
    lado(o, s, -41.5, () => {
      janelaArco(m, 0, y + 3.3, 4.4, 5.6, 0, { cor: BRANCO, moldura: 0.32, sai: 0.16, grade: [5, 9], lados: 14 });
      disco(m, 0, beira + 1.9, 0.02, 0.45, ESCURO, 12);
      aro(m, 0, beira + 1.9, 0, 0.45, 0.62, 0.1, BRANCO, 12);
      for (const x of [-6.5, 6.05]) m.caixa(x, x + 0.45, base, beira + 0.1, -0.3, 0.07, BRANCO, 'fed');
    }, BRACO);
  }
}

function naves(o: Obrado, y: number, base: number): void {
  const { m } = o;
  m.marcar('naves');
  const larg = LADO - NAVE;
  for (const s of [1, -1] as const) {
    // capela da frente, mais alta
    const agua = (z0: number, z1: number, h: number, alto: number) => {
      lado(o, s, z1, () => {
        const l = z1 - z0;
        const [e, d] = s > 0 ? [0, l] : [-l, 0];
        m.placa(e, d, base, h, 0, OCRE, { topo: h });
        const [q0, q1] = [e - (s > 0 ? 0.45 : 0.1), d + (s > 0 ? 0.1 : 0.45)];
        m.face([[q0, h - 0.08, 0.55], [q1, h - 0.08, 0.55], [q1, alto, -larg], [q0, alto, -larg]], TELHA);
        m.placa(q0, q1, h - 0.26, h - 0.06, 0.55, BRANCO);
        m.com({ luz: 0.6 }, () => m.piso(q0, q1, h - 0.26, -0.02, 0.55, BRANCO, true));
      }, LADO);
      // empenas dos dois topos
      const [a, b] = [s * NAVE, s * LADO];
      const frente = [[a, base, z1], [b, base, z1], [b, h, z1], [a, alto - 0.05, z1]] as [number, number, number][];
      m.face(s > 0 ? frente : frente.reverse(), OCRE, { topo: alto });
      const atras = [[b, base, z0], [a, base, z0], [a, alto - 0.05, z0], [b, h, z0]] as [number, number, number][];
      m.face(s > 0 ? atras : atras.reverse(), OCRE, { topo: alto });
    };
    agua(-8.5, -1, y + 7.4, y + 9.1);
    agua(-35, -8.5, y + 4.3, y + 6.3);
    janelaArco(m, s * (NAVE + larg / 2), y + 2.4, 0.8, 2.6, -1, { cor: BRANCO, moldura: 0.16, grade: [2, 5] });
    lado(o, s, 0, () => {
      const q = (z: number) => (s > 0 ? -z : z);
      for (const z of [-3.1, -4.75, -6.4]) janelaArco(m, q(z), y + 2.2, 1.05, 3.4, 0, { cor: BRANCO, moldura: 0.17, grade: [2, 6] });
      for (let i = 0; i < 5; i++) {
        const z = -11 - i * 5.15;
        if (i === 2) {
          janelaArco(m, q(z), y - 0.05, 1.7, 2.1, 0, { cor: BRANCO, moldura: 0.22, miolo: PORTA, peitoril: false });
          m.caixa(q(z) - 1.3, q(z) + 1.3, base, y - 0.08, 0, 0.9, CONCRETO, 'fedc');
        } else for (const d of [-0.75, 0.75]) janelaArco(m, q(z) + d, y + 1.35, 0.8, 1.3, 0, { cor: BRANCO, moldura: 0.13, grade: [2, 3], lados: 6 });
      }
    }, LADO);
  }
}

function torre(o: Obrado, y: number, base: number): void {
  const { m } = o;
  const { x0, x1, z0, z1, h } = TORRE;
  const topo = y + h;
  const [cx, cz, meia] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2];
  m.marcar('torre');
  m.com({ luz: 1 }, () => m.caixa(x0, x1, base, topo, z0, z1, OCRE, 'ftde', { topo }));
  for (const [i, q] of [{ x: cx, z: z1, dx: 1, dz: 0 }, { x: x1, z: cz, dx: 0, dz: -1 }, { x: cx, z: z0, dx: -1, dz: 0 }, { x: x0, z: cz, dx: 0, dz: 1 }].entries()) {
    m.em(q, () => {
      // três sineiras no alto, o relógio e as fileiras de janelinhas
      for (const x of [-1.9, 0, 1.9]) janelaArco(m, x, topo - 5.7, 1.15, 3.3, 0, { cor: BRANCO, moldura: 0.17, miolo: VENEZIANA, lados: 7 });
      const yr = topo - 8.2;
      m.com({ classe: 'grosso' }, () => {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const [c, s] = [Math.sin(a), Math.cos(a)];
          const g = k % 3 ? 0.055 : 0.09;
          m.face([[c * 1.15 + s * g, yr + s * 1.15 - c * g, 0.03], [c * 1.45 + s * g, yr + s * 1.45 - c * g, 0.03], [c * 1.45 - s * g, yr + s * 1.45 + c * g, 0.03], [c * 1.15 - s * g, yr + s * 1.15 + c * g, 0.03]], ESCURO);
          m.face([[c * 1.15 - s * g, yr + s * 1.15 + c * g, 0.03], [c * 1.45 - s * g, yr + s * 1.45 + c * g, 0.03], [c * 1.45 + s * g, yr + s * 1.45 - c * g, 0.03], [c * 1.15 + s * g, yr + s * 1.15 - c * g, 0.03]], ESCURO);
        }
        // dez e dez
        for (const [a, l, g] of [[-1.05, 0.75, 0.07], [1.05, 1.08, 0.05]] as const) {
          const [c, s] = [Math.sin(a), Math.cos(a)];
          m.face([[-s * g, yr + c * g, 0.05], [s * g, yr - c * g, 0.05], [c * l + s * g * 0.5, yr + s * l - c * g * 0.5, 0.05], [c * l - s * g * 0.5, yr + s * l + c * g * 0.5, 0.05]], ESCURO);
        }
      });
      // a face encostada na igreja só aparece acima do telhado dela
      for (const [k, h0] of [15.6, 11.2, 6.8].entries()) if (!(i === 0 && k > 0)) for (const x of [-1.6, 0, 1.6]) janelaArco(m, x, y + h0, 0.72, 1.35, 0, { cor: BRANCO, moldura: 0.12, lados: 5, grade: [2, 3] });
      for (const s of [-1, 1]) m.caixa(s < 0 ? -meia - 0.05 : meia - 0.42, s < 0 ? -meia + 0.42 : meia + 0.05, base, topo, -0.2, 0.06, OCRE_CLARO, 'fed');
      m.caixa(-meia - 0.1, meia + 0.1, topo - 6.35, topo - 6.1, 0, 0.14, BRANCO, 'fcb');
      m.caixa(-meia - 0.1, meia + 0.1, topo - 0.35, topo, 0, 0.18, BRANCO, 'fcb');
    });
  }
  const cume = quatroAguas(m, [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], topo, telhado(0.5, 0.42));
  m.caixa(cx - 0.42, cx + 0.42, cume - 0.4, cume + 0.75, cz - 0.42, cz + 0.42, BRANCO, 'ftdec');
  // a cruz abre os braços para a praça
  cruz(m, cx, cume + 0.75, cz, 4.8, BRANCO);
}

function alpendre(o: Obrado, y: number): void {
  const { m } = o;
  m.marcar('alpendre');
  const [w, f, h] = [7.5, 5.5, 4.6];
  const beira = y + h;
  const vaos = [-4.75, 0, 4.75].map((x) => ({ x, l: x ? 3.1 : 3.5, reta: x ? 2.1 : 2.2 }));
  arcada(m, -w, w, y - 0.02, beira, f, 0.5, vaos, OCRE_CLARO);
  // molduras brancas dos arcos
  if (!m.simples) for (const v of vaos) {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const no = (k: number, R: number): readonly [number, number] => [v.x + R * Math.cos((k / n) * Math.PI), y + v.reta + R * Math.sin((k / n) * Math.PI)];
      const [a, b, c, d] = [no(i, v.l / 2), no(i, v.l / 2 + 0.24), no(i + 1, v.l / 2 + 0.24), no(i + 1, v.l / 2)];
      m.face([[a[0], a[1], f + 0.06], [b[0], b[1], f + 0.06], [c[0], c[1], f + 0.06], [d[0], d[1], f + 0.06]], BRANCO);
    }
    for (const s of [-1, 1]) m.caixa(v.x + s * (v.l / 2 + 0.12) - 0.12, v.x + s * (v.l / 2 + 0.12) + 0.12, y, y + v.reta, f, f + 0.06, BRANCO, 'fed');
  }
  for (const s of [-1, 1] as const) m.em({ x: s * w, z: s > 0 ? f : 0, dx: 0, dz: -s }, () => arcada(m, 0, f, y - 0.02, beira, 0, 0.5, [{ x: f / 2, l: 3, reta: 2.1 }], OCRE_CLARO, 8));
  duasAguas(m, -w, w, 0, f, beira, telhado(0.5, 0.33), 'z', OCRE_CLARO);
  m.com({ luz: 0.45 }, () => m.piso(-w, w, beira - 0.02, 0, f, BRANCO, true));
  // piso, degraus e portas de madeira
  m.caixa(-w - 0.4, w + 0.4, y - 1.6, y - 0.02, 0, f + 0.5, GRANITO, 'fedc');
  for (let i = 1; i < 4; i++) m.caixa(-w - 0.4 - i * 0.34, w + 0.4 + i * 0.34, y - 1.6, y - 0.02 - i * 0.15, 0, f + 0.5 + i * 0.34, GRANITO, 'fedc');
  solido(o, -w - 0.4, w + 0.4, y - 1.6, y, 0, f + 0.5);
  for (const v of vaos) {
    const l = v.x ? 2.1 : 2.8;
    janelaArco(m, v.x, y, l, 2.3, 0.02, { cor: BRANCO, moldura: 0.2, miolo: PORTA, peitoril: false });
    if (!m.simples) m.com({ classe: 'miudo' }, () => {
      m.caixa(v.x - 0.02, v.x + 0.02, y, y + 2.3 + l / 2, 0.03, 0.05, ESCURO, 'f');
      for (const s of [-1, 1]) for (const [a, b] of [[0.3, 1.1], [1.3, 2.2]] as const) m.caixa(v.x + s * l * 0.25 - l * 0.17, v.x + s * l * 0.25 + l * 0.17, y + a, y + b, 0.03, 0.07, PORTA, 'fedcb');
    });
  }
  // São Pedro na ponta do telhado
  const ys = beira + 0.15 + (w + 0.5) * 0.33;
  m.caixa(-0.45, 0.45, ys - 0.5, ys + 0.45, f - 0.65, f + 0.15, BRANCO, 'ftdec');
  santo(o, 0, ys + 0.45, f - 0.25);
}

/** Imagem de pedra clara: túnica, manto, barba e a chave na mão. */
function santo(o: Obrado, x: number, y: number, z: number): void {
  const { m } = o;
  const pedra = acabamento('concreto', '#e4dfd2', { sujeira: 0.6 });
  const n = m.simples ? 5 : 9;
  m.tubo([x, y, z], [x, y + 1.15, z], 0.32, pedra, n, 0.2);
  m.tubo([x, y + 1.15, z], [x, y + 1.42, z], 0.25, pedra, n, 0.1, true);
  m.tubo([x, y + 1.4, z], [x, y + 1.72, z + 0.02], 0.115, pedra, n, 0.1, true);
  if (m.simples) return;
  m.tubo([x, y + 1.44, z + 0.07], [x, y + 1.32, z + 0.13], 0.08, pedra, 6, 0.03, true);
  m.tubo([x - 0.24, y + 1.32, z], [x - 0.3, y + 1.0, z + 0.2], 0.075, pedra, 6);
  m.tubo([x - 0.3, y + 1.0, z + 0.2], [x - 0.1, y + 1.1, z + 0.32], 0.065, pedra, 6);
  m.tubo([x + 0.24, y + 1.32, z], [x + 0.33, y + 1.55, z + 0.18], 0.07, pedra, 6);
  m.tubo([x - 0.12, y + 0.85, z + 0.34], [x - 0.12, y + 1.35, z + 0.34], 0.025, pedra, 5);
}

function anexo(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('anexo');
  const c = arrumar(ANEXO);
  const y = Math.max(...c.map(([a, b]) => chao(a, b))) + 0.2;
  const base = Math.min(...c.map(([a, b]) => chao(a, b))) - 0.6;
  const topo = y + 6.4;
  volume(m, c, base, topo + 0.6, OCRE_CLARO, () => [], topo + 0.6);
  c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => {
    const n = Math.max(1, Math.round(l / 3.4));
    for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) { const x = (l * (j + 0.5)) / n; vidroRaso(m, x - 0.8, x + 0.8, y + 1 + k * 3.1, y + 2.3 + k * 3.1, BRANCO); }
    m.caixa(0, l, y + 3.0, y + 3.2, 0, 0.06, BRANCO, 'fcb');
  }));
  platibanda(m, c, topo, 0.6, OCRE_CLARO, BRANCO);
  cobertura(m, c, topo + 0.1, FIBROCIMENTO, 0.03);
}
