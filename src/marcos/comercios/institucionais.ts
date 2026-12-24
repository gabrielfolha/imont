import { type Acabamento, acabamento } from '../../cenario/camadas';
import { grade } from '../../cenario/construcao/aberturas';
import { CONCRETO, GRANITO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import { type Vao, areaDe, retangulo } from '../../cenario/construcao/paredes';
import { duasAguas } from '../../cenario/construcao/telhados';
import type { Malha, P3 } from '../../cenario/malha';
import { cruz, disco, janelaArco } from '../conhecidos/arcos';
import { recorteIcone } from '../letras';
import { deVerdade, marcaDe } from '../marca';
import { levantarCasco, marcarPorta, nivelar, reboco } from '../obra';
import {
  ACM, ALUMINIO, BRANCO, type Obra, anotarCorpo, anotarSolido, embasamento, escrever, fachadaDeVidro, janelaAlta, legivel, marquise, noChao, painel, piso as chaoDe, portaDeAco, retanguloDentro, subida, vagasNaFrente, vidroRaso,
} from '../pecas';

const PATIO = acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.2, sujeira: 0.3 });
const VERDE = acabamento('liso', '#2f8a4a', { aspereza: 0.95 });

/** Janelas largas em fila, uma por sala. */
function salas(o: Obra, y: number, x0: number, x1: number, a: Acabamento, w: number, h: number, peitoril = 1): Vao[] {
  const n = Math.max(1, Math.floor((x1 - x0) / (w + 0.55)));
  const passo = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i): Vao => ({ x0: x0 + passo * (i + 0.5) - w / 2, x1: x0 + passo * (i + 0.5) + w / 2, y0: y + peitoril, y1: y + peitoril + h, recuo: 0.14, desenhar: janelaAlta(o, a, 3, GRANITO) }));
}

/** Grade de tubos entre dois pontos da calçada, em cima de uma mureta que desce em degraus com a rua. */
function gradil(o: Obra, x0: number, x1: number, z: number, a: Acabamento, base: Acabamento): void {
  const { m } = o;
  const n = Math.max(1, Math.round((x1 - x0) / 3));
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const [e, d] = [o.chao(a0, z), o.chao(a1, z)];
    const y = Math.max(e, d) + 0.45;
    m.caixa(a0, a1, Math.min(e, d) - 0.3, y, z - 0.15, z, base, 'ftbed', { topo: y });
    m.caixa(a0 - 0.05, a0 + 0.05, y, y + 1.45, z - 0.12, z - 0.02, a, 'ftedb');
    grade(m, a0 + 0.05, a1, y + 0.08, y + 1.35, z - 0.07, a, 0.14);
    m.com({ classe: 'miudo' }, () => { for (const h of [0.08, 1.35]) m.caixa(a0, a1, y + h - 0.02, y + h + 0.02, z - 0.09, z - 0.05, a, 'fbt'); });
    anotarSolido(o, a0, a1, y - 0.8, y + 1.45, z - 0.15, z);
  }
}

/** Mastros com a bandeira do país e duas da casa. */
function mastros(o: Obra, x: number, z: number): void {
  const { m } = o;
  const pano = (px: number, y: number, a: Acabamento) => {
    // dobrada pelo vento: três gomos
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      const no = (k: number, h: number): P3 => [px + 0.06 + k * 0.42, y + h - k * 0.05, z + Math.sin(k * 1.7) * 0.12];
      const f: P3[] = [no(i, 0), no(i + 1, 0), no(i + 1, 0.85), no(i, 0.85)];
      m.face(s > 0 ? f : f.reverse(), a);
    }
  };
  [VERDE, acabamento('liso', '#e8e6df', { aspereza: 0.95 }), acabamento('liso', '#2a5fa8', { aspereza: 0.95 })].forEach((a, i) => {
    const px = x + i * 1.7;
    const y = o.chao(px, z);
    const alto = i === 0 ? 6.4 : 5.9;
    m.tubo([px, y - 0.2, z], [px, y + alto, z], 0.045, BRANCO, 6, 0.03);
    anotarSolido(o, px - 0.05, px + 0.05, y, y + alto, z - 0.05, z + 0.05);
    pano(px, y + alto - 0.95, a);
    if (i) return;
    // losango e disco da bandeira do país
    const c: P3 = [px + 0.69, y + alto - 0.56, z + 0.16];
    m.com({ classe: 'miudo' }, () => {
      m.face([[c[0] - 0.5, c[1], c[2] - 0.05], [c[0], c[1] - 0.34, c[2]], [c[0] + 0.5, c[1], c[2] - 0.02], [c[0], c[1] + 0.34, c[2]]], acabamento('liso', '#e8c32a', { aspereza: 0.95 }));
      disco(m, c[0], c[1], c[2] + 0.02, 0.19, acabamento('liso', '#24457a', { aspereza: 0.95 }), 10);
    });
  });
}

/** Escola: dois blocos de salas com brises coloridos, portão coberto, gradil na calçada e mastros. */
export function escola(o: Obra): void {
  const { m, r, L } = o;
  const [forte, segunda, clara] = escolher(r, [['#2a6ab0', '#e8b32c', '#dfe0da'], ['#2f7f4f', '#e8b32c', '#e2dfd0'], ['#c0482e', '#2a5f8a', '#e4dcca'], ['#d98a1f', '#24577a', '#e3e0d6']] as const);
  const { piso, porta, baixo } = nivelar(o, 0, L, Math.min(3, L * 0.4), escolher(r, [0.3, 0.5, 0.7]), 1);
  const parede = reboco(clara, 0.4, 0.12);
  const w = 2.6;
  const [e0, e1] = [Math.max(0.2, porta[0] - 1), Math.min(L - 0.2, porta[1] + 1)];
  const vaos: Vao[] = [{ x0: porta[0], x1: porta[1], y0: piso, y1: piso + 2.6, recuo: 0.5, desenhar: fachadaDeVidro(o, { interior: 'papelaria', sala: [porta[0] - 2, porta[1] + 2], piso, porta: [porta[0] + 0.4, porta[1] - 0.4], esquadria: ACM(forte) }) }];
  for (const [a, b] of [[0.2, e0], [e1, L - 0.2]] as const) if (b - a > w + 0.4) vaos.push(...salas(o, piso, a, b, BRANCO, w, 1.5, 1.05));
  m.marcar('escola');
  const topo = levantarCasco(o, {
    piso, pe: 3.3, peCima: 3.3, terreo: parede, parede, vaosTerreo: vaos, platibanda: 0.7, telhado: 'fibrocimento',
    vaosCima: (_, y, l) => (l > w + 1 ? salas(o, y, 0.2, l - 0.2, BRANCO, w, 1.5, 1.05) : []),
  });
  // barrado forte, faixas entre os andares e brises que variam de cor
  const barra = reboco(forte, 0.5, 0.2);
  const cheios = [0, ...vaos.filter((v) => v.y0 < piso + 0.9).flatMap((v) => [v.x0, v.x1]), L];
  for (let i = 0; i < cheios.length; i += 2) m.placa(cheios[i]!, cheios[i + 1]!, Math.min(baixo, o.chao(cheios[i]!), o.chao(cheios[i + 1]!)) - 0.2, piso + 0.95, 0.01, barra);
  for (let k = 1; k < o.andares; k++) m.caixa(0, L, piso + 3.3 * k - 0.15, piso + 3.3 * k + 0.12, 0, 0.12, ACM(segunda, 0.35), 'fedcb');
  for (const v of vaos.slice(1)) for (let k = 0; k < o.andares; k++) {
    const y = piso + k * 3.3 + 0.85;
    if (k === 0) anotarSolido(o, v.x0 - 0.2, v.x0 - 0.08, y, y + 1.85, 0, 0.5);
    if (!m.simples) m.caixa(v.x0 - 0.2, v.x0 - 0.08, y, y + 1.85, 0, 0.5, ACM([forte, segunda, '#e8e6df'][(k + Math.round(v.x0)) % 3]!, 0.3), 'fedcb');
  }
  // corpo da entrada: caixa colorida até em cima, com o nome
  const alto = topo + 1.5;
  for (const [a, b] of [[e0, porta[0] - 0.05], [porta[1] + 0.05, e1]] as const) {
    m.caixa(a, b, baixo - 0.3, alto, 0, 0.6, ACM(segunda, 0.3), 'fed', { topo: alto });
    anotarSolido(o, a, b, baixo - 0.3, alto, 0, 0.6);
  }
  painel(o, porta[0] - 0.05, porta[1] + 0.05, piso + 2.6, alto, 0, 0.6, ACM(segunda, 0.3), 'fb', 1.5);
  m.piso(e0, e1, alto, 0, 0.6, CONCRETO);
  // nome na faixa entre a última janela e o alto da parede, no lado que tem mais espaço
  const [n0, n1] = e0 > L - e1 ? [0.4, e0 - 0.3] : [e1 + 0.3, L - 0.4];
  const placaL = Math.min(n1 - n0, 13);
  if (placaL > 3) {
    const nx = e0 > L - e1 ? n1 - placaL : n0;
    const [fundo, letra] = marcaDe('escola', o.sabido, [forte, '#f4f1e8', ''], o.sorteLado(97)());
    painel(o, nx, nx + placaL, topo - 0.5, topo + 0.62, 0, 0.14, ACM(fundo, 0.25), 'fedcb', 2.2);
    escrever(o, o.nome, nx + 0.3, nx + placaL - 0.3, topo - 0.36, topo + 0.48, 0.145, legivel(ACM(fundo), letra), { relevo: 0.03 });
  } else escrever(o, o.nome, e0 + 0.15, e1 - 0.15, piso + 2.85, piso + 3.5, 0.62, legivel(ACM(segunda), '#f4f1e8'));
  o.x.letra(m, recorteIcone('lapis'), (porta[0] + porta[1]) / 2 - 0.6, (porta[0] + porta[1]) / 2 + 0.6, topo - 0.4, topo + 0.8, 0.61, [0.96, 0.95, 0.9], 0.2);
  marquise(o, e0, e1, piso + 2.62, 1.8, 0.14, CONCRETO);
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2, Math.max(0.8, o.recuo + 0.6));
  if (o.recuo > 1) chaoDe(o, 0, L, 0.02, o.recuo, PATIO);
  if (o.recuo > 2.5) {
    const ferro = acabamento('liso', forte, { aspereza: 0.6, sujeira: 0.3 });
    gradil(o, 0, porta[0] - 0.4, o.recuo, ferro, parede);
    gradil(o, porta[1] + 0.4, L, o.recuo, ferro, parede);
    const mx = porta[0] > L / 2 ? 1.6 : L - 5.4;
    if (L > 14) mastros(o, mx, Math.min(o.recuo - 1.2, 3.2));
  }
}

/** Teto de zinco em arco, com as duas pontas fechadas. */
function teto(m: Malha, x0: number, x1: number, z0: number, z1: number, y: number, flecha: number, telha: Acabamento, ponta: Acabamento, n: number): (x: number) => number {
  const meio = (x0 + x1) / 2;
  const R = ((x1 - x0) ** 2 / 4 + flecha ** 2) / (2 * flecha);
  const alto = (x: number) => y + Math.sqrt(Math.max(0, R * R - (x - meio) ** 2)) - (R - flecha);
  const xs = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
  const b = 0.5;
  for (let i = 0; i < n; i++) {
    const [p, q] = [xs[i]!, xs[i + 1]!];
    const f = (x: number, z: number, d = 0): P3 => [x, alto(x) + d, z];
    m.face([f(p, z1 + b, 0.12), f(q, z1 + b, 0.12), f(q, z0 - b, 0.12), f(p, z0 - b, 0.12)], telha, { girar: true });
    m.com({ luz: 0.5 }, () => m.face([f(p, z1 + b), f(p, z1), f(q, z1), f(q, z1 + b)], ponta));
    m.face([f(p, z1 + b, -0.12), f(q, z1 + b, -0.12), f(q, z1 + b, 0.14), f(p, z1 + b, 0.14)], BRANCO);
    m.face([[p, y, z1], [q, y, z1], f(q, z1), f(p, z1)], ponta);
    m.face([[q, y, z0], [p, y, z0], f(p, z0), f(q, z0)], ponta);
  }
  return alto;
}

/** Ginásio: paredão com venezianas no alto e cobertura metálica em arco. */
export function ginasio(o: Obra): void {
  const { m, r, L, contorno } = o;
  const [forte, clara] = escolher(r, [['#2a5fa8', '#dcdcd4'], ['#2f7f4f', '#e2dfcf'], ['#c0482e', '#dfd8c8'], ['#d99a1f', '#d5d8d6']] as const);
  const { piso, porta, baixo } = nivelar(o, L * 0.2, L * 0.8, Math.min(3.4, L * 0.3), 0.5);
  const pe = L > 18 ? 6.5 : 5;
  const parede = reboco(clara, 0.45, 0.1);
  const [x0, x1, z0, z1] = retanguloDentro(contorno);
  const cheio = areaDe(contorno) > (Math.max(...contorno.map((p) => p[0])) - Math.min(...contorno.map((p) => p[0]))) * (Math.max(...contorno.map((p) => p[1])) - Math.min(...contorno.map((p) => p[1]))) * 0.9;
  const vaos: Vao[] = [{ x0: porta[0], x1: porta[1], y0: piso, y1: piso + 2.7, recuo: 0.3, desenhar: portaDeAco(o, forte) }];
  m.marcar('ginasio');
  const topo = levantarCasco(o, { piso, pe, terreo: parede, parede, vaosTerreo: vaos, platibanda: cheio ? 0 : 1.2, telhado: 'zinco', janelasDoLado: false });
  const telha = acabamento('fibrocimento', '#b9c0c4', { aspereza: 0.6, baixo: 'mofo', falha: 0.12 });
  if (cheio) {
    const flecha = Math.min(4.5, (x1 - x0) * 0.16);
    teto(m, x0 - 0.1, x1 + 0.1, z0, z1, topo, flecha, telha, ACM(forte, 0.4), m.simples ? 6 : 14);
  }
  m.placa(0, porta[0], baixo - 0.2, piso + 1.4, 0.01, reboco(forte, 0.55, 0.2));
  m.placa(porta[1], L, baixo - 0.2, piso + 1.4, 0.01, reboco(forte, 0.55, 0.2));
  // pilares e venezianas compridas nos lados
  contorno.forEach((a, i) => m.entre(a, contorno[(i + 1) % contorno.length]!, (l) => {
    if (l < 5) return;
    const n = Math.round(l / 5);
    for (let k = 0; k <= n; k++) {
      const x = Math.min(l - 0.2, Math.max(0.2, (l * k) / n));
      if (i === 0 && x > porta[0] - 0.4 && x < porta[1] + 0.4) continue;
      m.caixa(x - 0.2, x + 0.2, baixo - 0.4, topo, 0, 0.28, CONCRETO, 'fed', { topo });
      anotarSolido(o, x - 0.2, x + 0.2, baixo - 0.4, topo, 0, 0.28);
      if (k === n || m.simples || (i === 0 && (l < 12 || !cheio))) continue;
      const [p, q] = [x + 0.5, (l * (k + 1)) / n - 0.5];
      m.caixa(p, q, topo - 1.7, topo - 0.7, 0, 0.05, ACM('#8e969a', 0.4), 'fedcb');
      m.com({ classe: 'miudo' }, () => { for (let h = 0; h < 5; h++) m.placa(p + 0.05, q - 0.05, topo - 1.62 + h * 0.19, topo - 1.55 + h * 0.19, 0.055, ACM('#3f4548')); });
    }
  }));
  marquise(o, porta[0] - 1.2, porta[1] + 1.2, piso + 2.95, 2, 0.2, ACM(forte, 0.3));
  const cor = cheio ? legivel(ACM(forte), '#f4f1e8') : forte;
  const [ny0, ny1] = cheio ? [topo + 0.35, topo + Math.min(4.5, (x1 - x0) * 0.16) * 0.62] : [topo - 1.55, topo - 0.45];
  escrever(o, o.nome, L * 0.2, L * 0.8, ny0, ny1, cheio ? z1 + 0.02 : 0.3, cor, { icone: 'bola', relevo: 0.08, brilho: 0.5 });
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2, 1.4);
  vagasNaFrente(o, 0, L, porta, acabamento('asfaltoVelho', '#ffffff'));
}

/** Capela: empena com cruz, torre sineira na frente ou do lado, janelas em arco. */
export function igreja(o: Obra): void {
  const { m, r } = o;
  const [x0, x1, z0, z1] = retanguloDentro(o.contorno);
  const w = x1 - x0;
  const [clara, friso] = escolher(r, [['#e8d9a6', '#f2efe6'], ['#eef0ee', '#6f97b8'], ['#eee9da', '#b98a4a'], ['#a9c9dc', '#f4f2ea'], ['#cfe0c8', '#f2efe6'], ['#e6b795', '#f2efe6']] as const);
  const parede = reboco(clara, 0.4, 0.15);
  const branco = reboco(friso, 0.3);
  const madeira = acabamento('madeira', '#6b4326');
  const telha = acabamento('telha', '#ffffff', { sujeira: 0.4, baixo: 'mofo', falha: 0.2 });
  const altos = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([a, b]) => o.chao(a!, b!));
  const piso = Math.max(o.chao((x0 + x1) / 2, z1), Math.min(...altos)) + 0.32;
  const base = Math.min(...altos) - 0.5;
  const pe = Math.min(6, 3.2 + w * 0.14);
  const cai = 0.75;
  const noMeio = chance(r, 0.55) || w < 8;
  const tl = Math.min(3.2, w * 0.36);
  const X = (x0 + x1) / 2;
  const topo = piso + pe;
  m.marcar('capela');
  retangulo(x0, x1, z0, z1).forEach((a, i, c) => m.entre(a, c[(i + 1) % 4]!, (l) => {
    m.placa(0, l, base, topo + 0.2, 0, parede, { topo: topo + 0.2 });
    m.placa(0, l, base, piso + 0.35, 0.012, acabamento('pedra', '#b3aa99', { sujeira: 0.6 }));
    if (i % 2 === 0) return;
    const n = Math.max(1, Math.round(l / 3.6));
    for (let k = 0; k < n; k++) janelaArco(m, (l * (k + 0.5)) / n, piso + 1.5, 0.95, 1.5, 0.012, { cor: branco, grade: [2, 3], moldura: 0.14 });
  }));
  anotarCorpo(o, retangulo(x0, x1, z0, z1), base, topo + 0.2, []);
  duasAguas(m, x0, x1, z0, z1 - 0.02, topo, { telha, beirada: branco, forro: BRANCO, caimento: cai, beiral: 0.4 }, 'z', parede);
  // empena da frente um pouco acima do telhado, com o friso claro
  const bico = topo + (w / 2) * cai + 1.0;
  const ponta: P3[] = [[x0 - 0.1, topo - 0.4, z1 + 0.05], [x1 + 0.1, topo - 0.4, z1 + 0.05], [x1 + 0.1, topo + 0.75, z1 + 0.05], [X, bico, z1 + 0.05], [x0 - 0.1, topo + 0.75, z1 + 0.05]];
  m.face(ponta, parede, { topo: bico });
  for (const s of [-1, 1]) {
    const e = X + s * (w / 2 + 0.1);
    const [p, q]: [P3, P3] = [[e, topo + 0.75, 0], [X, bico, 0]];
    const h = 0.28;
    const f: P3[] = [[p[0], p[1] - h, z1 + 0.18], [q[0], q[1] - h, z1 + 0.18], [q[0], q[1], z1 + 0.18], [p[0], p[1], z1 + 0.18]];
    m.face(s < 0 ? f : f.reverse(), branco);
    const t: P3[] = [[p[0], p[1], z1 + 0.18], [q[0], q[1], z1 + 0.18], [q[0], q[1], z1 - 0.3], [p[0], p[1], z1 - 0.3]];
    m.face(s < 0 ? t : t.reverse(), branco);
    const [q0, q1] = s > 0 ? [e - 0.3, e] : [e, e + 0.3];
    m.caixa(q0, q1, base, topo + 0.75, z1, z1 + 0.18, branco, 'fed');
    anotarSolido(o, q0, q1, base, topo + 0.75, z1, z1 + 0.18);
  }
  const [px, pw] = [X, Math.min(1.9, w * 0.25)];
  const zf = noMeio ? z1 + 1.6 : z1 + 0.06;
  if (noMeio) {
    // torre avançada no meio da frente: a porta fica nela
    const [a, b] = [X - tl / 2, X + tl / 2];
    const alto = bico + 2.6;
    const torre = retangulo(a, b, z1 - 1.2, zf);
    torre.forEach((p, i) => m.entre(p, torre[(i + 1) % 4]!, (l) => {
      m.placa(0, l, base, alto, 0, parede, { topo: alto });
      m.caixa(-0.06, l + 0.06, bico - 0.2, bico, 0, 0.1, branco, 'fcbed');
      m.caixa(-0.1, l + 0.1, alto - 0.2, alto + 0.05, 0, 0.16, branco, 'fcbed');
      janelaArco(m, l / 2, bico + 0.35, Math.min(0.9, l * 0.4), 1, 0.01, { cor: branco, moldura: 0.12, miolo: acabamento('liso', '#3a3f42', { aspereza: 0.9 }) });
    }));
    agulha(m, X, (z1 - 1.2 + zf) / 2, tl / 2 + 0.2, (zf - z1 + 1.2) / 2 + 0.2, alto + 0.05, tl * 1.25, telha);
    cruz(m, X, alto + tl * 1.2, (z1 - 1.2 + zf) / 2, 1.5, ALUMINIO);
    janelaArco(m, X, topo + 0.2, 0.9, 0.9, zf + 0.01, { cor: branco, grade: [2, 2], moldura: 0.14 });
    anotarSolido(o, a, b, base, alto, z1 - 1.2, zf);
  } else {
    // óculo redondo na empena e torre encostada de lado
    disco(m, X, topo + 1.2, z1 + 0.06, 0.62, null, 16);
    if (!m.simples) for (let i = 0; i < 16; i++) {
      const [t0, t1] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2];
      const c = (R: number, t: number): P3 => [X + Math.cos(t) * R, topo + 1.2 + Math.sin(t) * R, z1 + 0.12];
      m.face([c(0.6, t0), c(0.78, t0), c(0.78, t1), c(0.6, t1)], branco);
    }
    cruz(m, X, bico - 0.05, z1 - 0.05, 1.5, ALUMINIO);
  }
  // por dentro, a nave e o que a torre avança na frente dela
  const frente: [number, number][] = noMeio ? [[x1, z1], [X + tl / 2, z1], [X + tl / 2, zf], [X - tl / 2, zf], [X - tl / 2, z1], [x0, z1]] : [[x1, z1], [x0, z1]];
  m.andar(piso, pe, [[x0, z0], [x1, z0], ...frente]);
  m.em({ x: 0, z: noMeio ? zf : z1, dx: 1, dz: 0 }, () => m.abertura('porta', px - pw / 2, px + pw / 2, piso, piso + 2.1, 0.1));
  // porta de duas folhas em arco com degraus
  janelaArco(m, px, piso, pw, 2.1, zf + 0.01, { cor: branco, moldura: 0.2, miolo: madeira, peitoril: false });
  m.com({ classe: 'miudo' }, () => {
    m.caixa(px - 0.02, px + 0.02, piso, piso + 2.1 + pw / 2, zf + 0.02, zf + 0.05, acabamento('madeira', '#4a2c18'), 'fed');
    for (const s of [-1, 1]) {
      for (const h of [0.25, 1.25]) m.caixa(px + s * pw * 0.25 - pw * 0.17, px + s * pw * 0.25 + pw * 0.17, piso + h, piso + h + 0.8, zf + 0.02, zf + 0.045, acabamento('madeira', '#7d5130'), 'fedcb');
      m.tubo([px + s * 0.1, piso + 0.95, zf + 0.08], [px + s * 0.1, piso + 1.2, zf + 0.08], 0.018, ALUMINIO, 5);
    }
  });
  // a moldura da porta sai um palmo da parede
  anotarSolido(o, px - pw / 2 - 0.2, px + pw / 2 + 0.2, piso, piso + 2.1, noMeio ? zf : z1, zf + 0.07);
  const chaoPorta = o.chao(px, zf + 0.6);
  const n = Math.max(1, Math.min(14, Math.round((piso - chaoPorta) / 0.17)));
  for (let i = 0; i < n; i++) {
    const [meia, alto, fim] = [pw / 2 + 0.5 + i * 0.12, piso - ((piso - chaoPorta) * i) / n, zf + 0.6 + i * 0.3];
    m.caixa(px - meia, px + meia, chaoPorta - 0.5, alto, zf - 0.01, fim, CONCRETO, 'ftedc');
    anotarSolido(o, px - meia, px + meia, chaoPorta - 0.5, alto, zf - 0.01, fim);
  }
  marcarPorta(o, px, zf + 0.9 + n * 0.3);
  // o nome ao lado da torre ou por cima da porta
  const placaX = X - w / 2 + 0.5;
  const larg = Math.max(1.2, w / 2 - (noMeio ? tl / 2 : pw / 2) - 0.9);
  if (noMeio) escrever(o, o.nome, placaX, placaX + larg, piso + 1.95, piso + 2.55, z1 + 0.07, '#4a3826');
  else escrever(o, o.nome, X - w / 2 + 0.7, X + w / 2 - 0.7, piso + 3.4, piso + 3.95, z1 + 0.07, '#4a3826', { relevo: 0.03 });
  if (!m.simples && o.recuo > 1) chaoDe(o, 0, o.L, 0.02, o.recuo, acabamento('petitPave'));
}
/** Telhado de torre: quatro águas bem em pé. */
function agulha(m: Malha, x: number, z: number, a: number, b: number, y: number, h: number, t: Acabamento): void {
  const c: P3[] = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]];
  c.forEach((p, i) => m.face([p, c[(i + 1) % 4]!, [x, y + h, z]], t));
}

/** Hospital: bloco claro de janelas corridas, entrada de emergência coberta e rampa de ambulância. */
export function hospital(o: Obra): void {
  const { m, r, L } = o;
  const [forte, clara] = escolher(r, [['#2a7f8a', '#e6e8e4'], ['#2b5a8c', '#e4e4de'], ['#3f8a5a', '#e8e6dc']] as const);
  const { piso, porta, baixo } = nivelar(o, 0, L, Math.min(3.2, L * 0.3), 0.5, 1);
  const parede = reboco(clara, 0.3, 0.06);
  // a emergência fica do lado que sobra
  const daDireita = porta[0] < L - porta[1];
  const [g0, g1] = daDireita ? [Math.max(porta[1] + 2, L - 7), L - 1] : [1, Math.min(porta[0] - 2, 7)];
  const temPS = g1 - g0 > 3.5;
  const vaos: Vao[] = [{ x0: Math.max(0.4, porta[0] - 1.8), x1: Math.min(L - 0.4, porta[1] + 1.8), y0: piso, y1: piso + 2.9, recuo: 0.25, desenhar: fachadaDeVidro(o, { interior: 'recepcao', sala: [0.3, L - 0.3], piso, porta, correr: true, folha: 1.7 }) }];
  const pisoPS = Math.max(o.chao(g0), o.chao(g1)) + 0.05;
  if (temPS) vaos.push({ x0: g0 + 0.5, x1: g1 - 0.5, y0: pisoPS, y1: pisoPS + 2.6, recuo: 0.25, desenhar: fachadaDeVidro(o, { interior: 'recepcao', sala: [g0, g1], piso: pisoPS, porta: [(g0 + g1) / 2 - 1.1, (g0 + g1) / 2 + 1.1], correr: true }) });
  const ocupado = [vaos[0]!, ...(temPS ? [vaos[1]!] : [])].map((v) => [v.x0 - 0.5, v.x1 + 0.5] as const).sort((a, b) => a[0] - b[0]);
  let x = 0.5;
  for (const [a, b] of [...ocupado, [L - 0.5, L] as const]) {
    if (a - x > 2.4) vaos.push(...salas(o, piso, x, a, BRANCO, 1.7, 1.3, 1.1));
    x = b;
  }
  m.marcar('hospital');
  const topo = levantarCasco(o, {
    piso, pe: 3.9, peCima: 3.3, terreo: parede, parede, vaosTerreo: vaos, platibanda: 1.1, telhado: 'laje',
    vaosCima: (_, y, l) => (l > 3 ? salas(o, y, 0.4, l - 0.4, BRANCO, 1.9, 1.45, 1) : []),
  });
  for (let k = 0; k < o.andares; k++) m.caixa(0, L, piso + 3.9 + k * 3.3 - 0.12, piso + 3.9 + k * 3.3 + 0.1, 0, 0.1, ACM(forte, 0.25), 'fcb');
  // faixa forte de cima a baixo com a cruz; com o nome de verdade ela é grafite, como em toda placa de rede
  const [fundo, letra] = marcaDe('hospital', o.sabido, [forte, '#ffffff', ''], 0);
  const [f0, f1] = [Math.max(0, porta[0] - 1.9), Math.min(L, porta[1] + 1.9)];
  if (o.andares > 1) {
    painel(o, f0, f1, piso + 3.6, topo + 1.9, 0, 0.35, ACM(fundo), 'fedcb', 1.7);
    const lado = Math.min(2.2, f1 - f0 - 1);
    o.x.letra(m, recorteIcone('cruz'), (f0 + f1) / 2 - lado / 2, (f0 + f1) / 2 + lado / 2, topo - lado * 0.6, topo + lado * 0.4, 0.36, [0.97, 0.97, 0.95], 1);
  }
  marquise(o, porta[0] - 1.4, porta[1] + 1.4, piso + 3.0, Math.min(3.5, 1.4 + o.recuo * 0.4), 0.3, ACM(forte));
  if (o.andares > 1) escrever(o, o.nome, f0 + 0.25, f1 - 0.25, piso + 3.75, piso + 4.6, 0.36, letra, { relevo: 0.05, brilho: 0.9 });
  else escrever(o, o.nome, Math.max(0.6, (f0 + f1) / 2 - 7), Math.min(L - 0.6, (f0 + f1) / 2 + 7), piso + 3.42, piso + 4.2, 0.12, deVerdade('hospital', o.sabido) ? fundo : forte, { relevo: 0.08, brilho: 0.9 });
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2, 1.2);
  if (temPS) {
    const sai = Math.min(4.2, 1.2 + o.recuo * 0.45);
    const y = pisoPS + 3;
    painel(o, g0, g1, y, y + 0.75, 0, sai, ACM('#c22f28'), 'fedb', 1.6);
    m.piso(g0, g1, y + 0.75, 0, sai, CONCRETO);
    escrever(o, 'EMERGÊNCIA', g0 + 0.25, g1 - 0.25, y + 0.14, y + 0.61, sai + 0.005, '#ffffff', { brilho: 1.1 });
    for (const px of [g0 + 0.2, g1 - 0.2]) {
      if (sai < 2) continue;
      m.tubo([px, o.chao(px, sai - 0.3) - 0.2, sai - 0.3], [px, y, sai - 0.3], 0.13, BRANCO, 10);
      anotarSolido(o, px - 0.13, px + 0.13, o.chao(px, sai - 0.3), y, sai - 0.43, sai - 0.17);
    }
  }
  embasamento(o, piso, baixo, 0.04, CONCRETO);
  const livres: [number, number] = temPS ? [Math.min(porta[0], g0), Math.max(porta[1], g1)] : [porta[0], porta[1]];
  vagasNaFrente(o, 0, L, livres, acabamento('asfaltoVelho', '#ffffff'));
  if (m.simples) return;
  if (temPS && o.recuo > 6) noChao(o, 'cruz', (g0 + g1) / 2, o.recuo - 1.8, 1.8, '#c8443a');
  // reservatório e casa de máquinas no alto
  const cx = L / 2 + entre(r, -L * 0.2, L * 0.2);
  const zs = o.contorno.map((p) => p[1]);
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  if (areaDe(o.contorno) > 120) {
    m.caixa(cx - 2.4, cx + 2.4, topo, topo + 2.8, cz - 1.8, cz + 1.8, parede, 'ftedb', { topo: topo + 2.8 });
    m.com({ classe: 'miudo' }, () => m.em({ x: cx, z: cz + 1.8, dx: 1, dz: 0 }, () => vidroRaso(m, -1, 0.2, topo + 1.5, topo + 2.1, ALUMINIO)));
  }
}
