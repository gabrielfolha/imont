import { type Acabamento, acabamento, cor } from '../../cenario/camadas';
import { CONCRETO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import type { Vao } from '../../cenario/construcao/paredes';
import { INTERIORES } from '../interiores';
import { recorteIcone } from '../letras';
import type { Aviso } from '../nomes';
import { levantarCasco, marcarPorta, nivelar, reboco } from '../obra';
import {
  ACM, ALUMINIO, BORRACHA, BRANCO, type Obra, PRETO, anotarSolido, bandeira, coresDoLetreiro, embasamento, escrever, fachadaDeVidro, marquise, noChao, painel, pontas, portaDeAco, rumoDe, subida, vagasNaFrente,
} from '../pecas';

const OLEO = acabamento('cimentadoVelho', '#ffffff', { sujeira: 0.5, baixo: 'asfaltoVelho', falha: 0.14 });

/** Vão de trabalho aberto: a oficina aparece inteira lá dentro, com a porta de aço enrolada no alto. */
function boxe(o: Obra, interior: 'oficina' | 'borracharia', piso: number, tom: string): NonNullable<Vao['desenhar']> {
  const qual = INTERIORES.indexOf(interior);
  return (m, { x0, x1, y0, y1, recuo }) => {
    o.x.vitrine(m, x0, x1, y0, y1, -recuo, qual, piso, [x0 - 1.2, x1 + 1.2], 0.85, true);
    const aco = acabamento('enrolar', tom, { sujeira: 0.6 });
    m.caixa(x0, x1, y1 - entre(o.r, 0.3, 0.75), y1, -recuo + 0.02, -recuo + 0.12, aco, 'fb');
    m.com({ classe: 'miudo' }, () => { for (const x of [x0, x1 - 0.07]) m.caixa(x, x + 0.07, y0, y1, -recuo + 0.02, -recuo + 0.13, ALUMINIO, 'fed'); });
    // óleo no chão da entrada
    m.com({ classe: 'tinta' }, () => m.piso(x0 + 0.5, x0 + 1.7, y0 + 0.012, -recuo + 0.02, 0, acabamento('liso', '#2b2a28', { aspereza: 0.5 })));
  };
}

/** Pilha de pneus deitados. */
function pneus(o: Obra, x: number, z: number, n: number, tom?: string): void {
  const { m } = o;
  const y = o.chao(x, z);
  const a: Acabamento = tom ? acabamento('liso', tom, { aspereza: 0.9, sujeira: 0.45 }) : BORRACHA;
  for (let i = 0; i < n; i++) {
    const b = y + i * 0.21;
    const [dx, dz] = [Math.sin(i * 2.4 + x) * 0.03, Math.cos(i * 1.9 + x) * 0.03];
    m.tubo([x + dx, b + 0.01, z + dz], [x + dx, b + 0.2, z + dz], 0.31, a, 10, 0.31, i === n - 1);
    if (i === n - 1) m.com({ classe: 'miudo' }, () => m.tubo([x + dx, b + 0.2, z + dz], [x + dx, b + 0.206, z + dz], 0.17, PRETO, 8, 0.17, true));
  }
  anotarSolido(o, x - 0.28, x + 0.28, y, y + n * 0.21, z - 0.28, z + 0.28);
}

/** Na calçada livre, ou com a frente do carro parado longe da parede. */
const cabemPneus = (o: Obra, comVagas: boolean): boolean => o.livre > 1.4 && (!comVagas || o.recuo > 5.4);

/** Pneu em pé pendurado, que serve de placa. */
function pneuEmPe(o: Obra, x: number, y: number, z: number, R: number): void {
  const { m } = o;
  m.tubo([x, y, z], [x, y, z + 0.16], R, BORRACHA, 14, R, true);
  m.tubo([x, y, z + 0.16], [x, y, z + 0.165], R * 0.6, ACM('#d9d6cc'), 12, R * 0.6, true);
}

const SERVICOS: readonly Aviso[] = ['FREIOS', 'SUSPENSÃO', 'INJEÇÃO', 'TROCA DE ÓLEO'];

/** Oficina: galpão de pé alto com dois ou três boxes, escritório de vidro na ponta e a lista de serviços na parede. */
export function oficina(o: Obra): void {
  const { m, r, L } = o;
  const [fundo, letra, detalhe] = escolher(r, [['#1f3f6e', '#ffffff', '#d8a91f'], ['#c23a22', '#ffffff', '#23272a'], ['#e0a81f', '#23272a', '#23272a'], ['#2a2d30', '#f0b52c', '#c23a22'], ['#dcd9cf', '#23467a', '#c23a22']] as const);
  const comSala = L > 8;
  const salaL = comSala ? Math.min(3.6, L * 0.3) : 0;
  const salaNaEsquerda = chance(r, 0.5);
  const pe = entre(r, 4.4, 5);
  const { piso, porta } = comSala ? nivelar(o, salaNaEsquerda ? 0.2 : L - salaL, salaNaEsquerda ? salaL : L - 0.2, 0.95, 0.5) : { piso: Math.max(o.chao(0), o.chao(L)) + 0.04, porta: [L / 2 - 0.5, L / 2 + 0.5] as const };
  const parede = reboco(escolher(r, ['#d8d3c4', '#c4c8c6', '#d9c89f', '#a9b6bd']), 0.6, 0.25);
  const vaos: Vao[] = [];
  if (comSala) {
    const [a, b] = salaNaEsquerda ? [0.35, salaL] : [L - salaL, L - 0.35];
    vaos.push({ x0: a, x1: b, y0: piso, y1: piso + 2.6, recuo: 0.15, desenhar: fachadaDeVidro(o, { interior: 'recepcao', sala: [a - 0.1, b + 0.1], piso, porta, mureta: 0.8, acabamentoMureta: parede }) });
  }
  const [b0, b1] = [salaNaEsquerda ? salaL : 0, salaNaEsquerda ? L : L - salaL];
  const n = Math.max(1, Math.floor((b1 - b0) / 4));
  const tomPorta = escolher(r, ['#8d9390', '#5f7f9a', '#a3a6a5']);
  const boxes: (readonly [number, number, number])[] = [];
  for (let i = 0; i < n; i++) {
    const passo = (b1 - b0) / n;
    const [x0, x1] = [b0 + passo * i + 0.35, b0 + passo * (i + 1) - 0.35];
    const y = Math.max(o.chao(x0), o.chao(x1)) + 0.03;
    const alto = Math.min(3.5, piso + pe - y - 0.4);
    vaos.push({ x0, x1, y0: y, y1: y + alto, recuo: 0.25, desenhar: i > 0 && chance(r, 0.25) ? portaDeAco(o, tomPorta) : boxe(o, 'oficina', y, tomPorta) });
    boxes.push([x0, x1, y]);
  }
  m.marcar('oficina');
  const topo = levantarCasco(o, {
    piso, pe, terreo: parede, parede, vaosTerreo: vaos, platibanda: 1.5, telhado: 'zinco',
    esquina: { interior: 'oficina', marca: [fundo, letra, detalhe], vidro: 2.9, letreiro: 0.9, texto: o.nome, fechada: true },
  });
  // barrado pintado na cor da casa, onde encosta graxa
  m.com({ classe: 'miudo' }, () => {
    const cheios = [0, ...vaos.map((v) => [v.x0, v.x1]).sort((p, q) => p[0]! - q[0]!).flat(), L];
    for (let i = 0; i < cheios.length; i += 2) if (cheios[i + 1]! - cheios[i]! > 0.1) m.placa(cheios[i]!, cheios[i + 1]!, Math.min(o.chao(cheios[i]!), o.chao(cheios[i + 1]!)), piso + 1.1, 0.006, reboco(detalhe, 0.7, 0.3));
  });
  const [t0, t1] = [topo + 0.05, topo + 1.4];
  const largura = Math.min(L - 0.4, 11);
  const e = (L - largura) / 2;
  painel(o, e, e + largura, t0, t1, 0, 0.14, ACM(fundo, 0.4), 'fedcb', 2);
  escrever(o, o.nome, e + 0.3, e + largura - 0.3, t0 + 0.22, t1 - 0.22, 0.145, letra, { icone: 'chave', brilho: 0.3 });
  if (comSala) { subida(o, porta[0], porta[1], piso); marcarPorta(o, (porta[0] + porta[1]) / 2); } else marcarPorta(o, L / 2);
  const comVagas = vagasNaFrente(o, 0, L, boxes[0]! as unknown as readonly [number, number], OLEO);
  if (cabemPneus(o, comVagas)) pneus(o, salaNaEsquerda ? L - 0.45 : 0.45, 0.4, 3 + Math.floor(o.sorteRua() * 3));
  if (m.simples) return;
  const [sx0, sx1] = salaNaEsquerda ? [0.4, salaL - 0.1] : [L - salaL + 0.1, L - 0.4];
  if (comSala) SERVICOS.forEach((s, i) => escrever(o, s, sx0, sx1, piso + 3.9 - i * 0.27, piso + 4.1 - i * 0.27, 0.008, detalhe, { lado: 'esquerda' }));
  if (chance(r, 0.6)) bandeira(o, salaNaEsquerda ? 0.25 : L - 0.25, topo - 0.6, 0, ACM(fundo), 'chave', letra, 0.9);
}

/** Borracharia: um vão aberto, muito pneu, parede pintada à mão e o ar na frente. */
export function borracharia(o: Obra): void {
  const { m, r, L } = o;
  const [fundo, letra] = escolher(r, [['#e2b52a', '#1f2224'], ['#c8321f', '#f7edd2'], ['#2a6a9a', '#ffffff'], ['#3a7a45', '#f7edd2']] as const);
  const pe = entre(r, 3.3, 3.7);
  const parede = reboco(fundo, 0.65, 0.35);
  const vao = Math.min(L - 1.4, 4.2);
  const x0 = chance(r, 0.5) ? 0.5 : L - vao - 0.5;
  const y = Math.max(o.chao(x0), o.chao(x0 + vao)) + 0.03;
  const vaos: Vao[] = [{ x0, x1: x0 + vao, y0: y, y1: y + 2.8, recuo: 0.2, desenhar: boxe(o, 'borracharia', y, '#8d9390') }];
  const [c0, c1] = x0 < 1 ? [x0 + vao + 0.4, L - 0.3] : [0.3, x0 - 0.4];
  if (c1 - c0 > 3) vaos.push({ x0: c0 + 0.3, x1: Math.min(c1, c0 + 3.4), y0: Math.max(y, o.chao(c0), o.chao(c1)), y1: y + 2.8, recuo: 0.15, desenhar: portaDeAco(o) });
  m.marcar('borracharia');
  const topo = levantarCasco(o, {
    piso: y, pe, terreo: parede, parede, vaosTerreo: vaos, platibanda: 0.95, telhado: 'fibrocimento',
    esquina: { interior: 'borracharia', marca: [letra, fundo, fundo], vidro: 2.5, letreiro: 0.7, texto: o.nome, fechada: true },
  });
  marcarPorta(o, x0 + vao / 2);
  // letreiro pintado direto na parede
  escrever(o, o.nome, 0.4, L - 0.4, topo - 0.25, topo + 0.75, 0.008, letra, { icone: 'pneu' });
  const comVagas = vagasNaFrente(o, 0, L, [x0 - 0.2, x0 + vao + 0.2], OLEO);
  if (cabemPneus(o, comVagas)) {
    const lado = x0 < 1 ? L - 0.45 : 0.45;
    pneus(o, lado, 0.42, 5);
    pneus(o, lado + (x0 < 1 ? -0.72 : 0.72), 0.42, 3, chance(r, 0.6) ? '#d8d4c8' : undefined);
  }
  // o ar fica ao lado do vão; onde se encosta vale nas duas versões, que é da de longe que o jogo tira as paradas
  const ax = x0 + vao + 0.18 < L ? x0 + vao + 0.18 : x0 - 0.18;
  if (o.recuo >= 2.6) {
    const meio = Math.min(Math.max(ax, 2.2), Math.max(2.2, L - 2.2));
    const [mx, mz] = m.noMapa(meio, 1.45);
    o.feito.paradas.push({ tipo: 'calibrar', x: mx, y: o.chao(meio, 1.45), z: mz, rumo: rumoDe(m, 1, 0) });
  }
  if (m.simples) return;
  if (c1 - c0 > 1.2) escrever(o, 'PNEUS', c0 + 0.1, c1 - 0.1, y + 0.9, y + 1.8, vaos.length > 1 ? 0.03 : 0.008, letra);
  // um pneu pendurado na ponta de um braço de ferro, que é a placa
  const px = x0 < 1 ? L - 0.6 : 0.6;
  m.tubo([px, topo + 1.3, 0], [px, topo + 1.3, 0.75], 0.03, PRETO, 6);
  m.em({ x: px, z: 0.7, dx: 0, dz: 1 }, () => pneuEmPe(o, 0, topo + 0.95, -0.08, 0.34));
  // mangueira de ar na parede
  if (o.recuo >= 2.6) {
    const ay = o.chao(ax);
    m.caixa(ax - 0.11, ax + 0.11, ay + 1.1, ay + 1.5, 0, 0.14, ACM('#c8321f', 0.4), 'fedcb');
    escrever(o, 'CALIBRADOR', ax - 0.4, ax + 0.4, ay + 1.6, ay + 1.75, 0.01, letra);
  }
}

/** Revenda de carros: salão de vidro alto numa moldura, pátio com vagas, bandeirinhas e totem. */
export function concessionaria(o: Obra): void {
  const { m, r, L } = o;
  const [fundo, letra, detalhe] = coresDoLetreiro(o, [['#23272a', '#ffffff', '#c8321f'], ['#1f3f78', '#ffffff', '#e6e4dc'], ['#e8e6df', '#b3261f', '#b3261f'], ['#c23a22', '#ffffff', '#23272a']]);
  const { piso, porta, baixo } = nivelar(o, 0.5, L - 0.5, 2.2, escolher(r, [0.5, 0.2, 0.8]), 1);
  const alto = o.andares > 1 ? 3.4 : 3.8;
  const s = 0.7;
  const parede = reboco('#dad9d3', 0.3);
  m.marcar('concessionaria');
  const topo = levantarCasco(o, {
    piso, pe: alto + 0.5, terreo: parede, parede, platibanda: o.andares > 1 ? 0.8 : 1.4, telhado: 'zinco',
    vaosTerreo: [{ x0: 0.5, x1: L - 0.5, y0: piso, y1: piso + alto, recuo: 0.3, desenhar: fachadaDeVidro(o, { interior: 'concessionaria', sala: [0.3, L - 0.3], piso, porta, esquadria: PRETO, folha: 2.2, correr: true }) }],
    vaosCima: (_, y, l) => [{ x0: 0.5, x1: l - 0.5, y0: y + 0.7, y1: y + 2.4, recuo: 0.15, desenhar: fachadaDeVidro(o, { interior: 'escritorio', sala: [0.3, l - 0.3], piso: y, esquadria: PRETO, folha: 1.6 }) }],
  });
  const y0 = piso + alto;
  const y1 = o.andares > 1 ? y0 + 1.15 : topo + 1.5;
  painel(o, ...pontas(o, 0.05), y0, y1, 0, s, ACM(fundo), 'fedcb', 1.8);
  m.caixa(...pontas(o, 0.05), y0 - 0.12, y0, 0, s + 0.02, ACM(detalhe), 'fedb');
  for (const [a, b] of [[pontas(o, 0.05)[0], 0.4], [L - 0.4, pontas(o, 0.05)[1]]] as const) {
    m.caixa(a, b, baixo - 0.3, y0 - 0.12, 0, s, ACM(fundo), 'fed');
    anotarSolido(o, a, b, baixo - 0.3, y0 - 0.12, 0, s);
  }
  escrever(o, o.nome, 1, L - 1, y0 + 0.3, y1 - 0.3, s + 0.005, letra, { icone: 'carro', brilho: 1, relevo: 0.08 });
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2, 1.2);
  embasamento(o, piso, baixo, 0.05, CONCRETO);
  const comVagas = vagasNaFrente(o, 0, L, porta, acabamento('bloquete', '#ffffff', { sujeira: 0.15 }));
  if (!m.simples) escrever(o, 'COMPRO, VENDO E TROCO', 0.8, porta[0] - 0.4 > 3 ? porta[0] - 0.4 : L - 0.8, piso + 2.6, piso + 3.0, -0.28, '#ffffff', { lado: 'esquerda' });
  if (!comVagas) return;
  // cordões de bandeirinha do prédio até os postes da calçada
  const cores = ['#d8372a', '#f0c52e', '#2a6ab0', '#e8e6df', '#2f8a4a'].map((c) => acabamento('liso', c, { aspereza: 0.95 }));
  const postes = [0.4, L / 2 + 2.6, L - 0.4].filter((x) => x < porta[0] - 0.6 || x > porta[1] + 0.6);
  for (const x of postes) {
    const y = o.chao(x, o.recuo - 0.3);
    m.tubo([x, y - 0.2, o.recuo - 0.3], [x, y + 4.4, o.recuo - 0.3], 0.05, BRANCO, 6);
    anotarSolido(o, x - 0.06, x + 0.06, y, y + 4.4, o.recuo - 0.36, o.recuo - 0.24);
    m.com({ classe: 'miudo' }, () => {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const no = (t: number): readonly [number, number, number] => [x + (L / 2 - x) * 0.25 * t, y + 4.35 + (y1 - 0.1 - y - 4.35) * t - Math.sin(t * Math.PI) * 0.5, o.recuo - 0.3 + (s - o.recuo + 0.3) * t];
        const [p, q] = [no(i / n), no((i + 0.8) / n)];
        const baixoP: readonly [number, number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.3, (p[2] + q[2]) / 2];
        m.face([p, baixoP, q] as never, cores[i % cores.length]!);
        m.face([q, baixoP, p] as never, cores[i % cores.length]!);
      }
    });
  }
  // totem
  const tx = porta[0] > L / 2 ? 1.6 : L - 1.6;
  const tz = o.recuo - 0.4;
  const y = o.chao(tx, tz);
  m.caixa(tx - 0.65, tx + 0.65, y - 0.3, y + 5.2, tz - 0.14, tz + 0.14, ACM(fundo), 'ftedc', { topo: y + 5.2 });
  anotarSolido(o, tx - 0.65, tx + 0.65, y, y + 5.2, tz - 0.14, tz + 0.14);
  for (const k of [1, -1]) m.em({ x: tx, z: tz, dx: k, dz: 0 }, () => {
    o.x.letra(m, recorteIcone('carro'), -0.5, 0.5, y + 3.9, y + 4.9, 0.15, cor(letra), 1);
    escrever(o, 'SEMINOVOS', -0.55, 0.55, y + 3.45, y + 3.8, 0.15, letra, { brilho: 0.8 });
  });
  if (!m.simples) noChao(o, 'seta', (porta[0] + porta[1]) / 2, o.recuo - 1.4, 1.4, '#d8d4c8');
  if (chance(r, 0.4)) marquise(o, porta[0] - 0.8, porta[1] + 0.8, piso + 2.7, 1.8, 0.12, ACM(detalhe));
}
