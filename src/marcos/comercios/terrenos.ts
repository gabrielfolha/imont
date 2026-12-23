import { type Acabamento, acabamento, cor } from '../../cenario/camadas';
import { grade, portao, vidro } from '../../cenario/construcao/aberturas';
import { CIMENTO_VELHO, CONCRETO, FIBROCIMENTO, TIJOLO, ZINCO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { letreiroDe, recorteIcone } from '../letras';
import { type Icone, NOMES } from '../nomes';
import { marcarPorta, reboco } from '../obra';
import { ACM, ALUMINIO, AMARELO, BRANCO, type Obra, PRETO, TINTA_BRANCA, anotarSolido, escrever, faixa, legivel, luminaria, noChao, piso, retanguloDentro, rumoDe } from '../pecas';

/*
 * O que se faz num terreno sem prédio no meio do comércio: estacionamento pago, em que se entra e se manobra,
 * e muro pintado com outdoor por cima. Os dois são abertos: na física valem só os sólidos.
 */

const E = 0.15;
const FERRO = acabamento('liso', '#4a4f52', { aspereza: 0.6, metal: true, sujeira: 0.4 });

/** Muro que acompanha a ladeira em degraus. `escrever` recebe a face de dentro ou de fora já pronta, com o chão mais alto e o topo mais baixo. */
function muro(o: Obra, a: Ponto, b: Ponto, alto: number, k: Acabamento, noMuro?: (l: number, y0: number, y1: number) => void, deDentro = false): void {
  const { m } = o;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 0.4) return;
  const n = Math.max(1, Math.round(l / 3.2));
  const chao = (s: number) => o.chao(a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l);
  m.entre(a, b, () => {
    let [piso1, topo0] = [-Infinity, Infinity];
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [(l * i) / n, (l * (i + 1)) / n];
      const [y0, y1] = [Math.min(chao(s0), chao(s1)), Math.max(chao(s0), chao(s1))];
      const topo = y1 + alto;
      [piso1, topo0] = [Math.max(piso1, y1), Math.min(topo0, topo)];
      m.com({ solo: y0 }, () => m.caixa(s0, s1, y0 - 0.5, topo, -E, 0, k, 'fted', { topo }));
      m.caixa(s0 - 0.03, s1 + 0.03, topo, topo + 0.05, -E - 0.04, 0.04, CONCRETO, m.simples ? 'c' : 'ftedcb');
      anotarSolido(o, s0, s1, y0 - 0.5, topo, -E, 0);
    }
    if (noMuro) m.em(deDentro ? { x: l, z: -E, dx: -1, dz: 0 } : { x: 0, z: 0, dx: 1, dz: 0 }, () => noMuro(l, piso1, topo0));
  });
}

/** Os lados e o fundo do lote. `noFundo` escreve por dentro, na parede que se vê da rua. */
function cercar(o: Obra, alto: number, k: Acabamento, noFundo?: (l: number, y0: number, y1: number) => void): void {
  const { contorno: c } = o;
  const lados = c.map((a, i) => [a, c[(i + 1) % c.length]!] as const).slice(1);
  const fundo = lados.reduce((p, q) => (q[0][1] + q[1][1] < p[0][1] + p[1][1] ? q : p));
  for (const q of lados) muro(o, q[0], q[1], alto, k, q === fundo ? noFundo : undefined, true);
}

const MARCAS = [['#1f4f9a', '#ffffff', '#f2c22e'], ['#f2c022', '#1d1f22', '#1d1f22'], ['#c8321f', '#ffffff', '#ffe36a'], ['#1f6a3f', '#ffffff', '#f2c22e'], ['#2b2d31', '#f2c022', '#ffffff']] as const;
const PISOS: readonly Acabamento[] = [
  acabamento('cimentadoVelho', '#c9c6bd', { sujeira: 0.7, baixo: 'terra', falha: 0.25 }),
  acabamento('asfaltoVelho', '#ffffff', { baixo: 'asfalto', falha: 0.12 }),
  acabamento('bloquete', '#c4bfb6', { sujeira: 0.6, baixo: 'terra', falha: 0.12 }),
];
const GUARITA = 1.6;

/** Estacionamento pago: portão aberto com cancela erguida, guarita, vagas no fundo do lote e, às vezes, telhado em cima delas. */
export function estacionamento(o: Obra): void {
  const { m, r, contorno } = o;
  o.feito.fechado = false;
  const [x0, x1, z0, z1] = retanguloDentro(contorno);
  const [W, D] = [x1 - x0, z1 - z0];
  const [fundo, letra, detalhe] = escolher(r, MARCAS);
  const chaoDele = escolher(r, PISOS);
  const casa = chance(r, 0.35) ? TIJOLO : reboco(escolher(r, ['#d8d4c8', '#cfd3d1', '#d9cda9', '#b9c4c9']), 0.75, 0.25);
  const alto = entre(r, 2, 2.5);
  const comGuarita = W > 7.6;
  const vao = Math.min(4.4, W - (comGuarita ? GUARITA + 0.9 : 0.8));
  const virado = chance(r, 0.5);
  // tudo é pensado com a entrada na ponta esquerda; `vx` espelha
  const vx = (x: number) => (virado ? x1 - x : x0 + x);
  const par = (a: number, b: number): [number, number] => (virado ? [vx(b), vx(a)] : [vx(a), vx(b)]);
  const g0 = comGuarita ? GUARITA + 0.55 : 0.4;
  const [p0, p1] = par(g0, g0 + vao);
  m.marcar('estacionamento');
  piso(o, x0 + 0.05, x1 - 0.05, z0 + 0.05, z1, chaoDele);
  cercar(o, alto, casa, D > 5 ? (l, y0, y1) => {
    if (l < 4 || y1 - y0 < 1) return;
    escrever(o, escolher(r, ['DÊ RÉ ATÉ ENCOSTAR', 'DEIXE A CHAVE', 'SÓ MAIS UM POUQUINHO'] as const), 0.6, l - 0.6, y1 - 0.85, y1 - 0.4, 0.012, legivel(casa, fundo));
  } : undefined);

  // frente: grade em cima da mureta, muro com o nome pintado, ou corrente
  const estilo = escolher(r, ['grade', 'grade', 'muro', 'corrente'] as const);
  const pintura = ACM(fundo, 0.45);
  const trecho = (a: number, b: number) => {
    if (b - a < 0.5) return;
    if (estilo === 'corrente') return corrente(o, a, b, z1 - 0.12, detalhe);
    if (estilo === 'muro') {
      return muro(o, [a, z1 - 0.02], [b, z1 - 0.02], 1.7, reboco(fundo, 0.5, 0.12), (l, y0, y1) => {
        if (l > 3 && y1 - y0 > 0.8) escrever(o, 'ESTACIONAMENTO', 0.3, l - 0.3, y0 + 0.45, Math.min(y1 - 0.3, y0 + 1.35), 0.012, letra, { icone: 'carro', corIcone: detalhe });
      });
    }
    muro(o, [a, z1 - 0.02], [b, z1 - 0.02], 0.55, reboco(fundo, 0.55, 0.15));
    const n = Math.max(1, Math.round((b - a) / 3.2));
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
      const y = Math.max(o.chao(s0, z1), o.chao(s1, z1)) + 0.6;
      grade(m, s0, s1, y, y + 1.25, z1 - 0.08, pintura, 0.15);
      anotarSolido(o, s0, s1, y - 0.05, y + 1.25, z1 - 0.1, z1 - 0.06);
      m.com({ classe: 'miudo' }, () => m.caixa(s1 - 0.05, s1 + 0.05, y - 0.05, y + 1.35, z1 - 0.15, z1 - 0.05, pintura, 'ftedc'));
    }
  };
  const [e0, e1] = [Math.max(contorno[0]![0], x0), Math.min(contorno[1]![0], x1)];
  trecho(e0 + 0.05, p0 - 0.1);
  trecho(p1 + 0.1, e1 - 0.05);

  portico(o, p0, p1, z1 - 0.12, fundo, letra, detalhe);
  if (comGuarita && D > 4) {
    const [a, b] = par(0.3, 0.3 + GUARITA);
    guarita(o, a, b, z1 - 0.55, fundo, letra);
    cancela(o, vx(g0 + 0.28), z1 - 1.1, virado ? -1 : 1, vao - 0.9);
  }
  marcarPorta(o, (p0 + p1) / 2, z1 + 0.8);

  const vagas = { n: 0 };
  const coberta = chance(r, 0.45);
  if (D > 8.2) fila(o, x0 + 0.25, x1 - 0.25, z0 + 0.2, false, vagas);
  if (D > 8.2 && coberta) telheiro(o, x0 + 0.25, x1 - 0.25, z0 + 0.2, detalhe);
  // no lote fundo cabe outra fila, de costas para a rua
  if (D > 16.4) fila(o, ...par(g0 + vao + 0.4, W - 0.25), z1 - 0.35, true, vagas);
  if (!coberta && D > 5) {
    const [px, pz] = [vx(W - 0.35), z0 + 0.35];
    const y = o.chao(px, pz);
    m.tubo([px, y - 0.2, pz], [px, y + 5.4, pz], 0.06, CONCRETO, 6, 0.045);
    anotarSolido(o, px - 0.06, px + 0.06, y - 0.2, y + 5.4, pz - 0.06, pz + 0.06);
    m.com({ classe: 'miudo' }, () => m.tubo([px, y + 5.2, pz], [px + (virado ? 0.9 : -0.9), y + 5.4, pz + 0.5], 0.025, ALUMINIO, 5));
    luminaria(o, px + (virado ? 0.95 : -0.95), y + 5.38, pz + 0.53, 0.34);
  }
}

/** Fila de vagas em pé, numeradas, com batente. `daRua`: o fundo da vaga é o muro da frente. */
function fila(o: Obra, a: number, b: number, z: number, daRua: boolean, conta: { n: number }): void {
  const { m } = o;
  const s = daRua ? -1 : 1;
  const k = Math.floor((b - a) / 2.4);
  if (k < 1) return;
  const l = Math.min(2.75, (b - a) / k);
  const e = (a + b - l * k) / 2;
  for (let i = 0; i <= k; i++) faixa(o, e + l * i, z, e + l * i, z + s * 5, 0.1, TINTA_BRANCA);
  for (let i = 0; i < k; i++) {
    const x = e + l * (i + 0.5);
    const reservada = conta.n === 0;
    const y = o.chao(x, z + s * 0.5);
    const [b0, b1] = [z + s * 0.42, z + s * 0.56];
    m.caixa(x - 0.8, x + 0.8, y - 0.05, y + 0.11, Math.min(b0, b1), Math.max(b0, b1), reservada ? acabamento('liso', '#2c62a0', { aspereza: 0.8, sujeira: 0.4 }) : AMARELO, 'ftedc');
    if (reservada) noChao(o, 'cadeirante', x, z + s * 3.1, 1.3, '#dfe6ee');
    else if (conta.n < 8) numero(o, String(conta.n + 1), x, z + s * 4.2, 0.75, s);
    const [mx, mz] = m.noMapa(x, z + s * 2.5);
    o.feito.vagas.push({ x: mx, y: o.chao(x, z + s * 2.5), z: mz, rumo: rumoDe(m, 0, -s), largura: l, comprimento: 5, reservada });
    conta.n++;
  }
}

/** Número pintado no chão, lido por quem entra na vaga. */
function numero(o: Obra, texto: string, x: number, z: number, h: number, s: number): void {
  const t = letreiroDe(texto).pedacos[0]!.r;
  const [mx, mz] = [(h * t.razao) / 2, h / 2];
  const p = (a: number, b: number): P3 => [x + a * s, o.chao(x + a * s, z + b * s) + 0.028, z + b * s];
  o.x.letraEm(o.m, t, [p(-mx, mz), p(mx, mz), p(mx, -mz), p(-mx, -mz)], cor('#d9d5c8'));
}

/** Telha em cima das vagas do fundo, em lances que descem a ladeira. */
function telheiro(o: Obra, a: number, b: number, z: number, tom: string): void {
  const { m, r } = o;
  const n = Math.max(1, Math.round((b - a) / 5.2));
  const telha = chance(r, 0.5) ? FIBROCIMENTO : { ...ZINCO, camada: 'fibrocimento' as const };
  const [f, t] = [z + 4.75, z + 0.1];
  const lances = Array.from({ length: n }, (_, i) => {
    const [s0, s1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
    return { s0, s1, y: Math.max(o.chao(s0, f), o.chao(s1, f), o.chao(s0, t), o.chao(s1, t)) + 2.45 };
  });
  for (const { s0, s1, y } of lances) {
    const [q0, q1] = [s0 - 0.12, s1 + 0.12];
    const no = (x: number, zz: number, sobe = 0): P3 => [x, y + sobe + ((f - zz) / (f - t)) * 0.45, zz];
    m.face([no(q0, f + 0.35), no(q1, f + 0.35), no(q1, t), no(q0, t)], telha, { girar: true });
    m.com({ luz: m.luz * 0.55 }, () => m.face([no(q1, f + 0.35, -0.03), no(q0, f + 0.35, -0.03), no(q0, t, -0.03), no(q1, t, -0.03)], telha, { girar: true }));
    m.caixa(q0, q1, y - 0.2, y + 0.02, f + 0.3, f + 0.36, ACM(tom, 0.35), 'ftedb');
    m.com({ classe: 'miudo' }, () => { for (const zz of [t + 0.3, (f + t) / 2, f]) m.caixa(q0, q1, no(0, zz)[1] - 0.13, no(0, zz)[1] - 0.04, zz - 0.03, zz + 0.03, FERRO, 'ftb'); });
  }
  lances.concat({ s0: b, s1: b, y: lances[n - 1]!.y }).forEach(({ s0: x, y }, i) => {
    const topo = Math.min(y, lances[Math.max(0, i - 1)]!.y);
    for (const [zz, h] of [[f, topo - 0.03], [t + 0.12, topo + 0.38]] as const) {
      const p = o.chao(x, zz);
      m.caixa(x - 0.05, x + 0.05, p - 0.2, h, zz - 0.05, zz + 0.05, FERRO, 'fted');
      if (zz === f) {
        m.com({ classe: 'miudo' }, () => m.caixa(x - 0.14, x + 0.14, p - 0.1, p + 0.45, zz - 0.14, zz + 0.14, AMARELO, 'ftedc'));
        anotarSolido(o, x - 0.14, x + 0.14, p - 0.2, h, zz - 0.14, zz + 0.14);
      } else anotarSolido(o, x - 0.05, x + 0.05, p - 0.2, h, zz - 0.05, zz + 0.05);
    }
  });
}

/** Placa por cima da entrada, em dois postes. */
function portico(o: Obra, a: number, b: number, z: number, fundo: string, letra: string, detalhe: string): void {
  const { m } = o;
  const y = Math.max(o.chao(a, z), o.chao(b, z)) + 3;
  const [e, d] = [a - 0.12, b + 0.12];
  for (const x of [e, d]) {
    const p = o.chao(x, z);
    m.caixa(x - 0.08, x + 0.08, p - 0.3, y + 1.3, z - 0.08, z + 0.08, ACM(detalhe, 0.35), 'ftedc');
    m.com({ classe: 'miudo' }, () => { for (let i = 0; i < 3; i++) m.caixa(x - 0.085, x + 0.085, p + 0.2 + i * 0.4, p + 0.4 + i * 0.4, z - 0.085, z + 0.085, i % 2 ? PRETO : AMARELO, 'fted'); });
    anotarSolido(o, x - 0.1, x + 0.1, p - 0.3, y, z - 0.1, z + 0.1);
  }
  m.caixa(e + 0.08, d - 0.08, y, y + 1.2, z - 0.07, z + 0.07, ACM(fundo), 'ftcb', { topo: y + 1.2 });
  m.com({ classe: 'miudo' }, () => m.placa(e + 0.08, d - 0.08, y + 0.5, y + 0.54, z + 0.074, ACM(detalhe)));
  for (const s of [1, -1]) {
    m.em({ x: (e + d) / 2, z, dx: s, dz: 0 }, () => {
      const w = (d - e) / 2 - 0.2;
      escrever(o, 'ESTACIONAMENTO', -w, w, y + 0.6, y + 1.12, 0.08, letra, { brilho: 0.7 });
      escrever(o, o.nome, -w, w, y + 0.1, y + 0.44, 0.08, detalhe === '#1d1f22' ? letra : detalhe, { brilho: 0.7 });
    });
  }
  luminaria(o, (e + d) / 2, y - 0.01, z, 0.12);
}

function guarita(o: Obra, a: number, b: number, z: number, fundo: string, letra: string): void {
  const { m, r } = o;
  const f = z - GUARITA;
  const cantos = [o.chao(a, z), o.chao(b, z), o.chao(a, f), o.chao(b, f)];
  const [y, baixo] = [Math.max(...cantos) + 0.1, Math.min(...cantos) - 0.4];
  const corpo = ACM(fundo, 0.35);
  m.caixa(a - 0.08, b + 0.08, baixo, y, f - 0.08, z + 0.08, CONCRETO, 'ftedc');
  m.caixa(a, b, y, y + 1, f, z, corpo, 'ftedc', { topo: y + 2.3 });
  m.caixa(a, b, y + 2.02, y + 2.3, f, z, corpo, 'fted', { topo: y + 2.3 });
  for (const [px, pz] of [[a, z], [b, z], [a, f], [b, f]] as const) m.caixa(px === a ? a : b - 0.1, px === a ? a + 0.1 : b, y + 1, y + 2.02, pz === z ? z - 0.1 : f, pz === z ? z : f + 0.1, BRANCO, 'fted');
  m.caixa(a - 0.25, b + 0.25, y + 2.3, y + 2.42, f - 0.25, z + 0.3, BRANCO, 'ftedcb');
  // vidro nos quatro lados, com a cortina do vigia
  const [mx, mz, w] = [(a + b) / 2, (z + f) / 2, GUARITA / 2];
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) m.em({ x: mx, z: mz, dx, dz }, () => vidro(m, -w + 0.1, w - 0.1, y + 1, y + 2.02, w - 0.05, r, 0.25));
  m.em({ x: 0, z: 0, dx: 1, dz: 0 }, () => escrever(o, '1ª HORA 8,00', a + 0.08, b - 0.08, y + 0.3, y + 0.75, z + 0.012, letra));
  luminaria(o, mx, y + 2.29, z + 0.15, 0.16);
  anotarSolido(o, a - 0.08, b + 0.08, baixo, y, f - 0.08, z + 0.08);
  anotarSolido(o, a, b, y, y + 2.3, f, z);
}

/** Cancela erguida: caixa do motor e a haste zebrada quase em pé. */
function cancela(o: Obra, x: number, z: number, s: number, l: number): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.caixa(x - 0.15, x + 0.15, y - 0.1, y + 1.02, z - 0.13, z + 0.13, AMARELO, 'ftedc');
  anotarSolido(o, x - 0.15, x + 0.15, y - 0.1, y + 1.02, z - 0.13, z + 0.13);
  const vermelho = ACM('#c2281e');
  m.com({ classe: 'miudo' }, () => {
    const c = Math.min(3.4, l);
    const no = (t: number): P3 => [x + s * Math.sin(0.12) * c * t, y + 0.9 + Math.cos(0.12) * c * t, z + 0.17];
    for (let i = 0; i < 7; i++) m.tubo(no(i / 7), no((i + 1) / 7), 0.04, i % 2 ? BRANCO : vermelho, 4);
  });
}

/** Postes baixos ligados por corrente. */
function corrente(o: Obra, a: number, b: number, z: number, tom: string): void {
  const { m } = o;
  const n = Math.max(1, Math.round((b - a) / 1.9));
  const no = (i: number): P3 => {
    const x = a + ((b - a) * i) / n;
    return [x, o.chao(x, z), z];
  };
  for (let i = 0; i <= n; i++) {
    const [x, y] = no(i);
    m.tubo([x, y - 0.1, z], [x, y + 0.85, z], 0.055, ACM(tom, 0.4), 6, 0.055, true);
    anotarSolido(o, x - 0.06, x + 0.06, y - 0.1, y + 0.85, z - 0.06, z + 0.06);
    if (!i) continue;
    // a barriga da corrente entre este poste e o de antes
    const [ax, ay] = no(i - 1);
    anotarSolido(o, ax, x, Math.min(ay, y) + 0.5, Math.max(ay, y) + 0.8, z - 0.02, z + 0.02);
  }
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i < n; i++) {
      const [p, q] = [no(i), no(i + 1)];
      const c = (t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 0.78 - Math.sin(Math.PI * t) * 0.24, z];
      for (let k = 0; k < 5; k++) m.tubo(c(k / 5), c((k + 1) / 5), 0.018, k % 2 ? BRANCO : AMARELO, 4);
    }
  });
}

const PROPAGANDAS: readonly (readonly [readonly string[], Icone, string, string, string])[] = [
  [NOMES.mercado, 'carrinho', '#c8321f', '#ffffff', '#ffe36a'], [NOMES.moveis, 'sofa', '#1f4f9a', '#ffffff', '#f2c22e'], [NOMES.farmacia, 'cruz', '#f1efe6', '#1d7a4f', '#c8321f'],
  [NOMES.padaria, 'pao', '#f0b53a', '#5a2a18', '#8a1f14'], [NOMES.celulares, 'celular', '#26282c', '#ffffff', '#f2c22e'], [NOMES.materiais, 'martelo', '#e2711d', '#ffffff', '#1d1f22'],
  [NOMES.academia, 'halter', '#1d1f22', '#d6f02e', '#ffffff'], [NOMES.otica, 'oculos', '#dfe7ea', '#1f3f6a', '#c8321f'], [NOMES.petshop, 'pata', '#2f8f8a', '#ffffff', '#ffe36a'],
];
const RECADOS = ['VOCÊ PASSOU DA ENTRADA', 'VIRE NA PRÓXIMA', 'LOGO ALI NA FRENTE'] as const;

/** Terreno murado com propaganda: o muro pintado à mão e, no lote largo, o outdoor em cima. */
export function outdoor(o: Obra): void {
  const { m, r, contorno, L } = o;
  o.feito.fechado = false;
  const [, icone, fundo, letra, detalhe] = PROPAGANDAS.find(([nomes]) => nomes.includes(o.nome)) ?? PROPAGANDAS[0]!;
  const alto = entre(r, 2.1, 2.6);
  const cru = escolher(r, [TIJOLO, CIMENTO_VELHO, reboco('#c9c4b6', 0.8, 0.3)]);
  m.marcar('muro');
  // o portão de chapa fica numa ponta e a pintura toma o resto
  const vao = L > 8 ? 3 : 0;
  const naEsquerda = chance(r, 0.5);
  const [a, b] = naEsquerda ? [vao, L] : [0, L - vao];
  const base = reboco(chance(r, 0.5) ? fundo : '#dedacd', 0.65, 0.22);
  const tinta = legivel(base, letra, detalhe, fundo);
  const aluga = chance(r, 0.2);
  muro(o, [a, 0], [b, 0], alto, base, (l, y0, y1) => {
    if (l < 3 || y1 - y0 < 0.9) return;
    const h = Math.min(y1 - y0 - 0.5, 1.25);
    if (aluga) escrever(o, 'ALUGA-SE', 0.4, l - 0.4, (y0 + y1 - h) / 2, (y0 + y1 + h) / 2, 0.012, tinta);
    else escrever(o, o.nome, 0.4, l - 0.4, (y0 + y1 - h) / 2, (y0 + y1 + h) / 2, 0.012, tinta, { icone });
  });
  if (vao) {
    const [p0, p1] = naEsquerda ? [0, vao] : [L - vao, L];
    const y = Math.max(o.chao(p0), o.chao(p1));
    const ferro = acabamento('liso', escolher(r, ['#5b6468', '#6b4a3a', '#2f5a48']), { aspereza: 0.7, sujeira: 0.7 });
    const pe = Math.min(o.chao(p0), o.chao(p1)) - 0.3;
    if (m.simples) m.placa(p0, p1, pe, y + 2.2, -0.05, ferro, { topo: y + 2.2 });
    else {
      portao(m, p0 + 0.1, p1 - 0.1, y + 0.04, y + 2.2, -0.03, 'chapa', ferro);
      m.caixa(p0, p1, pe, y + 0.06, -E, 0, CONCRETO, 'fc');
      for (const x of [p0, p1 - 0.12]) m.caixa(x, x + 0.12, pe, y + 2.3, -E, 0.02, CONCRETO, 'ftedc');
    }
    anotarSolido(o, p0, p1, pe, y + 2.2, -E, 0);
  }
  cercar(o, alto, cru);
  marcarPorta(o, L / 2, 0.8);
  const [x0, x1, z0, z1] = retanguloDentro(contorno);
  if (x1 - x0 > 8.5 && z1 - z0 > 4) painelAlto(o, (x0 + x1) / 2, z1 - 1.3, Math.min(9, x1 - x0 - 1), alto + 0.7);
}

/** Outdoor de verdade: estrutura de cantoneira, moldura, passarela do colador e refletores. */
function painelAlto(o: Obra, x: number, z: number, l: number, pe: number): void {
  const { m, r } = o;
  const [nomes, icone, fundo, letra, detalhe] = escolher(r, PROPAGANDAS);
  const h = l / 3;
  const chao = Math.max(o.chao(x - l / 2, z), o.chao(x + l / 2, z));
  const y = chao + pe;
  const [a, b] = [x - l / 2, x + l / 2];
  m.marcar('outdoor');
  m.caixa(a, b, y, y + h, z - 0.08, z, ACM(fundo, 0.25), 'fted', { topo: y + h });
  const n = Math.max(2, Math.round(l / 2.6));
  for (let i = 0; i <= n; i++) {
    const p = a + 0.3 + ((l - 0.6) * i) / n;
    const c = o.chao(p, z - 0.2);
    m.caixa(p - 0.06, p + 0.06, c - 0.3, y + h - 0.1, z - 0.24, z - 0.1, FERRO, 'fted');
    // escora por trás
    m.com({ classe: 'miudo' }, () => m.tubo([p, o.chao(p, z - 1.8) - 0.1, z - 1.8], [p, y + h * 0.55, z - 0.2], 0.04, FERRO, 4));
    anotarSolido(o, p - 0.08, p + 0.08, c - 0.3, y, z - 0.26, z - 0.08);
  }
  m.com({ classe: 'miudo' }, () => {
    for (const [p, q] of [[y - 0.09, y], [y + h, y + h + 0.09]] as const) m.caixa(a - 0.09, b + 0.09, p, q, z - 0.1, z + 0.05, ALUMINIO, 'ftedcb');
    for (const [p, q] of [[a - 0.09, a], [b, b + 0.09]] as const) m.caixa(p, q, y, y + h, z - 0.1, z + 0.05, ALUMINIO, 'ftedcb');
    // passarela
    m.caixa(a, b, y - 0.3, y - 0.26, z - 0.1, z + 0.55, FERRO, 'ftedcb');
  });
  for (const s of [-0.3, 0.3]) {
    m.com({ classe: 'miudo' }, () => m.tubo([x + s * l, y - 0.28, z + 0.5], [x + s * l, y - 0.1, z + 0.95], 0.02, FERRO, 4));
    luminaria(o, x + s * l, y - 0.1, z + 1, 0.2);
  }
  // o desenho toma um lado, o nome e o recado o outro
  const w = h * 0.92;
  m.placa(a, a + w, y, y + h, z + 0.004, ACM(detalhe, 0.25), { topo: y + h });
  o.x.letra(m, recorteIcone(icone), a + w * 0.1, a + w * 0.9, y + h * 0.5 - w * 0.4, y + h * 0.5 + w * 0.4, z + 0.02, cor(legivel(ACM(detalhe), fundo, letra)), 0.35);
  escrever(o, escolher(r, nomes), a + w + 0.25, b - 0.25, y + h * 0.42, y + h * 0.88, z + 0.02, letra, { brilho: 0.35 });
  escrever(o, escolher(r, RECADOS), a + w + 0.25, b - 0.25, y + h * 0.12, y + h * 0.33, z + 0.02, legivel(ACM(fundo), detalhe, letra), { brilho: 0.35 });
}
