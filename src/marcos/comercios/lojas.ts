import { type Acabamento, type Camada, acabamento } from '../../cenario/camadas';
import { arCondicionado, chamine, vaso } from '../../cenario/construcao/miudezas';
import { CONCRETO, GRANITO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import type { Vao } from '../../cenario/construcao/paredes';
import type { Interior } from '../interiores';
import type { Aviso, Icone } from '../nomes';
import { levantarCasco, marcarPorta, nivelar, reboco } from '../obra';
import {
  ACM, ALUMINIO, BRANCO, type Obra, PRETO, anotarSolido, bandeira, bandeiraDeVento, embasamento, escrever, fachadaDeVidro, janelaAlta, legivel, marquise, mesaDeBar, painel, portaDeAco, subida, toldo, vagasNaFrente,
} from '../pecas';

/** Jeitos de frente que se vê na cidade: caixa de chapa, parede pintada com toldo, marquise de concreto e moldura saltada. */
type Modo = 'chapa' | 'toldo' | 'marquise' | 'moldura';

export interface EstiloLoja {
  interior: Interior;
  /** Sem desenho quando só se sabe o nome da loja. */
  icone?: Icone;
  /** Fundo do letreiro, letra e segunda cor da casa. */
  marcas: readonly (readonly [fundo: string, letra: string, detalhe: string])[];
  modos: readonly Modo[];
  /** Parede da frente fora do letreiro. */
  frente?: readonly (readonly [Camada, string])[];
  mureta?: number;
  avisos: readonly Aviso[];
  /** Placa saindo da parede. */
  bandeira?: number;
  /** Chance de bandeira de vento na calçada. */
  vento?: number;
  extras?(o: Obra, f: FrentePronta): void;
}

export interface FrentePronta {
  piso: number;
  pe: number;
  porta: readonly [number, number];
  marca: readonly [string, string, string];
  modo: Modo;
  /** Altura da laje de cobertura. */
  topo: number;
  /** Já tem vaga na frente. */
  comVagas: boolean;
}

export function lojaDeRua(o: Obra, e: EstiloLoja): void {
  const { m, r, L } = o;
  const marca = escolher(r, e.marcas);
  const modo = escolher(r, e.modos);
  const portaL = Math.min(L - 0.6, L > 6 ? 1.9 : 1.6);
  const { piso, porta, baixo } = nivelar(o, 0, L, portaL, escolher(r, [0.5, 0.5, 0.12, 0.85]));
  const pe = entre(r, 3.5, 3.9);
  const vidroAlto = modo === 'chapa' || modo === 'moldura' ? 2.75 : 2.55;
  const [camada, tom] = escolher(r, e.frente ?? [['reboco', '#ddd6c6'], ['reboco', '#c9cbc6'], ['reboco', '#d8c7a6'], ['reboco', '#b9c2c4']]);
  const frente: Acabamento = acabamento(camada, camada === 'tijolinho' || camada === 'pedra' ? '#ffffff' : tom, { sujeira: 0.3 + o.c.idade * 0.3 });
  const esquadria = escolher(r, [ALUMINIO, ALUMINIO, PRETO, BRANCO]);
  const vaos: Vao[] = [];
  const vitrine = (x0: number, x1: number, comPorta: boolean, mureta = e.mureta ?? 0) => {
    vaos.push({ x0, x1, y0: piso, y1: piso + vidroAlto, recuo: modo === 'moldura' ? 0.45 : 0.18, desenhar: fachadaDeVidro(o, { interior: e.interior, sala: [0.2, L - 0.2], piso, esquadria, porta: comPorta ? porta : undefined, mureta, acabamentoMureta: { ...frente, sujeira: 0.5 } }) });
  };
  const quina = modo === 'moldura' ? 0.5 : 0.28;
  if (modo === 'chapa' || modo === 'moldura' || L < 5.5) vitrine(quina, L - quina, true);
  else {
    // parede entre os vãos: a porta tem o seu, as vitrines ficam dos lados, e às vezes um vão baixa a porta de aço
    const [p0, p1] = [Math.max(quina, porta[0] - 0.25), Math.min(L - quina, porta[1] + 0.25)];
    vitrine(p0, p1, true, 0);
    for (const [a, b] of [[quina, p0 - 0.4], [p1 + 0.4, L - quina]] as const) {
      const n = Math.max(1, Math.round((b - a) / 3.4));
      if (b - a < 1.1) continue;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [a + ((b - a) * i) / n + (i ? 0.2 : 0), a + ((b - a) * (i + 1)) / n - (i < n - 1 ? 0.2 : 0)];
        if (chance(r, 0.16)) vaos.push({ x0, x1, y0: piso, y1: piso + vidroAlto, recuo: 0.14, desenhar: portaDeAco(o) });
        else vitrine(x0, x1, false, Math.max(e.mureta ?? 0, 0.45));
      }
    }
  }
  const soUm = o.andares === 1;
  const letreiroH = entre(r, 0.95, 1.25);
  const platibanda = soUm ? Math.max(0.35, letreiroH + (vidroAlto + 0.22) - pe + entre(r, 0.1, 0.5)) : entre(r, 0.6, 1);
  const parede = modo === 'toldo' || modo === 'marquise' ? frente : reboco(escolher(r, ['#e6e1d4', '#d9d8d2', '#e3cd9e', '#bccbd1', '#d9a988', '#b9cbb4']), 0.35 + o.c.idade * 0.3);
  // andar de cima: janelas soltas, fita de ponta a ponta ou fita atrás de lâminas de cor
  const alto = escolher(r, ['janelas', 'janelas', 'fita', 'laminas'] as const);
  const topo = levantarCasco(o, {
    piso, pe, terreo: frente, parede, vaosTerreo: vaos, platibanda,
    esquina: { interior: e.interior, marca, vidro: vidroAlto, letreiro: letreiroH, texto: o.nome, marquise: modo === 'marquise' },
    vaosCima(_, y, l) {
      if (alto !== 'janelas') return [{ x0: 0.6, x1: l - 0.6, y0: y + 0.95, y1: y + 2.35, recuo: 0.16, desenhar: janelaAlta(o, esquadria, Math.max(2, Math.round(l / 1.2)), GRANITO) }];
      const n = Math.max(1, Math.round(l / 3));
      const w = Math.min(1.8, l / n - 0.7);
      return Array.from({ length: n }, (_v, i): Vao => ({ x0: (l * (i + 0.5)) / n - w / 2, x1: (l * (i + 0.5)) / n + w / 2, y0: y + 1.05, y1: y + 2.3, recuo: 0.13, desenhar: janelaAlta(o, o.c.p.esquadria, 2, GRANITO) }));
    },
  });
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2);
  if (!soUm) {
    // sobrado: friso em cada laje e colunas nas pontas, na cor de contraste; às vezes moldura em volta das janelas
    const contraste = reboco(escolher(r, ['#f0ece0', '#f0ece0', '#8f6a4a', '#6f8794', '#a8553c']), 0.35);
    const fim = topo + platibanda;
    // com o letreiro pintado na parede, o friso de baixo passaria por cima das letras
    for (let a = modo === 'marquise' ? 2 : 1; a <= o.andares; a++) m.caixa(0, L, piso + pe + (a - 1) * 2.95 - 0.1, piso + pe + (a - 1) * 2.95 + 0.1, 0, 0.07, contraste, 'fcb');
    if (chance(r, 0.6)) for (const [a, b] of [[0, 0.32], [L - 0.32, L]] as const) m.caixa(a, b, piso + pe, fim, 0, 0.09, contraste, 'fed', { topo: fim });
    if (alto === 'laminas') {
      const lamina = ACM(escolher(r, [marca[2], '#8d6440', '#e6e3da']), 0.3);
      const n = Math.round((L - 1.4) / 0.62);
      for (let a = 1; a < o.andares; a++) for (let i = 0; i <= n; i++) {
        const [xl, yl] = [0.7 + ((L - 1.4) * i) / n, piso + pe + (a - 1) * 2.95];
        m.caixa(xl - 0.04, xl + 0.04, yl + 0.7, yl + 2.6, 0.07, 0.32, lamina, m.simples ? 'fe' : 'fedbc');
      }
    }
  }
  embasamento(o, piso, baixo, 0.03, acabamento('pedra', '#a29c90', { sujeira: 0.6 }));

  // letreiro
  const [fundo, letra, detalhe] = marca;
  const chapa = ACM(fundo);
  const y0 = piso + vidroAlto + (modo === 'marquise' ? 0.36 : 0.1);
  const y1 = y0 + letreiroH;
  const brilho = chance(r, 0.7) ? 0.9 : 0.25;
  const texto = (x0: number, x1: number, a: number, b: number, z: number, relevo: number, c: string = letra) => escrever(o, o.nome, x0, x1, a, b, z, c, { icone: e.icone, brilho, relevo });
  if (modo === 'chapa') {
    painel(o, -0.04, L + 0.04, y0, y1, 0, 0.32, chapa);
    m.caixa(-0.04, L + 0.04, y0 - 0.07, y0, 0, 0.34, ACM(detalhe), 'fedb');
    texto(0.5, L - 0.5, y0 + letreiroH * 0.17, y1 - letreiroH * 0.17, 0.325, 0.05);
  } else if (modo === 'moldura') {
    const s = 0.4;
    painel(o, 0, L, y0, y1, 0, s, chapa);
    for (const [a, b] of [[0, 0.5], [L - 0.5, L]] as const) {
      m.caixa(a, b, baixo - 0.2, y0, 0, s, ACM(detalhe), 'fed');
      anotarSolido(o, a, b, baixo - 0.2, y0, 0, s);
    }
    texto(0.7, L - 0.7, y0 + letreiroH * 0.16, y1 - letreiroH * 0.16, s + 0.005, 0.06);
  } else if (modo === 'marquise') {
    marquise(o, 0, L, y0 - 0.3, Math.min(1.5, 1 + o.recuo), 0.16, CONCRETO);
    texto(0.4, Math.min(L - 0.3, 0.4 + letreiroH * 11), y0 + letreiroH * 0.12, y1 - letreiroH * 0.2, 0.01, 0.06, legivel(parede, letra, fundo, detalhe));
  } else {
    const larg = Math.min(L - 0.6, Math.max(4, L * 0.75));
    const xe = (L - larg) / 2;
    m.caixa(xe, xe + larg, y0 + 0.12, y1, 0, 0.12, chapa, 'fedcb', { topo: y1 });
    m.com({ classe: 'miudo' }, () => { for (const y of [y0 + 0.12, y1 - 0.05]) m.caixa(xe, xe + larg, y, y + 0.05, 0.12, 0.14, ACM(detalhe), 'fcb'); });
    texto(xe + 0.25, xe + larg - 0.25, y0 + 0.12 + letreiroH * 0.13, y1 - letreiroH * 0.13, 0.125, 0);
    const cores = [fundo, chance(r, 0.6) ? '#e6e0d2' : fundo] as const;
    if (chance(r, 0.5)) toldo(m, quina - 0.1, L - quina + 0.1, y0 + 0.1, entre(r, 1.0, 1.4), cores);
    else for (const v of vaos) toldo(m, v.x0 - 0.1, v.x1 + 0.1, y0 + 0.1, 1.05, cores);
  }
  if (e.icone && e.bandeira && chance(r, e.bandeira)) bandeira(o, porta[0] > L / 2 ? 0.35 : L - 0.35, y1 + 0.15, modo === 'moldura' ? 0.4 : modo === 'chapa' ? 0.32 : 0, chapa, e.icone, letra);
  const patio = escolher(r, [acabamento('bloquete', '#ffffff', { sujeira: 0.3 }), acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.22 }), acabamento('asfaltoVelho', '#ffffff')]);
  const comVagas = vagasNaFrente(o, 0, L, porta, patio);

  // adesivos na vitrine e cartaz na parede
  if (!m.simples) m.com({ classe: 'miudo' }, () => {
    const zv = modo === 'moldura' ? -0.43 : -0.16;
    const livres = [[quina + 0.2, porta[0] - 0.3], [porta[1] + 0.3, L - quina - 0.2]].filter(([a, b]) => b! - a! > 1.2) as [number, number][];
    livres.forEach(([a, b], i) => {
      const t = e.avisos[(i + Math.floor(r() * e.avisos.length)) % e.avisos.length]!;
      escrever(o, t, a, Math.min(b, a + 2.6), piso + 1.72, piso + 1.98, zv, '#f4f1e8', { lado: 'esquerda' });
    });
    if (livres[0] && chance(r, 0.3)) {
      const [a] = livres[0];
      m.placa(a, a + 0.42, piso + 0.95, piso + 1.55, zv + 0.004, ACM(chance(r, 0.5) ? '#d9b32c' : '#c5372c'));
      escrever(o, 'PROMOÇÃO', a + 0.03, a + 0.39, piso + 1.2, piso + 1.5, zv + 0.01, '#ffffff');
    }
  });
  if (!m.simples && o.andares > 1 && chance(r, 0.7)) arCondicionado(m, chance(r, 0.5) ? 0.15 : L - 1, piso + pe + 0.35 + (o.andares > 2 ? 2.95 : 0), 0);
  // o que fica na calçada vale também na versão de longe: não se desenha, mas é dela que sai a física
  e.extras?.(o, { piso, pe, porta, marca, modo, topo, comVagas });
  // bandeira de vento ou vaso ao lado da porta
  const bx = porta[1] + 0.75 < L - 0.3 ? porta[1] + 0.75 : porta[0] - 0.75;
  if (comVagas || o.livre < 1.4 || bx < 0.3) return;
  if (e.icone && e.vento && chance(o.sorteRua, e.vento)) bandeiraDeVento(o, bx, 0.55, fundo, e.icone, letra);
  else if (chance(o.sorteRua, 0.25)) {
    const [y, k] = [o.chao(bx, 0.3), entre(o.sorteRua, 0.9, 1.3)];
    anotarSolido(o, bx - 0.17 * k, bx + 0.17 * k, y, y + 0.39 * k, 0.32 - 0.17 * k, 0.32 + 0.17 * k);
    if (!m.simples) vaso(m, bx, y, 0.32, k);
  }
}

/** Mesas na faixa livre, se houver, sem entupir a porta. */
function mesas(o: Obra, f: FrentePronta, tom: string): void {
  if (f.comVagas || o.livre < 1.7) return;
  // na calçada a mesa encosta na parede e deixa passar
  const z = o.recuo < 1.7 ? 0.45 : 0.95;
  for (let x = 0.95; x < o.L - 0.9; x += 2.1) if (x < f.porta[0] - 1.1 || x > f.porta[1] + 1.1) mesaDeBar(o, x, o.chao(x, z) + 0.015, z, tom);
}

const CLAROS = [['reboco', '#eae6da'], ['reboco', '#dcddd8']] as const;
/** Cores de parede de comércio de cidade do interior. */
const CORES = [['reboco', '#eae6da'], ['reboco', '#bcd0d9'], ['reboco', '#ebc78a'], ['reboco', '#e0a07c'], ['reboco', '#aecbb4'], ['reboco', '#ead68e'], ['reboco', '#d9b0a4'], ['pastilha', '#c9d3d6']] as const;

export const ESTILOS = {
  padaria: {
    interior: 'padaria', icone: 'pao', mureta: 0.5, bandeira: 0.5,
    marcas: [['#7a2f1d', '#f6e3b8', '#e0a63a'], ['#e3a62f', '#4a2412', '#7a3a1d'], ['#4b2b1a', '#f2d9a4', '#c98a3a'], ['#f1e6cf', '#8c2f1c', '#c98a3a'], ['#2f4a35', '#f3e4bd', '#d4a24a']],
    modos: ['toldo', 'toldo', 'marquise', 'chapa', 'moldura'],
    frente: [['reboco', '#e6d3ab'], ['tijolinho', '#ffffff'], ['reboco', '#d9b98c'], ['pastilha', '#d9c7a4'], ['madeira', '#a77a4e']],
    avisos: ['PÃO QUENTE TODA HORA', 'BOLOS E SALGADOS', 'CAFÉ COLONIAL'],
    extras(o, f) {
      const { m, r, L } = o;
      if (!m.simples && chance(r, 0.8)) chamine(m, entre(r, 1.2, L - 1.2), f.topo - 0.1, f.topo + 2.1, -3.2, r);
      mesas(o, f, '#e9e4d8');
      // cavalete com a promessa do dia
      if (!f.comVagas && o.livre > 1.4) cavalete(o, f.porta[0] > L / 2 ? f.porta[0] - 0.9 : f.porta[1] + 0.9, 'PÃO QUENTE TODA HORA');
    },
  },
  farmacia: {
    interior: 'farmacia', icone: 'cruz', bandeira: 1, vento: 0.35,
    marcas: [['#1d7a4f', '#ffffff', '#e8ece9'], ['#c42d2a', '#ffffff', '#f2f0ea'], ['#eef0ee', '#1c7a50', '#1c7a50'], ['#1f5fa0', '#ffffff', '#e4482f'], ['#f0efe9', '#c22c2a', '#24497a']],
    modos: ['chapa', 'chapa', 'moldura', 'marquise'],
    frente: CLAROS,
    avisos: ['MEDICAMENTOS E PERFUMARIA', 'ENTREGA GRÁTIS', '24 HORAS'],
    extras(o, f) {
      // rampa com corrimão, que farmácia sempre tem
      const { m } = o;
      const x = f.porta[1] + 0.25;
      if (x + 0.1 > o.L) return;
      const y = o.chao(x, 0.4);
      anotarSolido(o, x - 0.025, x + 0.025, y, y + 0.92, 0.05, 0.9);
      m.com({ classe: 'miudo' }, () => {
        for (const z of [0.12, 0.85]) m.tubo([x, y, z], [x, y + 0.9, z], 0.022, ALUMINIO, 6);
        m.tubo([x, y + 0.9, 0.05], [x, y + 0.9, 0.9], 0.022, ALUMINIO, 6);
      });
    },
  },
  restaurante: {
    interior: 'restaurante', icone: 'garfo', mureta: 0.6, bandeira: 0.3,
    marcas: [['#5b2a1a', '#f2d9a0', '#c98a3a'], ['#2e4430', '#f0e2be', '#c98a3a'], ['#8b1f1f', '#f7ead0', '#e0b04a'], ['#23272a', '#e8b04a', '#8c4a28']],
    modos: ['toldo', 'marquise', 'moldura', 'toldo'],
    frente: [['tijolinho', '#ffffff'], ['madeira', '#8d6440'], ['reboco', '#d9b98c'], ['pedra', '#ffffff'], ['reboco', '#b5764a']],
    avisos: ['BUFFET POR QUILO', 'MARMITEX'],
    extras(o, f) {
      if (!o.m.simples && chance(o.r, 0.9)) chamine(o.m, entre(o.r, 1, o.L - 1), f.topo - 0.1, f.topo + 1.8, -4, o.r);
      mesas(o, f, '#7a4a2a');
      if (!f.comVagas && o.livre > 1.4) cavalete(o, f.porta[0] > o.L / 2 ? f.porta[0] - 0.9 : f.porta[1] + 0.9, 'BUFFET POR QUILO');
    },
  },
  lanchonete: {
    interior: 'lanchonete', icone: 'lanche', bandeira: 0.4,
    marcas: [['#d8341f', '#ffe08a', '#f0b52c'], ['#f0b52c', '#8a1f14', '#d8341f'], ['#e4682a', '#ffffff', '#3a2a22'], ['#23242a', '#ffd34a', '#d8341f']],
    modos: ['toldo', 'chapa', 'marquise', 'toldo'],
    frente: [['reboco', '#e8c36a'], ['reboco', '#e3dccb'], ['pastilha', '#d9584a'], ['reboco', '#d97a4a']],
    avisos: ['PASTEL E CALDO DE CANA', 'SORVETES', 'MARMITEX'],
    extras(o, f) {
      mesas(o, f, escolher(o.r, ['#d9b52c', '#c23a2c', '#e6e2d8']));
    },
  },
  banco: {
    interior: 'banco', icone: 'cifrao', bandeira: 0.6,
    marcas: [['#1f4e86', '#ffffff', '#e8b32c'], ['#23684a', '#ffffff', '#d9dedb'], ['#6d2b5e', '#ffffff', '#e4e0e6'], ['#dfe2e3', '#1f4e86', '#e8702a']],
    modos: ['moldura', 'chapa', 'moldura'],
    frente: [['pastilha', '#c9ced1'], ['reboco', '#d3d5d3'], ['concreto', '#dcdad3']],
    avisos: ['CAIXA ELETRÔNICO', '24 HORAS'],
    extras(o, f) {
      // floreiras de concreto que ninguém passa por cima de carro
      const { m } = o;
      for (const x of [f.porta[0] - 1.1, f.porta[1] + 1.1]) {
        if (f.comVagas || o.recuo < 1.2 || x < 0.5 || x > o.L - 0.5) continue;
        const y = o.chao(x, 0.9);
        anotarSolido(o, x - 0.4, x + 0.4, y, y + 0.55, 0.5, 1.3);
        if (m.simples) continue;
        m.caixa(x - 0.4, x + 0.4, y, y + 0.55, 0.5, 1.3, CONCRETO, 'ftedc');
        m.piso(x - 0.34, x + 0.34, y + 0.56, 0.56, 1.24, acabamento('grama'));
      }
    },
  },
  roupa: {
    interior: 'roupa', icone: 'cabide', bandeira: 0.25, vento: 0.2,
    marcas: [['#262426', '#f1e6d6', '#c9a46a'], ['#efe9df', '#3a2a2c', '#b98a8a'], ['#8a2f4a', '#fbeef0', '#e8d9c4'], ['#1f3f4a', '#f2ede0', '#d9a441'], ['#d9d2c4', '#7a2f2a', '#7a2f2a']],
    modos: ['moldura', 'chapa', 'marquise', 'toldo'],
    frente: [['reboco', '#e2dcd0'], ['madeira', '#b08a62'], ['pastilha', '#d8d4cb'], ['reboco', '#c9b6a6']],
    avisos: ['PROMOÇÃO', 'LIQUIDA TUDO', 'EM 10X SEM JUROS'],
  },
  moveis: {
    interior: 'moveis', icone: 'sofa', bandeira: 0.2, vento: 0.5,
    marcas: [['#e08a1f', '#ffffff', '#5a2f14'], ['#b3261f', '#ffffff', '#f0c23a'], ['#24477a', '#ffe27a', '#d8402a'], ['#5a3a24', '#f3e4c8', '#c98a3a']],
    modos: ['chapa', 'marquise', 'chapa', 'moldura'],
    frente: CORES,
    avisos: ['EM 10X SEM JUROS', 'ENTREGA GRÁTIS', 'LIQUIDA TUDO'],
  },
  clinica: {
    interior: 'recepcao', icone: 'coracao', bandeira: 0.3, mureta: 0.5,
    marcas: [['#e9eeee', '#2a7f8a', '#2a7f8a'], ['#2a7f8a', '#ffffff', '#dfe9e9'], ['#dfe7ee', '#2b5a8c', '#7fb0c9'], ['#eef0ea', '#4f7a3f', '#8fb07a']],
    modos: ['chapa', 'moldura', 'marquise'],
    frente: [['reboco', '#e6e6e0'], ['pastilha', '#dfe3e3'], ['reboco', '#d3dcdc'], ['madeira', '#b0895f']],
    avisos: ['RECEPÇÃO', 'CLIENTES'],
  },
  salao: {
    interior: 'salao', icone: 'tesoura', mureta: 0.4, bandeira: 0.3,
    marcas: [['#1f2226', '#f0ead8', '#b5342f'], ['#5b4a63', '#f6e6ee', '#d9a4b8'], ['#e9d9d4', '#7a3a4a', '#7a3a4a'], ['#24477a', '#ffffff', '#c23a2c']],
    modos: ['toldo', 'chapa', 'marquise', 'moldura'],
    frente: [['reboco', '#e2c7c4'], ['tijolinho', '#ffffff'], ['reboco', '#8fa9b5'], ['madeira', '#8d6440']],
    avisos: ['CORTE E BARBA', 'CABELEIREIRO'],
    extras(o, f) {
      if (!o.nome.startsWith('Barbearia')) return;
      // poste listrado do barbeiro
      const { m } = o;
      const [x, y] = [f.porta[1] + 0.6 < o.L ? f.porta[1] + 0.44 : f.porta[0] - 0.44, f.piso + 1.5];
      m.com({ classe: 'miudo' }, () => {
        for (let i = 0; i < 9; i++) m.tubo([x, y + i * 0.08, 0.16], [x, y + (i + 1) * 0.08, 0.16], 0.07, ACM(['#e9e6de', '#b5342f', '#e9e6de', '#24477a'][i % 4]!), 7);
        for (const yy of [y - 0.05, y + 0.72]) m.caixa(x - 0.09, x + 0.09, yy, yy + 0.06, 0, 0.25, PRETO, 'fedcb');
      });
    },
  },
  papelaria: {
    interior: 'papelaria', icone: 'lapis', bandeira: 0.3,
    marcas: [['#24477a', '#ffe27a', '#d8402a'], ['#d8402a', '#ffffff', '#f0c23a'], ['#f0c23a', '#24477a', '#24477a'], ['#2f7a5a', '#ffffff', '#f0c23a']],
    modos: ['chapa', 'marquise', 'toldo'],
    frente: [['reboco', '#dfe3e6'], ['reboco', '#e8d49a'], ['reboco', '#a9c0cc']],
    avisos: ['XEROX E IMPRESSÃO', 'PAPELARIA', 'PROMOÇÃO'],
  },
  celulares: {
    interior: 'celulares', icone: 'celular', bandeira: 0.5, vento: 0.7,
    marcas: [['#1f2f3f', '#8fd0e8', '#e8702a'], ['#e8702a', '#ffffff', '#1f2226'], ['#5a2f8a', '#ffffff', '#f0c23a'], ['#e9ebec', '#1f5fa0', '#1f5fa0']],
    modos: ['chapa', 'chapa', 'moldura', 'marquise'],
    frente: CORES,
    avisos: ['CONSERTO NA HORA', 'CELULARES', 'EM 10X SEM JUROS'],
  },
  otica: {
    interior: 'otica', icone: 'oculos', bandeira: 0.6, vento: 0.4,
    marcas: [['#f1efe8', '#8a2f2a', '#8a2f2a'], ['#1f4a5a', '#f2ede0', '#c9a46a'], ['#c42d2a', '#ffffff', '#f2f0ea'], ['#26282b', '#e0b04a', '#e0b04a']],
    modos: ['moldura', 'chapa', 'marquise'],
    frente: [['pastilha', '#d8d4cb'], ['reboco', '#e6e1d3'], ['madeira', '#b08a62']],
    avisos: ['LENTES NA HORA', 'ÓTICA', 'EM 10X SEM JUROS'],
  },
  loterica: {
    interior: 'loterica', icone: 'trevo', bandeira: 0.8,
    marcas: [['#245a8f', '#ffffff', '#e8702a'], ['#e8702a', '#ffffff', '#245a8f'], ['#2f7a4a', '#ffe27a', '#ffe27a']],
    modos: ['chapa', 'marquise', 'chapa'],
    frente: CORES,
    avisos: ['JOGOS E BOLÕES', 'PAGUE SUAS CONTAS AQUI'],
  },
  bar: {
    interior: 'bar', icone: 'copo', mureta: 0.7, bandeira: 0.3,
    marcas: [['#d9a41f', '#4a2412', '#b5342f'], ['#b5342f', '#ffe08a', '#d9a41f'], ['#23352a', '#f0d28a', '#c98a3a'], ['#3a2a22', '#f0b52c', '#b5342f']],
    modos: ['toldo', 'marquise', 'toldo'],
    frente: [['reboco', '#d98a4a'], ['reboco', '#5f8f7a'], ['tijolinho', '#ffffff'], ['pastilha', '#5f7f9a'], ['reboco', '#d9b34a']],
    avisos: ['CERVEJA GELADA', 'SINUCA', 'PASTEL E CALDO DE CANA'],
    extras(o, f) {
      mesas(o, f, escolher(o.r, ['#d9b52c', '#c23a2c', '#e6e2d8']));
      if (!f.comVagas && o.livre > 1.4) cavalete(o, f.porta[0] > o.L / 2 ? f.porta[0] - 0.9 : f.porta[1] + 0.9, 'CERVEJA GELADA');
    },
  },
  petshop: {
    interior: 'petshop', icone: 'pata', bandeira: 0.5,
    marcas: [['#3f8f86', '#ffffff', '#f0b52c'], ['#f0b52c', '#3a2a5a', '#3f8f86'], ['#6a3f8a', '#ffffff', '#f0b52c'], ['#e9eeec', '#2f7a72', '#2f7a72']],
    modos: ['chapa', 'toldo', 'marquise'],
    frente: [['reboco', '#a9d0c4'], ['reboco', '#e9d99a'], ['reboco', '#c9b6d6'], ['reboco', '#e4dfd2']],
    avisos: ['BANHO E TOSA', 'RAÇÃO A GRANEL'],
    extras(o, f) {
      const x = livreNaParede(o, f, 0.9);
      if (x === null) return;
      // casinha de cachorro à venda na calçada
      const { m } = o;
      const y = o.chao(x + 0.45, 0.4) + 0.01;
      anotarSolido(o, x - 0.03, x + 0.83, y, y + 0.7, 0.06, 0.79);
      const [a, telha] = [acabamento('madeira', '#b98a54'), ACM('#b5342f')];
      m.com({ classe: 'miudo' }, () => {
        m.caixa(x, x + 0.8, y, y + 0.55, 0.08, 0.75, a, 'fed');
        m.placa(x + 0.25, x + 0.55, y + 0.02, y + 0.42, 0.755, PRETO);
        m.face([[x, y + 0.55, 0.75], [x + 0.8, y + 0.55, 0.75], [x + 0.4, y + 0.88, 0.75]], a);
        m.face([[x - 0.06, y + 0.5, 0.82], [x + 0.4, y + 0.9, 0.82], [x + 0.4, y + 0.9, 0.04], [x - 0.06, y + 0.5, 0.04]], telha);
        m.face([[x + 0.4, y + 0.9, 0.82], [x + 0.86, y + 0.5, 0.82], [x + 0.86, y + 0.5, 0.04], [x + 0.4, y + 0.9, 0.04]], telha);
      });
    },
  },
  agropecuaria: {
    interior: 'agropecuaria', icone: 'espiga',
    marcas: [['#3f6a2f', '#ffe27a', '#d9a41f'], ['#e8d9a4', '#3f5a24', '#3f5a24'], ['#a3322a', '#fff0c0', '#3f6a2f'], ['#d9a41f', '#2f4a1f', '#3f6a2f']],
    modos: ['marquise', 'chapa', 'toldo'],
    frente: [['reboco', '#d9cfa4'], ['madeira', '#8d6440'], ['reboco', '#a9b886'], ['reboco', '#e4dfd2']],
    avisos: ['RAÇÃO A GRANEL', 'PROMOÇÃO'],
    extras(o, f) {
      sacaria(o, f, ['#e6dfc8', '#d9b55a', '#b9c79a', '#d8876a']);
    },
  },
  materiais: {
    interior: 'materiais', icone: 'martelo', bandeira: 0.2,
    marcas: [['#e0a11f', '#2a2a2c', '#2a2a2c'], ['#b5342f', '#ffffff', '#e0a11f'], ['#24477a', '#ffffff', '#e0a11f'], ['#ecebe4', '#b5342f', '#b5342f']],
    modos: ['chapa', 'marquise', 'chapa'],
    frente: [['reboco', '#d9d4c6'], ['reboco', '#e3b98a'], ['reboco', '#c9cbc6']],
    avisos: ['CIMENTO, CAL E AREIA', 'TINTAS', 'ENTREGA GRÁTIS'],
    extras(o, f) {
      sacaria(o, f, ['#b9b4a6', '#c9c4b6']);
      // tubos encostados na parede, do lado da porta que ficou sem os sacos
      const { m, r } = o;
      const [antes, depois] = [f.porta[0], o.L - f.porta[1]];
      if (f.comVagas || o.livre < 0.9 || Math.min(antes, depois) < 2.1) return;
      const x = antes > depois ? o.L - 0.9 : 0.35;
      const pe = o.chao(x + 0.24, 0.35);
      anotarSolido(o, x - 0.05, x + 0.53, pe, pe + 2, 0.18, 0.41);
      m.com({ classe: 'miudo' }, () => {
        for (let i = 0; i < 5; i++) {
          const [q, y] = [x + i * 0.12, o.chao(x + i * 0.12, 0.35)];
          m.tubo([q, y, 0.42], [q + entre(r, -0.05, 0.05), y + entre(r, 2, 2.5), 0.06], i % 2 ? 0.05 : 0.038, i % 3 ? BRANCO : ACM('#8a5a3a'), 6);
        }
      });
    },
  },
  academia: {
    interior: 'academia', icone: 'halter', bandeira: 0.2, vento: 0.6,
    marcas: [['#1d1f22', '#e8b02c', '#e8b02c'], ['#1d1f22', '#ffffff', '#c23a2c'], ['#c23a2c', '#ffffff', '#1d1f22'], ['#2a5a8f', '#ffffff', '#b9d234']],
    modos: ['chapa', 'moldura', 'chapa'],
    frente: [['reboco', '#5a6064'], ['concreto', '#c9c6bd'], ['reboco', '#d3d5d3']],
    avisos: ['MATRÍCULA GRÁTIS', '24 HORAS'],
  },
} satisfies Record<string, EstiloLoja>;

/** Pedaço de parede livre com `largo` metros, longe da porta; nulo se não houver ou se ali param carros. */
function livreNaParede(o: Obra, f: FrentePronta, largo: number): number | null {
  if (f.comVagas || o.livre < 0.9) return null;
  const [antes, depois] = [f.porta[0] - 0.6, o.L - f.porta[1] - 0.6];
  if (Math.max(antes, depois) < largo + 0.2) return null;
  return antes > depois ? 0.15 : o.L - 0.15 - largo;
}

/** Sacos empilhados na frente da loja. */
function sacaria(o: Obra, f: FrentePronta, cores: readonly string[]): void {
  const { m, r } = o;
  const largo = Math.min(2.2, Math.max(f.porta[0], o.L - f.porta[1]) - 0.9);
  const x = largo < 0.8 ? null : livreNaParede(o, f, largo);
  if (x === null) return;
  const y = Math.max(o.chao(x, 0.3), o.chao(x + largo, 0.3));
  const n = Math.max(1, Math.round(largo / 0.75));
  // quantos sacos em cada pilha
  const pilhas = Array.from({ length: n }, () => 3 + Math.floor(o.sorteRua() * 3));
  pilhas.forEach((k, i) => anotarSolido(o, x + (largo * i) / n, x + (largo * (i + 1)) / n, y - 0.3, y + 0.115 + k * 0.155, 0.07, 0.575));
  m.com({ classe: 'miudo' }, () => {
    m.caixa(x, x + largo, y - 0.3, y + 0.12, 0.05, 0.6, acabamento('madeira', '#9a7a52'), 'fted');
    for (let i = 0; i < n; i++) {
      const cor = acabamento('liso', escolher(r, cores), { aspereza: 0.95, sujeira: 0.3 });
      for (let k = 0; k < pilhas[i]!; k++) {
        const [a, d] = [x + (largo * i) / n + entre(r, 0.01, 0.04), entre(r, -0.03, 0.03)];
        m.caixa(a, a + largo / n - 0.05, y + 0.125 + k * 0.155, y + 0.27 + k * 0.155, 0.08 + d, 0.56 + d, cor, 'fted');
      }
    }
  });
}

/** Placa de pé na calçada, em V. */
function cavalete(o: Obra, x: number, texto: Aviso): void {
  if (x < 0.5 || x > o.L - 0.5) return;
  const { m } = o;
  const [y, z] = [o.chao(x, 0.6) + 0.01, 0.6];
  anotarSolido(o, x - 0.34, x + 0.34, y, y + 1, z - 0.2, z + 0.2);
  if (m.simples) return;
  const lousa = acabamento('liso', '#2a2c2a', { aspereza: 0.95 });
  m.com({ classe: 'miudo' }, () => {
    m.face([[x - 0.32, y, z + 0.28], [x + 0.32, y, z + 0.28], [x + 0.32, y + 1, z + 0.03], [x - 0.32, y + 1, z + 0.03]], lousa);
    m.face([[x + 0.32, y, z - 0.28], [x - 0.32, y, z - 0.28], [x - 0.32, y + 1, z - 0.03], [x + 0.32, y + 1, z - 0.03]], lousa);
    for (const s of [-1, 1]) m.tubo([x + s * 0.33, y, z + 0.28], [x + s * 0.33, y + 1.02, z], 0.02, acabamento('madeira', '#a5784a'), 4);
  });
  escrever(o, texto, x - 0.28, x + 0.28, y + 0.55, y + 0.85, z + 0.15, '#f0ead8', { deita: 0.25 });
}
