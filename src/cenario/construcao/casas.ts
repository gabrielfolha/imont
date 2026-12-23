import { acabamento } from '../camadas';
import { grade } from './aberturas';
import { type Canteiro, cinta, janelasComuns, levantar, sortearJanelas, telhadoDeTelha, vaoJanela, vaoPorta } from './corpo';
import { antena, arCondicionado, caixaDagua, chamine, descida, escada, guardaCorpo, placasSolares, varal, vaso } from './miudezas';
import { CIMENTO_VELHO, CONCRETO, FIBROCIMENTO, MADEIRA_CRUA, TIJOLO, ZINCO, chance, entre } from './paleta';
import { type Ponto, type Vao, retangulo, volume } from './paredes';
import { FORRO, cobertura, duasAguas, platibanda, quatroAguas } from './telhados';

const ESCURO = acabamento('liso', '#2a2622', { aspereza: 1 });
const PISO_GARAGEM = acabamento('cimentado', '#c9c2b6', { baixo: 'cimentadoVelho', falha: 0.4 });

/** Casa térrea de alvenaria: beiral largo, varanda ou garagem coberta debaixo do mesmo telhado. */
export function terrea(c: Canteiro): void {
  const { m, r, p, largura: L } = c;
  const recuo = c.carro ? entre(r, 3.4, 4.4) : entre(r, 2.6, 4.2);
  const piso = c.quintal + entre(r, 0.18, 0.4);
  const [x0, x1] = [entre(r, 0.75, 1.0), L - entre(r, 0.75, 1.0)];
  const [z1, z0] = [-recuo, -recuo - entre(r, 8, 9.5)];
  const e = sortearJanelas(r);
  const naDireita = c.carro ? c.carro[0] + c.carro[1] > L : chance(r, 0.5);
  // o canto aberto: garagem funda no lado do portão, ou varanda rasa
  const [vao, fundura] = c.carro ? [Math.min(3.1, (x1 - x0) * 0.42), 5.3] : [entre(r, 2.4, 3.2), entre(r, 1.3, 1.8)];
  const xg = naDireita ? x1 - vao : x0 + vao;
  const zg = z1 - fundura;
  const contorno: Ponto[] = naDireita
    ? [[x0, z1], [xg, z1], [xg, zg], [x1, zg], [x1, z0], [x0, z0]]
    : [[xg, z1], [x1, z1], [x1, z0], [x0, z0], [x0, zg], [xg, zg]];
  const [frente, fundoVao, doVao] = naDireita ? [0, 2, 1] : [0, 4, 5];
  m.marcar('casa');
  m.com({ solo: c.quintal }, () => {
    const topo = levantar(c, {
      contorno, piso, andares: 1,
      vaos: (lado, pano) => {
        const l = pano.comprimento;
        if (lado === frente) return l > 4.6 ? [vaoJanela(c, e, l * 0.28, piso), vaoJanela(c, e, l * 0.74, piso)] : [vaoJanela(c, e, l / 2, piso, { l: Math.min(2.2, l - 1.2) })];
        if (lado === doVao) return c.carro ? [vaoPorta(c, naDireita ? 1.1 : l - 1.1, piso)] : [];
        if (lado === fundoVao) return c.carro ? [vaoPorta(c, l / 2, piso, 0.85)] : [vaoPorta(c, naDireita ? 0.75 : l - 0.75, piso, 1.0), ...(l > 2.6 ? [vaoJanela(c, e, naDireita ? l - 0.85 : 0.85, piso, { l: 0.95 })] : [])];
        return janelasComuns(c, e, pano);
      },
    });
    cinta(m, contorno, c.quintal - 0.3, piso + entre(r, 0, 0.25), 0.02, p.detalhe);
    // piso e pilares do canto aberto
    const [a, b] = naDireita ? [xg, x1] : [x0, xg];
    m.com({ luz: 0.7 }, () => m.piso(a, b, c.carro ? c.quintal + 0.04 : piso, zg, z1 + 0.1, c.carro ? PISO_GARAGEM : acabamento('cimentado', '#a8674e', { aspereza: 0.7 })));
    if (!c.carro) m.caixa(a, b, c.quintal - 0.2, piso - 0.001, zg, z1 + 0.1, p.detalhe, 'fed');
    const xp = naDireita ? x1 - 0.12 : x0 + 0.12;
    const pes = c.carro ? [z1 - 0.12, z1 - fundura * 0.52] : [z1 - 0.12];
    for (const z of pes) {
      m.caixa(xp - 0.12, xp + 0.12, c.quintal, topo - 0.24, z - 0.12, z + 0.12, p.parede, 'fted', { topo });
      m.caixa(xp - 0.14, xp + 0.14, c.quintal, c.quintal + 0.9, z - 0.14, z + 0.14, acabamento('pedra', '#a9a49b'), 'ftedc');
    }
    m.caixa(a, b, topo - 0.26, topo, z1 - 0.18, z1, p.parede, 'ftb');
    m.caixa(xp - 0.09, xp + 0.09, topo - 0.26, topo, zg, z1 - 0.18, p.parede, 'edb');
    m.com({ luz: 0.5 }, () => m.piso(a, b, topo - 0.02, zg, z1, FORRO, true));
    const t = telhadoDeTelha(c);
    const cheio = retangulo(x0, x1, z0, z1);
    const cume = chance(r, 0.68) ? quatroAguas(m, cheio, topo, t) : duasAguas(m, x0, x1, z0, z1, topo, t, 'x', p.parede);
    if (t.calha) descida(m, naDireita ? x0 + 0.1 : x1 - 0.1, c.quintal, topo, z1, t.beiral);
    if (chance(r, 0.45)) chamine(m, x0 + (x1 - x0) * entre(r, 0.2, 0.8), topo, cume + 0.35, z0 + 2, r);
    if (chance(r, 0.5)) antena(m, x0 + (x1 - x0) * entre(r, 0.3, 0.7), cume - 0.1, (z0 + z1) / 2, r);
    if (chance(r, 0.35)) {
      const n = 4;
      placasSolares(m, (x0 + x1) / 2 - n / 2, topo + 0.15 + (0.9 + t.beiral) * t.caimento, z1 - 0.9, n, 1, t.caimento);
    }
    if (chance(r, 0.35)) arCondicionado(m, naDireita ? x0 + 0.1 : x1 - 0.9, piso + 2.0, z1);
    if (!c.carro && chance(r, 0.7)) vaso(m, naDireita ? xg + 0.35 : xg - 0.35, piso, z1 - 0.35, entre(r, 0.9, 1.3));
  });
}

/** Casa de madeira de tábua em pé com mata-junta, sobre base de tijolo, com varanda na frente. */
export function deMadeira(c: Canteiro): void {
  const { m, r, p, largura: L } = c;
  const recuo = entre(r, 3.6, 5);
  const piso = c.quintal + entre(r, 0.45, 0.7);
  // com portão de carro a casa encosta na outra divisa
  const livre = c.carro ? 2.4 : 0;
  const naDireita = c.carro ? c.carro[0] + c.carro[1] > L : false;
  const [x0, x1] = [entre(r, 0.9, 1.2) + (naDireita ? 0 : livre), L - entre(r, 0.9, 1.2) - (naDireita ? livre : 0)];
  const [z1, z0] = [-recuo - 1.7, -recuo - 8.6];
  const e = { tipo: 'madeira' as const, grade: false, l: 1.05, a: 1.2 };
  const contorno = retangulo(x0, x1, z0, z1);
  const w = x1 - x0;
  m.marcar('casa');
  m.com({ solo: c.quintal }, () => {
    const topo = levantar(c, {
      contorno, piso, andares: 1, pe: 2.65, base: 0,
      vaos: (lado, pano) => {
        if (lado === 0) return [vaoPorta(c, w * 0.5, piso, 0.95), vaoJanela(c, e, w * 0.2, piso, { l: Math.min(1.05, w * 0.17) }), vaoJanela(c, e, w * 0.8, piso, { l: Math.min(1.05, w * 0.17) })];
        const n = Math.max(1, Math.floor(pano.comprimento / 3.4));
        return Array.from({ length: n }, (_, i) => vaoJanela(c, e, (pano.comprimento * (i + 0.5)) / n, piso));
      },
    });
    volume(m, retangulo(x0 - 0.03, x1 + 0.03, z0, z1 + 0.03), c.quintal - 0.4, piso, acabamento('tijolinho', '#c9b8aa', { sujeira: 0.7 }));
    // varanda: assoalho, esteios e guarda-corpo de ripa
    const zv = z1 + 1.7;
    m.caixa(x0, x1, piso - 0.09, piso, z1, zv, acabamento('madeira', '#75593f'), 'fedcb', {});
    for (let i = 0; i < 4; i++) {
      const x = x0 + 0.08 + ((w - 0.16) * i) / 3;
      m.caixa(x - 0.15, x + 0.15, c.quintal - 0.3, piso - 0.09, zv - 0.32, zv - 0.02, acabamento('tijolinho', '#c9b8aa', { sujeira: 0.7 }), 'fted');
      m.caixa(x - 0.055, x + 0.055, piso, topo - 0.1, zv - 0.2, zv - 0.09, p.detalhe, 'fted');
    }
    m.caixa(x0, x1, topo - 0.2, topo - 0.06, zv - 0.2, zv - 0.08, p.detalhe, 'ftb');
    guardaCorpo(m, x0 + 0.1, x0 + (w * 1) / 3 - 0.02, piso, zv - 0.1, p, 'madeira');
    guardaCorpo(m, x0 + (w * 2) / 3 + 0.02, x1 - 0.1, piso, zv - 0.1, p, 'madeira');
    // degraus
    const n = Math.max(2, Math.round((piso - c.quintal) / 0.18));
    for (let i = 0; i < n; i++) m.caixa(x0 + w / 3 + 0.1, x0 + (w * 2) / 3 - 0.1, c.quintal - 0.1, piso - ((i + 1) * (piso - c.quintal)) / (n + 1), zv + i * 0.3, zv + (i + 1) * 0.3, CIMENTO_VELHO, 'fedc');
    const t = { ...telhadoDeTelha(c, 0.4, entre(r, 0.5, 0.62)), beirada: p.detalhe, forro: p.parede };
    const cume = duasAguas(m, x0, x1, z0, zv - 0.4, topo, t, chance(r, 0.55) ? 'z' : 'x', p.parede);
    m.com({ luz: 0.55 }, () => m.piso(x0, x1, topo - 0.03, z1, zv, p.parede, true));
    chamine(m, x0 + w * 0.25, topo, cume + 0.4, z0 + 1.6, r);
    if (chance(r, 0.4)) antena(m, x1 - 0.8, topo + 0.8, z0 + 2.5, r);
    vaso(m, x0 + 0.4, piso, zv - 0.45, 1);
    if (chance(r, 0.6)) vaso(m, x1 - 0.4, piso, zv - 0.5, 1.2);
  });
}

/** Sobrado: garagem ou sala embaixo, quartos em cima com sacada e ar-condicionado; telha ou platibanda. */
export function sobrado(c: Canteiro): void {
  const { m, r, p, largura: L } = c;
  const telha = chance(r, 0.5);
  const recuo = entre(r, 2.2, 3.4);
  const piso = c.quintal + 0.15;
  const lado = telha ? entre(r, 0.7, 0.9) : entre(r, 0.02, 0.6);
  const [x0, x1] = [lado, L - (telha ? lado : entre(r, 0.02, 0.9))];
  const w = x1 - x0;
  const [z1, z0] = [-recuo, -recuo - entre(r, 8, 9.5)];
  const pe = 2.85;
  const e = sortearJanelas(r);
  const naDireita = c.carro ? c.carro[0] + c.carro[1] > L : chance(r, 0.5);
  const espelhar = (x: number) => (naDireita ? w - x : x);
  const balanco = chance(r, 0.6) ? entre(r, 0.6, 1.1) : 0;
  const contorno = retangulo(x0, x1, z0, z1);
  const alto = retangulo(x0, x1, z0, z1 + balanco);
  const [sx0, sx1] = [w * 0.08, w * 0.5];
  const garagem = (v: Vao): void => {
    // boca escura com piso, paredes e fundo de verdade
    const f = -5;
    m.com({ luz: 0.35 }, () => {
      m.piso(v.x0, v.x1, v.y0 + 0.01, f, 0, PISO_GARAGEM);
      m.placa(v.x0, v.x1, v.y0, v.y1, f, p.parede);
      m.piso(v.x0, v.x1, v.y1, f, 0, FORRO, true);
      m.face([[v.x0, v.y0, 0], [v.x0, v.y0, f], [v.x0, v.y1, f], [v.x0, v.y1, 0]], p.parede);
      m.face([[v.x1, v.y0, f], [v.x1, v.y0, 0], [v.x1, v.y1, 0], [v.x1, v.y1, f]], p.parede);
    });
  };
  m.marcar('casa');
  m.com({ solo: c.quintal }, () => {
    const meio = levantar(c, {
      contorno, piso, andares: 1, pe,
      vaos: (i, pano) => {
        if (i !== 0) return janelasComuns(c, e, pano);
        const g = espelhar(w * 0.29);
        const vaos: Vao[] = c.carro ? [{ x0: g - 1.45, x1: g + 1.45, y0: piso + 0.02, y1: piso + 2.35, recuo: 0.14, desenhar: (_, v) => garagem(v) }] : [vaoJanela(c, e, g, piso, { l: Math.min(2.2, w * 0.3) })];
        return [...vaos, vaoPorta(c, espelhar(w * 0.62), piso), ...(w > 6.5 ? [vaoJanela(c, e, espelhar(w * 0.84), piso, { l: 1.1 })] : [])];
      },
    });
    const pisoAlto = meio + 0.12;
    const topo = levantar(c, {
      contorno: alto, piso: pisoAlto, andares: 1, pe, base: 0.12,
      vaos: (i, pano) => {
        if (i !== 0) return janelasComuns(c, e, { ...pano, andar: 1 });
        const g = espelhar(w * 0.29);
        const sacada: Vao = { x0: g - 0.9, x1: g + 0.9, y0: pisoAlto + 0.03, y1: pisoAlto + 2.15, recuo: 0.12, desenhar: (n, v) => vaoJanela(c, { ...e, tipo: 'correr', grade: false }, 0, 0).desenhar!(n, v) };
        return [sacada, vaoJanela(c, e, espelhar(w * 0.76), pisoAlto, { l: Math.min(e.l, w * 0.34) })];
      },
    });
    if (balanco) m.com({ luz: 0.55 }, () => m.piso(x0, x1, meio, z1, z1 + balanco, p.parede, true));
    cinta(m, alto, meio, pisoAlto, 0.03, p.detalhe, [0, 1, 3]);
    cinta(m, contorno, c.quintal - 0.2, c.quintal + entre(r, 0.35, 0.7), 0.02, p.detalhe, [0, 1, 3]);
    // sacada em balanço com guarda-corpo
    const [a, b] = naDireita ? [x0 + w - sx1, x0 + w - sx0] : [x0 + sx0, x0 + sx1];
    const zs = z1 + balanco + 0.95;
    m.caixa(a, b, pisoAlto - 0.14, pisoAlto, z1 + balanco, zs, CONCRETO, 'fedcb', { topo: pisoAlto });
    const tipo = chance(r, 0.35) ? 'alvenaria' : 'ferro';
    guardaCorpo(m, a, b, pisoAlto, zs, p, tipo);
    for (const [x, s] of [[a, 1], [b, -1]] as const) m.em({ x, z: z1 + balanco, dx: 0, dz: 1 }, () => guardaCorpo(m, 0, 0.95, pisoAlto, s > 0 ? 0 : 0.06, p, tipo));
    if (chance(r, 0.4)) varal(m, a + 0.15, b - 0.15, pisoAlto + 1.75, z1 + balanco + 0.5, r);
    if (chance(r, 0.6)) vaso(m, a + 0.3, pisoAlto, zs - 0.3, 0.8);
    if (chance(r, 0.7)) arCondicionado(m, x0 + espelhar(w * 0.94) - (naDireita ? 0 : 0.78), pisoAlto + 0.25, z1 + balanco);
    if (telha) {
      const t = telhadoDeTelha(c);
      const cume = chance(r, 0.7) ? quatroAguas(m, alto, topo, t) : duasAguas(m, x0, x1, z0, z1 + balanco, topo, t, 'x', p.parede);
      if (t.calha) descida(m, naDireita ? x0 + 0.12 : x1 - 0.12, c.quintal, topo, z1 + balanco, t.beiral);
      if (chance(r, 0.5)) antena(m, x0 + w * 0.6, cume - 0.1, (z0 + z1) / 2, r);
    } else {
      const h = entre(r, 0.5, 1.0);
      volume(m, alto, topo, topo + h, p.parede, () => [], topo + h);
      platibanda(m, alto, topo, h, p.parede, CONCRETO);
      cobertura(m, alto, topo + 0.06, FIBROCIMENTO, 0.05);
      caixaDagua(m, x0 + w * entre(r, 0.25, 0.75), topo + 0.45, z0 + 2.2, r);
      if (chance(r, 0.6)) antena(m, x0 + w * entre(r, 0.3, 0.7), topo + 0.4, z0 + 4, r);
    }
    if (chance(r, 0.3)) grade(m, x0 + espelhar(w * 0.76) - e.l / 2, x0 + espelhar(w * 0.76) + e.l / 2, pisoAlto + 1, pisoAlto + 1 + e.a, z1 + balanco + 0.03, p.ferro);
  });
}

/** Obra parada: esqueleto de concreto, tijolo à vista, vão sem janela e a espera de ferro apontando para cima. */
export function obra(c: Canteiro): void {
  const { m, r, largura: L } = c;
  const recuo = entre(r, 1.6, 2.6);
  const [x0, x1] = [0.05, L - (L > 7.5 ? 1.35 : 0.05)];
  const [z1, z0] = [-recuo, -recuo - 8];
  const w = x1 - x0;
  const piso = c.quintal + 0.12;
  const pe = 2.8;
  const e = { tipo: 'correr' as const, grade: true, l: 1.4, a: 1.1 };
  const buraco = (v: Vao): void => m.com({ luz: 0.12 }, () => m.placa(v.x0 - 0.6, v.x1 + 0.6, v.y0 - 0.5, v.y1 + 0.4, -1.4, ESCURO));
  const contorno = retangulo(x0, x1, z0, z1);
  m.marcar('casa');
  m.com({ solo: c.quintal }, () => {
    const topo = levantar(c, {
      contorno, piso, andares: 2, pe,
      parede: () => TIJOLO,
      vaos: (lado, { andar, comprimento: l, piso: y }) => {
        if (lado === 0 && andar === 0) return [vaoPorta(c, l * 0.2, y), vaoJanela(c, e, l * 0.66, y)];
        const n = lado === 0 ? 2 : Math.max(1, Math.floor(l / 3.6));
        return Array.from({ length: n }, (_, i): Vao => {
          const x = (l * (i + 0.5)) / n;
          return andar === 0 ? vaoJanela(c, e, x, y, { l: 1.1 }) : { x0: x - 0.7, x1: x + 0.7, y0: y + 1, y1: y + 2.1, recuo: 0.14, desenhar: (_m, v) => buraco(v) };
        });
      },
    });
    // pilares e vigas aparentes, com a massa mal desempenada
    const bruto = acabamento('concreto', '#b5b1a6', { sujeira: 0.6, baixo: 'mofo', falha: 0.25 });
    m.entre([x0, z1], [x1, z1], (l) => {
      for (const x of [0, l * 0.42, l - 0.16]) m.caixa(x, x + 0.16, c.quintal - 0.3, topo, 0, 0.018, bruto, 'fed', { topo });
      for (const y of [piso + pe - 0.22, topo - 0.22]) m.caixa(0, l, y, y + 0.24, 0, 0.022, bruto, 'fcb', { topo: y + 0.24 });
    });
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) for (const y of [piso + pe - 0.22, topo - 0.22]) m.caixa(Math.min(x, x + s * 0.02), Math.max(x, x + s * 0.02), y, y + 0.24, z0, z1, bruto, 'edcb');
    m.caixa(x0 - 0.1, x1 + 0.1, topo, topo + 0.12, z0 - 0.1, z1 + 0.25, bruto, 'ftedcb', { topo: topo + 0.12 });
    // espera de ferro para o andar que nunca veio
    const ferrugem = acabamento('liso', '#5a3322', { aspereza: 1 });
    m.com({ classe: 'miudo' }, () => {
      for (const x of [x0 + 0.1, x0 + w * 0.42, x1 - 0.1]) for (const z of [z1 - 0.1, z0 + 0.1]) {
        for (const [dx, dz] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]] as const) {
          m.tubo([x + dx, topo + 0.1, z + dz], [x + dx * entre(r, 0.4, 2.4), topo + entre(r, 0.75, 1.05), z + dz * entre(r, 0.4, 2.4)], 0.007, ferrugem, 3);
        }
      }
    });
    caixaDagua(m, x0 + w * 0.7, topo + 0.12, z0 + 1.6, r);
    for (const x of [x0 + 0.5, x0 + w * 0.6]) m.tubo([x, topo + 0.1, z1 - 2.2], [x, topo + 1.55, z1 - 2.2], 0.03, MADEIRA_CRUA, 5);
    varal(m, x0 + 0.5, x0 + w * 0.6, topo + 1.5, z1 - 2.2, r);
    if (L > 7.5) escada(m, x1 + 0.12, x1 + 1.05, c.quintal, piso + pe, z1 - 0.6, bruto, ZINCO);
    antena(m, x0 + 0.6, topo + 0.2, z1 - 1.4, r);
  });
}

