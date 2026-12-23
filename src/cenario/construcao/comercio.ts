import { type Acabamento, acabamento, misturarCor } from '../camadas';
import { enrolar, janela, vidro } from './aberturas';
import { LETREIROS, escreverLetreiro } from '../rua/escritos';
import { type Canteiro, cinta, cobrir, janelasComuns, levantar, sortearJanelas, vaoJanela, vaoPorta } from './corpo';
import { antena, arCondicionado, caixaDagua } from './miudezas';
import { CONCRETO, FIBROCIMENTO, GRANITO, PVC, type Sorte, ZINCO, chance, entre, escolher } from './paleta';
import { type Ponto, type Vao, arrumar, retangulo, volume } from './paredes';
import { FORRO, cobertura, platibanda } from './telhados';
import type { Malha } from '../malha';
import { sorteio } from '../ruido';

/** Chapa do letreiro, com a moldura e o nome da loja. */
function letreiro(c: Canteiro, x0: number, x1: number, y: number, z: number): void {
  const { m, r } = c;
  const i = Math.floor(r() * LETREIROS.length);
  const a = acabamento('liso', LETREIROS[i]!.fundo, { aspereza: 0.75, sujeira: 0.5 });
  m.caixa(x0, x1, y, y + 0.75, z, z + 0.12, a, 'fedcb', { topo: y + 0.75 });
  if (!m.simples) escreverLetreiro(m, i, x0 + 0.01, x1 - 0.01, y + 0.04, y + 0.71, z + 0.123);
  m.com({ classe: 'miudo' }, () => {
    const borda: Acabamento = { ...a, tinta: misturarCor(a.tinta, [0.9, 0.9, 0.88], 0.6) };
    for (const [y0, y1] of [[y, y + 0.04], [y + 0.71, y + 0.75]] as const) m.caixa(x0, x1, y0, y1, z + 0.12, z + 0.135, borda, 'fcb');
  });
}

const LONAS = ['#2f6b46', '#8e2f2a', '#27508a', '#b8742a', '#5d6266'].map((c) => acabamento('liso', c, { aspereza: 0.85, sujeira: 0.5 }));
const LONA_CLARA = acabamento('liso', '#e6e0d0', { aspereza: 0.85, sujeira: 0.6 });

/** Toldo de lona em cima das portas, preso na parede em `y`, com a saia na frente. */
function toldo(m: Malha, x0: number, x1: number, y: number, r: Sorte): void {
  const cor = escolher(r, LONAS);
  const listras = !m.simples && chance(r, 0.6);
  const [frente, baixo] = [1.15, y - 0.42];
  const n = listras ? Math.max(3, Math.round((x1 - x0) / 0.32) | 1) : 1;
  for (let i = 0; i < n; i++) {
    const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const lona = i % 2 ? LONA_CLARA : cor;
    m.face([[a, baixo, frente], [b, baixo, frente], [b, y, 0.02], [a, y, 0.02]], lona);
    m.placa(a, b, baixo - 0.2, baixo, frente, lona);
    m.com({ luz: 0.6 }, () => {
      m.face([[b, baixo - 0.012, frente], [a, baixo - 0.012, frente], [a, y - 0.012, 0.02], [b, y - 0.012, 0.02]], lona);
      m.face([[b, baixo - 0.2, frente - 0.006], [a, baixo - 0.2, frente - 0.006], [a, baixo, frente - 0.006], [b, baixo, frente - 0.006]], lona);
    });
  }
  m.com({ classe: 'miudo' }, () => { for (const x of [x0 + 0.02, x1 - 0.02]) m.tubo([x, baixo, 0.02], [x, baixo, frente], 0.014, ZINCO, 5); });
}

/** Atrás da porta entreaberta não há cômodo: só o escuro dele. */
const PENUMBRA = acabamento('liso', '#2a2622', { aspereza: 1 });
/** A porta de aço quase no plano da parede: é ali que o carro encosta. */
const RECUO_PORTA = 0.05;

/** Comércio no alinhamento da calçada: portas de enrolar, marquise e moradia ou sala em cima. */
export function loja(c: Canteiro, contornoSolto?: readonly Ponto[], andaresFixos?: number): void {
  const { m, r, p, largura: L } = c;
  const contorno = arrumar(contornoSolto ?? retangulo(0.01, L - 0.01, -entre(r, 10, 11.5), -0.005));
  const andares = andaresFixos ?? (chance(r, 0.68) ? 2 : 1);
  const e = { ...sortearJanelas(r), tipo: 'correr' as const };
  const piso = c.quintal + 0.06;
  const terreo = 3.35;
  const naRua = (lado: number) => {
    const [a, b] = [contorno[lado]!, contorno[(lado + 1) % contorno.length]!];
    return b[0] - a[0] > 2 && Math.abs(b[1] - a[1]) < (b[0] - a[0]) * 0.8;
  };
  const aco = acabamento('enrolar', escolher(r, ['#a3a6a5', '#8d9390', '#b9b6ab', '#7e8c86']), { sujeira: 0.55 + c.idade * 0.4 });
  m.marcar('loja');
  m.com({ solo: c.quintal }, () => {
    const vitrine = (n: number, x: number, l: number): Vao => ({
      x0: x - l / 2, x1: x + l / 2, y0: piso, y1: piso + 2.62, recuo: RECUO_PORTA,
      desenhar: n === 0 && chance(r, 0.6)
        ? (q, v) => {
          // loja aberta: vidro de fora a fora e porta no meio
          janela({ ...p, esquadria: acabamento('liso', '#8f9294', { aspereza: 0.5, metal: true }) }, r, 'fixa', { peitoril: GRANITO })(q, v);
          q.caixa(v.x0, v.x1, v.y1 - 0.4, v.y1 - 0.34, -0.1, -0.06, acabamento('liso', '#8f9294', { metal: true, aspereza: 0.5 }), 'fcb');
        }
        : enrolar(aco, chance(r, 0.12) ? 0.3 : 0, PENUMBRA),
    });
    const meio = levantar(c, {
      contorno, piso, andares: 1, pe: terreo,
      vaos: (lado, pano) => {
        if (!naRua(lado)) return janelasComuns(c, e, pano).slice(0, 2);
        const l = pano.comprimento;
        const subida = andares > 1 && l > 6;
        const util = l - (subida ? 1.35 : 0) - 0.5;
        const n = Math.max(1, Math.round(util / 3));
        const vaos = Array.from({ length: n }, (_, i) => vitrine(i, 0.25 + (util * (i + 0.5)) / n, util / n - 0.32));
        return subida ? [...vaos, vaoPorta(c, l - 0.8, piso)] : vaos;
      },
    });
    contorno.forEach((a, i) => {
      if (!naRua(i)) return;
      m.entre(a, contorno[(i + 1) % contorno.length]!, (l) => {
        m.caixa(0, l, piso + terreo - 0.03, piso + terreo + 0.09, 0, entre(r, 0.9, 1.3), CONCRETO, 'fedcb', { topo: piso + terreo + 0.09 });
        const fim = l - 0.15 - (andares > 1 && l > 6 ? 1.3 : 0);
        letreiro(c, 0.15, fim, piso + 2.66, 0.0);
        // sorteio à parte: ter toldo não muda o resto da loja
        const lona = sorteio(Math.round((c.idade + l) * 1e4));
        if (chance(lona, 0.45)) toldo(m, 0.15, fim, piso + 2.65, lona);
      });
    });
    let topo = meio;
    if (andares > 1) {
      topo = levantar(c, {
        contorno, piso: meio + 0.05, andares: andares - 1, pe: 2.85, base: 0.05,
        vaos: (lado, pano) => {
          if (!naRua(lado)) return janelasComuns(c, e, { ...pano, andar: pano.andar + 1 });
          const n = Math.max(2, Math.round(pano.comprimento / 2.9));
          return Array.from({ length: n }, (_, i) => vaoJanela(c, e, (pano.comprimento * (i + 0.5)) / n, pano.piso, { l: Math.min(1.9, pano.comprimento / n - 0.6) }));
        },
      });
      const zar = Math.max(...contorno.map((q) => q[1]));
      const xs = contorno.filter((q) => q[1] > zar - 0.3).map((q) => q[0]);
      if (chance(r, 0.8)) arCondicionado(m, Math.min(...xs) + entre(r, 0.1, 0.4), meio + 0.45, zar);
      if (chance(r, 0.5)) arCondicionado(m, Math.max(...xs) - 1.1, meio + 0.3, zar);
    }
    const cume = cobrir(c, contorno, topo, false);
    const cx = contorno.reduce((s, q) => s + q[0], 0) / contorno.length;
    const cz = contorno.reduce((s, q) => s + q[1], 0) / contorno.length;
    if (chance(r, 0.6)) caixaDagua(m, cx + 1, cume - 0.35, cz, r);
    if (chance(r, 0.7)) antena(m, cx - 1.4, cume - 0.4, cz + 1, r);
  });
}

/** Prédio de apartamentos ou salas: janelas repetidas, sacadas empilhadas, faixa de cor e casa de máquinas. */
export function predio(c: Canteiro, contornoSolto?: readonly Ponto[], andaresFixos?: number): void {
  const { m, r, p, largura: L } = c;
  const andares = andaresFixos ?? 6 + Math.floor(r() * 7);
  const solto = Math.min(2.2, L * 0.12);
  const contorno = arrumar(contornoSolto ?? retangulo(solto, L - solto, -entre(r, 13, 15), -3.2));
  const pe = 2.9;
  const e = { ...sortearJanelas(r), grade: false, a: 1.2 };
  const piso = c.quintal + 0.2;
  const faixa = acabamento('reboco', escolher(r, ['#b98a5e', '#a86f4f', '#8d9488', '#cfc6b0', '#7f8b93']), { sujeira: 0.45 });
  const frente = contorno.findIndex((a, i) => {
    const b = contorno[(i + 1) % contorno.length]!;
    return b[0] - a[0] > 2 && a[1] > -9;
  });
  m.marcar('predio');
  m.com({ solo: c.quintal }, () => {
    const sacadas: { lado: number; x: number; l: number }[] = [];
    const topo = levantar(c, {
      contorno, piso, andares, pe,
      parede: (lado) => (lado % 2 ? p.parede : { ...p.parede, sujeira: p.parede.sujeira * 0.8 }),
      vaos: (lado, { andar, comprimento: l, piso: y }) => {
        if (l < 1.6) return [];
        const n = Math.max(1, Math.floor(l / 3.1));
        return Array.from({ length: n }, (_, i): Vao => {
          const x = (l * (i + 0.5)) / n;
          if (lado === frente && andar === 0 && i === Math.floor(n / 2)) return { x0: x - 1.2, x1: x + 1.2, y0: y + 0.02, y1: y + 2.4, recuo: 0.2, desenhar: (q, v) => vidro(q, v.x0, v.x1, v.y0, v.y1, -0.18, r, 0) };
          if (lado === frente && n > 1 && (i === 0 || i === n - 1) && andar > 0) {
            if (andar === 1) sacadas.push({ lado, x, l: Math.min(2.6, l / n - 0.3) });
            return { x0: x - 0.95, x1: x + 0.95, y0: y + 0.05, y1: y + 2.2, recuo: 0.12, desenhar: janela(p, r, 'correr') };
          }
          if (i % 3 === 1 && lado !== frente) return { ...vaoJanela(c, e, x, y, { l: 0.7, a: 0.65, peitoril: 1.5 }), desenhar: janela(p, r, 'basculante') };
          return vaoJanela(c, e, x, y, { l: Math.min(1.7, l / n - 0.7) });
        });
      },
    });
    for (const s of sacadas) {
      m.entre(contorno[s.lado]!, contorno[(s.lado + 1) % contorno.length]!, () => {
        for (let k = 1; k < andares; k++) {
          const y = piso + k * pe;
          m.caixa(s.x - s.l / 2, s.x + s.l / 2, y - 0.14, y, 0, 1.15, CONCRETO, 'fedcb', { topo: y });
          m.caixa(s.x - s.l / 2, s.x + s.l / 2, y, y + 0.98, 1.03, 1.15, faixa, 'ftedc', { topo: y + 0.98 });
          for (const q of [s.x - s.l / 2, s.x + s.l / 2 - 0.1]) m.caixa(q, q + 0.1, y, y + 0.98, 0, 1.03, faixa, 'edc', { topo: y + 0.98 });
        }
      });
    }
    // frisos entre andares, que juntam a sujeira
    for (let k = 1; k < andares; k++) cinta(m, contorno, piso + k * pe - 0.06, piso + k * pe + 0.04, 0.025, { ...faixa, tinta: p.detalhe.tinta });
    cinta(m, contorno, c.quintal - 0.3, piso + 0.9, 0.03, acabamento('pedra', '#a9a49b', { sujeira: 0.5 }));
    const h = 1.0;
    volume(m, contorno, topo, topo + h, faixa, () => [], topo + h);
    platibanda(m, contorno, topo, h, p.parede, CONCRETO);
    cobertura(m, contorno, topo + 0.1, FIBROCIMENTO, 0.03);
    const [cx, cz] = [contorno.reduce((s, q) => s + q[0], 0) / contorno.length, contorno.reduce((s, q) => s + q[1], 0) / contorno.length];
    const casa = retangulo(cx - 1.8, cx + 1.8, cz - 2, cz + 2);
    volume(m, casa, topo, topo + 3.2, p.parede, () => [], topo + 3.2);
    platibanda(m, casa, topo + 3.2, 0.3, p.parede, CONCRETO);
    cobertura(m, casa, topo + 3.22, CONCRETO, 0);
    antena(m, cx + 1.2, topo + 3.4, cz, r);
    // guarita e marquise da entrada
    if (!contornoSolto) {
      m.caixa(L / 2 - 1.8, L / 2 + 1.8, piso + 2.6, piso + 2.78, -3.2, -1.7, CONCRETO, 'fedcb', { topo: piso + 2.78 });
      m.com({ luz: 0.6 }, () => m.piso(L / 2 - 1.8, L / 2 + 1.8, piso + 2.59, -3.2, -1.7, FORRO, true));
      for (const x of [L / 2 - 1.65, L / 2 + 1.65]) m.tubo([x, c.quintal, -1.85], [x, piso + 2.6, -1.85], 0.06, PVC, 8);
    }
  });
}

/** O lado `a`-`b` está em cima do lado `p`-`q`, em qualquer sentido. */
function colinear(p: Ponto, q: Ponto, a: Ponto, b: Ponto): boolean {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [a, b].every(([x, z]) => {
    const [dx, dz] = [x - p[0], z - p[1]];
    const s = (dx * (q[0] - p[0]) + dz * (q[1] - p[1])) / l;
    return Math.abs(dz * (q[0] - p[0]) - dx * (q[1] - p[1])) / l < 0.03 && s > -0.1 && s < l + 0.1;
  });
}

/** Contorno solto, sem lote conhecido: o volume certo no lugar certo, com cara do uso dado. */
export function generica(c: Canteiro, contornoSolto: readonly Ponto[], andares: number, telhaPedida: boolean, colados: readonly number[] = []): void {
  const { m, r } = c;
  const contorno = arrumar(contornoSolto);
  // a parede de divisa não abre janela, e o telhado com beiral por cima do vizinho dá lugar à platibanda
  const deTelha = telhaPedida && !colados.length;
  const cegos = new Set(contorno.flatMap((a, i) => (colados.some((k) => colinear(contornoSolto[k]!, contornoSolto[(k + 1) % contornoSolto.length]!, a, contorno[(i + 1) % contorno.length]!)) ? [i] : [])));
  const e = sortearJanelas(r);
  const piso = c.quintal + 0.2;
  let porta = -1;
  let melhor = -Infinity;
  contorno.forEach((a, i) => {
    const b = contorno[(i + 1) % contorno.length]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // o lado mais virado para a rua e mais perto dela ganha a porta
    const nota = ((b[0] - a[0]) / l) * 6 + (a[1] + b[1]) / 2 + Math.min(l, 6) * 0.3;
    if (l > 2.2 && nota > melhor && !cegos.has(i)) [melhor, porta] = [nota, i];
  });
  m.marcar('casa');
  m.com({ solo: c.quintal }, () => {
    const topo = levantar(c, {
      contorno, piso, andares,
      vaos: (lado, pano) => {
        const comuns = cegos.has(lado) ? [] : janelasComuns(c, e, pano);
        if (lado !== porta || pano.andar > 0) return comuns;
        const x = pano.comprimento / 2;
        return [vaoPorta(c, x, piso), ...comuns.filter((v) => v.x1 < x - 0.6 || v.x0 > x + 0.6)];
      },
    });
    for (let k = 1; k < andares; k++) cinta(m, contorno, piso + k * 2.75 - 0.05, piso + k * 2.75 + 0.05, 0.025, c.p.detalhe);
    cinta(m, contorno, c.quintal - 0.3, piso + 0.2, 0.02, c.p.detalhe);
    const cume = cobrir(c, contorno, topo, deTelha);
    if (chance(r, 0.4)) {
      const q = contorno[0]!;
      const meio = contorno.reduce((s, v): Ponto => [s[0] + v[0] / contorno.length, s[1] + v[1] / contorno.length], [0, 0] as Ponto);
      antena(m, (q[0] + meio[0]) / 2, cume - (deTelha ? 0.8 : 0.4), (q[1] + meio[1]) / 2, r);
    }
  });
}

