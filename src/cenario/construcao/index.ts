import { type Acabamento, acabamento } from '../camadas';
import type { Malha, P3 } from '../malha';
import { sorteio } from '../ruido';
import { sortearTipoPortao } from './aberturas';
import { deMadeira, obra, sobrado, terrea } from './casas';
import { generica, loja, predio } from './comercio';
import type { Canteiro } from './corpo';
import { type TipoFrente, fechar } from './frentes';
import { plantarTerreno } from './jardim';
import { CONCRETO, type Sorte, NOVA, TIJOLO, chance, entre, escolher, sortearIdade, sortearPaleta } from './paleta';
import { type Ponto, arrumar, volume } from './paredes';

export type Uso = 'casa' | 'madeira' | 'sobrado' | 'obra' | 'loja' | 'predio' | 'muro';

/**
 * Um pedaço de cidade a construir, com tudo no mapa (x, z) e a altura em y.
 * Serve tanto ao terreno retangular da rua inventada quanto ao contorno de um prédio vindo de mapa aberto.
 */
export interface Terreno {
  /** Linha da rua na frente do terreno, da esquerda para a direita de quem olha da rua. */
  frente: readonly [Ponto, Ponto];
  /** Altura do chão a `a` metros do começo da frente. */
  chao(a: number): number;
  uso: Uso;
  semente: number;
  /** Lados do contorno (o lado k vai de contorno[k] a contorno[k + 1]) que são parede de divisa: sem janela e sem beiral. */
  colados?: readonly number[];
  /** Até onde vai o muro da esquerda, da frente para dentro; sem isto, até o fundo. */
  muroAte?: number;
  /** Começo e fim do muro do fundo, quando a divisa torta não deixa ele ir de ponta a ponta. */
  noFundo?: readonly [number, number];
  /** Contorno da construção, em qualquer sentido. Sem ele, a casa se ajeita sozinha num terreno de `fundo` metros. */
  contorno?: readonly Ponto[];
  fundo?: number;
  andares?: number;
  /** Meio do portão de carro, em metros desde o começo da frente. */
  portao?: number;
  /** O portão que o mapa sorteou para esta casa. No terreno retangular, sem ele e sem o outro não há portão de carro: a física não o conheceria. */
  garagem?: number;
  /** Prédio solto na rua, sem muro nem quintal: é o caso de contorno que já encosta na calçada. */
  semFrente?: boolean;
  /** Parede na divisa de um lote em que há outra casa: a cobertura fica atrás da platibanda, sem beiral por cima do vizinho. */
  rente?: boolean;
  /** Ponto mais baixo do chão em volta do contorno: na encosta, o embasamento desce até ele em vez de a construção ficar no ar. */
  fundacao?: number;
}

const LARGURA_CARRO = 2.9;
const LARGURA_GENTE = 0.95;

export interface Implantacao {
  quintal: number;
  carro?: readonly [number, number];
  gente?: readonly [number, number];
  largura: number;
  fundo: number;
  uso: Uso;
  /** Ponta do cano do padrão de luz, nas coordenadas da frente do terreno. */
  padrao?: P3;
}

/** Constrói o terreno inteiro: muro, quintal e casa. A mesma semente dá sempre a mesma construção. */
export function construir(m: Malha, t: Terreno): Implantacao {
  const [p, q] = t.frente;
  const largura = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const r = sorteio(t.semente * 7919 + 13);
  const fundo = t.fundo ?? 16;
  const amostras = [0.02, 0.25, 0.5, 0.75, 0.98].map((k) => t.chao(largura * k));
  const [baixo, alto] = [Math.min(...amostras), Math.max(...amostras)];
  const idade = t.uso === 'obra' ? 0.7 : sortearIdade(r);
  const paleta = sortearPaleta(r, idade, t.uso === 'madeira' ? 'madeira' : 'alvenaria');
  const comMuro = !t.semFrente && t.uso !== 'loja';

  let carro: Canteiro['carro'];
  if (t.portao !== undefined) carro = [t.portao - LARGURA_CARRO / 2, t.portao + LARGURA_CARRO / 2];
  else if (comMuro && largura > (t.uso === 'madeira' ? 11 : 8) && t.uso !== 'muro' && chance(r, 0.6)) {
    const a = entre(r, 0.45, 0.7);
    carro = chance(r, 0.5) ? [a, a + LARGURA_CARRO] : [largura - a - LARGURA_CARRO, largura - a];
  }
  if (t.portao === undefined && !t.contorno) carro = comMuro && t.garagem !== undefined ? [t.garagem - LARGURA_CARRO / 2, t.garagem + LARGURA_CARRO / 2] : undefined;
  let gente: Canteiro['gente'];
  if (comMuro && t.uso !== 'muro') {
    const g = carro ? (carro[0] + carro[1] > largura ? carro[0] - 0.24 - LARGURA_GENTE : carro[1] + 0.24) : largura * entre(r, 0.3, 0.6);
    gente = [g, g + LARGURA_GENTE];
  }
  // o quintal acompanha a altura da entrada: do lado mais baixo da rua o muro segura a terra, do mais alto a casa afunda
  const entrada = carro ?? gente;
  const quintal = t.uso === 'loja' ? alto : entrada ? t.chao((entrada[0] + entrada[1]) / 2) + 0.03 : (baixo + alto) / 2;
  const c: Canteiro = { m, r, p: paleta, idade, largura, quintal, chao: (a) => t.chao(a), carro, gente };

  const l: Implantacao = { quintal, carro, gente, largura, fundo, uso: t.uso };
  m.com({ semente: r() }, () => {
    m.entre(p, q, () => {
      const contorno = t.contorno?.map(([x, z]): Ponto => {
        const [dx, dz] = [x - p[0], z - p[1]];
        const [ux, uz] = [(q[0] - p[0]) / largura, (q[1] - p[1]) / largura];
        return [dx * ux + dz * uz, dz * ux - dx * uz];
      });
      if (comMuro) {
        const tipo = tipoDeFrente(t.uso, r);
        const { topo, padrao } = fechar(m, { tipo, largura, chao: c.chao, quintal, carro, gente, portao: sortearTipoPortao(r) }, paleta, r, true);
        if (padrao) {
          const k = padrao[0] / largura;
          l.padrao = [p[0] + (q[0] - p[0]) * k, padrao[1], p[1] + (q[1] - p[1]) * k];
        }
        terreno(m, c, fundo, t.uso, r, t.muroAte, t.noFundo);
        if (!t.contorno) plantarTerreno(c, t.uso, tipo, topo, fundo, t.semente);
      }
      if (contorno && t.fundacao !== undefined && t.fundacao < quintal - 0.35) {
        const solo = t.fundacao;
        m.marcar('base');
        m.com({ solo }, () => volume(m, arrumar(contorno), solo - 0.4, quintal - 0.3, { ...paleta.detalhe, sujeira: 0.8 }));
      }
      if (contorno && t.uso !== 'loja' && t.uso !== 'predio') generica(c, contorno, t.andares ?? 1, !t.rente && (t.uso === 'casa' || t.uso === 'madeira'), t.colados);
      else if (t.uso === 'casa') terrea(c);
      else if (t.uso === 'madeira') deMadeira(c);
      else if (t.uso === 'sobrado') sobrado(c);
      else if (t.uso === 'obra') obra(c);
      else if (t.uso === 'loja') {
        // na ladeira a loja fica no nível de cima e o embasamento aparece embaixo
        loja(c, contorno, t.andares, t.colados);
        if (alto - baixo > 0.1) embasar(c, baixo);
      } else if (t.uso === 'predio') predio(c, contorno, t.andares);
    });
  });
  return l;
}

function tipoDeFrente(uso: Uso, r: Sorte): TipoFrente {
  if (uso === 'madeira') return chance(r, 0.75) ? 'cerca' : 'pedra';
  if (uso === 'obra') return chance(r, 0.6) ? 'tijolo' : 'mureta';
  if (uso === 'muro') return chance(r, 0.6) ? 'tijolo' : 'muroAlto';
  if (uso === 'predio') return 'gradeBaixa';
  return escolher(r, ['gradeBaixa', 'gradeBaixa', 'gradeBaixa', 'pedra', 'pedra', 'mureta', 'muroAlto'] as const);
}

/** Quintal, rampa do carro, caminho até a porta e os muros de divisa. */
function terreno(m: Malha, c: Canteiro, fundo: number, uso: Uso, r: Sorte, muroAte = fundo, [e, d] = [0, c.largura] as readonly [number, number]): void {
  const { largura: L, quintal: y } = c;
  const gramado: Acabamento = uso === 'muro' || uso === 'obra'
    ? acabamento('terra', '#ffffff', { baixo: 'grama', falha: uso === 'muro' ? 0.75 : 0.3 })
    : acabamento('grama', '#ffffff', { baixo: 'terra', falha: entre(r, 0.08, 0.4) * (c.idade < NOVA ? 0.3 : 1) });
  const duro = escolher(r, [acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.45 }), acabamento('bloquete', '#ffffff'), acabamento('lajota', '#ffffff'), acabamento('petitPave', '#ffffff')]);
  const z0 = -0.17;
  m.marcar('quintal');
  m.com({ classe: 'chao' }, () => {
    const faixas: [number, number, Acabamento][] = [];
    const cortes = [c.carro && ([c.carro[0] - 0.1, c.carro[1] + 0.1] as const), c.gente].filter((v) => v !== undefined).sort((a, b) => a[0] - b[0]);
    let x = 0;
    for (const v of cortes) {
      if (v[0] > x) faixas.push([x, v[0], gramado]);
      faixas.push([Math.max(x, v[0]), v[1], duro]);
      x = v[1];
    }
    faixas.push([x, L, gramado]);
    // com a divisa torta o quintal afina ou não até o muro do fundo
    const la = (v: number): number => Math.min(d, Math.max(e, v));
    for (const [a, b, q] of faixas) {
      const h = y + (q === duro ? 0.012 : 0);
      if (b - a > 0.01) m.face([[a, h, z0], [b, h, z0], [la(b), h, -fundo], [la(a), h, -fundo]], q);
    }
  });
  // divisas: muro de tijolo ou reboco cru, mais alto do fundo para trás
  const h = entre(r, 1.7, 2.1);
  const crua = chance(r, 0.35) ? TIJOLO : acabamento('reboco', '#b3ada0', { sujeira: 0.8, baixo: 'mofo', falha: 0.35 });
  const divisa = c.idade < NOVA ? { ...c.p.detalhe, sujeira: 0.25 } : crua;
  m.com({ solo: y }, () => {
    m.caixa(-0.07, 0.07, y - 1.4, y + h, -muroAte, -0.02, divisa, 'fedct', { topo: y + h });
    m.caixa(-0.1, 0.1, y + h, y + h + 0.04, -muroAte, -0.02, CONCRETO, 'fedcb');
    if (d - e > 0.05) m.caixa(e, d, y - 1.4, y + h, -fundo - 0.14, -fundo, divisa, 'ftc', { topo: y + h });
  });
}

/** Parede de baixo da loja na ladeira, com o degrau de entrada. */
function embasar(c: Canteiro, baixo: number): void {
  const { m, largura: L, quintal, p } = c;
  m.marcar('muro');
  m.com({ solo: baixo }, () => m.caixa(0.01, L - 0.01, baixo - 0.4, quintal + 0.05, -2, 0.012, { ...p.detalhe, sujeira: 0.8 }, 'fed', { topo: quintal }));
}
