import { type Acabamento, type Camada, acabamento } from '../../cenario/camadas';
import { arCondicionado, chamine } from '../../cenario/construcao/miudezas';
import { CONCRETO, GRANITO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import type { Vao } from '../../cenario/construcao/paredes';
import type { Interior } from '../interiores';
import type { Aviso, Icone } from '../nomes';
import { levantarCasco, marcarPorta, nivelar, reboco } from '../obra';
import {
  ACM, ALUMINIO, BRANCO, type Obra, PRETO, bandeira, escrever, fachadaDeVidro, janelaAlta, legivel, marquise, mesaDeBar, painel, portaDeAco, subida, toldo, vagasNaFrente,
} from '../pecas';

/** Jeitos de frente que se vê na cidade: caixa de chapa, parede pintada com toldo, marquise de concreto e moldura saltada. */
type Modo = 'chapa' | 'toldo' | 'marquise' | 'moldura';

export interface EstiloLoja {
  interior: Interior;
  icone: Icone;
  /** Fundo do letreiro, letra e segunda cor da casa. */
  marcas: readonly (readonly [fundo: string, letra: string, detalhe: string])[];
  modos: readonly Modo[];
  /** Parede da frente fora do letreiro. */
  frente?: readonly (readonly [Camada, string])[];
  mureta?: number;
  avisos: readonly Aviso[];
  /** Placa saindo da parede. */
  bandeira?: number;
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
  const parede = modo === 'toldo' || modo === 'marquise' ? frente : reboco(escolher(r, ['#d9d4c6', '#c8c7c0', '#cdbfa3', '#b6bdbd']), 0.35 + o.c.idade * 0.3);
  const topo = levantarCasco(o, {
    piso, pe, terreo: frente, parede, vaosTerreo: vaos, platibanda,
    vaosCima(_, y, l) {
      const n = Math.max(1, Math.round(l / 3));
      const w = Math.min(1.8, l / n - 0.7);
      return Array.from({ length: n }, (_v, i): Vao => ({ x0: (l * (i + 0.5)) / n - w / 2, x1: (l * (i + 0.5)) / n + w / 2, y0: y + 1.05, y1: y + 2.3, recuo: 0.13, desenhar: janelaAlta(o, o.c.p.esquadria, 2, GRANITO) }));
    },
  });
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2);
  if (piso - baixo > 0.25) m.com({ solo: baixo }, () => m.caixa(0, L, baixo - 0.4, piso - 0.02, 0, 0.03, acabamento('pedra', '#a29c90', { sujeira: 0.6 }), 'fedc'));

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
    for (const [a, b] of [[0, 0.5], [L - 0.5, L]] as const) m.caixa(a, b, baixo - 0.2, y0, 0, s, ACM(detalhe), 'fed');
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
  if (e.bandeira && chance(r, e.bandeira)) bandeira(o, porta[0] > L / 2 ? 0.35 : L - 0.35, y1 + 0.15, modo === 'moldura' ? 0.4 : modo === 'chapa' ? 0.32 : 0, chapa, e.icone, letra);
  const patio = escolher(r, [acabamento('bloquete', '#ffffff', { sujeira: 0.3 }), acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.22 }), acabamento('asfaltoVelho', '#ffffff')]);
  const comVagas = vagasNaFrente(o, 0, L, porta, patio);
  if (m.simples) return;

  // adesivos na vitrine e cartaz na parede
  m.com({ classe: 'miudo' }, () => {
    const zv = modo === 'moldura' ? -0.43 : -0.16;
    const livres = [[quina + 0.2, porta[0] - 0.3], [porta[1] + 0.3, L - quina - 0.2]].filter(([a, b]) => b! - a! > 1.2) as [number, number][];
    livres.forEach(([a, b], i) => {
      const t = e.avisos[(i + Math.floor(r() * e.avisos.length)) % e.avisos.length]!;
      escrever(o, t, a, Math.min(b, a + 2.6), piso + 1.72, piso + 1.98, zv, '#f4f1e8', { lado: 'esquerda' });
    });
    if (livres[0] && chance(r, 0.5)) {
      const [a] = livres[0];
      m.placa(a, a + 0.42, piso + 0.95, piso + 1.55, zv + 0.004, ACM(chance(r, 0.5) ? '#d9b32c' : '#c5372c'));
      escrever(o, 'PROMOÇÃO', a + 0.03, a + 0.39, piso + 1.2, piso + 1.5, zv + 0.01, '#ffffff');
    }
  });
  if (o.andares > 1 && chance(r, 0.7)) arCondicionado(m, chance(r, 0.5) ? 0.15 : L - 1, piso + pe + 0.35 + (o.andares > 2 ? 2.95 : 0), 0);
  e.extras?.(o, { piso, pe, porta, marca, modo, topo, comVagas });
}

/** Mesas na faixa livre, se houver, sem entupir a porta. */
function mesas(o: Obra, f: FrentePronta, tom: string): void {
  if (f.comVagas || o.recuo < 1.7) return;
  for (let x = 0.9; x < o.L - 0.8; x += 1.9) if (x < f.porta[0] - 0.9 || x > f.porta[1] + 0.9) mesaDeBar(o, x, o.chao(x, 0.95) + 0.015, 0.95, tom);
}

const CLAROS = [['reboco', '#e4dfd2'], ['reboco', '#d5d6d1']] as const;

export const ESTILOS = {
  padaria: {
    interior: 'padaria', icone: 'pao', mureta: 0.5, bandeira: 0.5,
    marcas: [['#7a2f1d', '#f6e3b8', '#e0a63a'], ['#e3a62f', '#4a2412', '#7a3a1d'], ['#4b2b1a', '#f2d9a4', '#c98a3a'], ['#f1e6cf', '#8c2f1c', '#c98a3a'], ['#2f4a35', '#f3e4bd', '#d4a24a']],
    modos: ['toldo', 'toldo', 'marquise', 'chapa', 'moldura'],
    frente: [['reboco', '#e6d3ab'], ['tijolinho', '#ffffff'], ['reboco', '#d9b98c'], ['pastilha', '#d9c7a4'], ['madeira', '#a77a4e']],
    avisos: ['PÃO QUENTE TODA HORA', 'BOLOS E SALGADOS', 'CAFÉ COLONIAL'],
    extras(o, f) {
      const { m, r, L } = o;
      if (chance(r, 0.8)) chamine(m, entre(r, 1.2, L - 1.2), f.topo - 0.1, f.topo + 2.1, -3.2, r);
      mesas(o, f, '#e9e4d8');
      // cavalete com a promessa do dia
      if (!f.comVagas && o.recuo > 0.6) cavalete(o, f.porta[0] > L / 2 ? f.porta[0] - 0.9 : f.porta[1] + 0.9, 'PÃO QUENTE TODA HORA');
    },
  },
  farmacia: {
    interior: 'farmacia', icone: 'cruz', bandeira: 1,
    marcas: [['#1d7a4f', '#ffffff', '#e8ece9'], ['#c42d2a', '#ffffff', '#f2f0ea'], ['#eef0ee', '#1c7a50', '#1c7a50'], ['#1f5fa0', '#ffffff', '#e4482f'], ['#f0efe9', '#c22c2a', '#24497a']],
    modos: ['chapa', 'chapa', 'moldura', 'marquise'],
    frente: CLAROS,
    avisos: ['MEDICAMENTOS E PERFUMARIA', 'ENTREGA GRÁTIS', '24 HORAS'],
    extras(o, f) {
      // rampa com corrimão, que farmácia sempre tem
      const { m } = o;
      const x = f.porta[1] + 0.25;
      if (x + 0.1 > o.L) return;
      m.com({ classe: 'miudo' }, () => {
        const y = o.chao(x, 0.4);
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
      if (chance(o.r, 0.9)) chamine(o.m, entre(o.r, 1, o.L - 1), f.topo - 0.1, f.topo + 1.8, -4, o.r);
      mesas(o, f, '#7a4a2a');
      if (!f.comVagas && o.recuo > 0.6) cavalete(o, f.porta[0] > o.L / 2 ? f.porta[0] - 0.9 : f.porta[1] + 0.9, 'BUFFET POR QUILO');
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
        m.caixa(x - 0.4, x + 0.4, y, y + 0.55, 0.5, 1.3, CONCRETO, 'ftedc');
        m.piso(x - 0.34, x + 0.34, y + 0.56, 0.56, 1.24, acabamento('grama'));
      }
    },
  },
  roupa: {
    interior: 'roupa', icone: 'cabide', bandeira: 0.25,
    marcas: [['#262426', '#f1e6d6', '#c9a46a'], ['#efe9df', '#3a2a2c', '#b98a8a'], ['#8a2f4a', '#fbeef0', '#e8d9c4'], ['#1f3f4a', '#f2ede0', '#d9a441'], ['#d9d2c4', '#7a2f2a', '#7a2f2a']],
    modos: ['moldura', 'chapa', 'marquise', 'toldo'],
    frente: [['reboco', '#e2dcd0'], ['madeira', '#b08a62'], ['pastilha', '#d8d4cb'], ['reboco', '#c9b6a6']],
    avisos: ['PROMOÇÃO', 'LIQUIDA TUDO', 'EM 10X SEM JUROS'],
  },
  moveis: {
    interior: 'moveis', icone: 'sofa', bandeira: 0.2,
    marcas: [['#e08a1f', '#ffffff', '#5a2f14'], ['#b3261f', '#ffffff', '#f0c23a'], ['#24477a', '#ffe27a', '#d8402a'], ['#5a3a24', '#f3e4c8', '#c98a3a']],
    modos: ['chapa', 'marquise', 'chapa', 'moldura'],
    frente: CLAROS,
    avisos: ['EM 10X SEM JUROS', 'ENTREGA GRÁTIS', 'LIQUIDA TUDO'],
  },
  clinica: {
    interior: 'recepcao', icone: 'coracao', bandeira: 0.3, mureta: 0.5,
    marcas: [['#e9eeee', '#2a7f8a', '#2a7f8a'], ['#2a7f8a', '#ffffff', '#dfe9e9'], ['#dfe7ee', '#2b5a8c', '#7fb0c9'], ['#eef0ea', '#4f7a3f', '#8fb07a']],
    modos: ['chapa', 'moldura', 'marquise'],
    frente: [['reboco', '#e6e6e0'], ['pastilha', '#dfe3e3'], ['reboco', '#d3dcdc'], ['madeira', '#b0895f']],
    avisos: ['RECEPÇÃO', 'CLIENTES'],
  },
} satisfies Record<string, EstiloLoja>;

/** Placa de pé na calçada, em V. */
function cavalete(o: Obra, x: number, texto: Aviso): void {
  if (x < 0.5 || x > o.L - 0.5) return;
  const { m } = o;
  const [y, z] = [o.chao(x, 0.6) + 0.01, 0.6];
  const lousa = acabamento('liso', '#2a2c2a', { aspereza: 0.95 });
  m.com({ classe: 'miudo' }, () => {
    m.face([[x - 0.32, y, z + 0.28], [x + 0.32, y, z + 0.28], [x + 0.32, y + 1, z + 0.03], [x - 0.32, y + 1, z + 0.03]], lousa);
    m.face([[x + 0.32, y, z - 0.28], [x - 0.32, y, z - 0.28], [x - 0.32, y + 1, z - 0.03], [x + 0.32, y + 1, z - 0.03]], lousa);
    for (const s of [-1, 1]) m.tubo([x + s * 0.33, y, z + 0.28], [x + s * 0.33, y + 1.02, z], 0.02, acabamento('madeira', '#a5784a'), 4);
  });
  escrever(o, texto, x - 0.28, x + 0.28, y + 0.55, y + 0.85, z + 0.15, '#f0ead8', { deita: 0.25 });
}
