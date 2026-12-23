import { emVolta } from '../fisica/matematica';
import type { Passeio } from '../cidade/tipos';
import { MURO } from '../quebra/reacoes';
import { especieDe, raioDoTronco } from './arvores';
import { porCoisa } from './coisas';
import type { ConfigRua, Lote } from './configRua';
import { Corpos } from './corpos';
import type { Objeto } from './objetos';
import type { Pedaco } from './pedaco';
import { type LadoRua, PerfilRua } from './perfilRua';
import { cortar } from './malha';
import { type Area, type TipoArea, retangulo } from './planta';

export const ESPESSURA_MURO = 0.3;
/** Portão de garagem: metade do vão e altura. Fica um dedo à frente do muro, para a batida ser nele. */
export const PORTAO = { meia: 1.45, altura: 2, folga: 0.01 } as const;

/** Do muro até a parede da casa atrás dele. */
const ATE_A_CASA = 4.4;

/** Altura do chão na linha do muro, na frente do lote: o ponto mais baixo e o mais alto. */
export const alturasDoLote = (p: PerfilRua, l: Lote): { baixo: number; alto: number; ladeira: boolean } => {
  const x = l.lado === 'esquerdo' ? p.muro : -p.muro;
  const ys = [0.03, 0.25, 0.5, 0.75, 0.97].map((t) => p.altura(x, l.z0 + (l.z1 - l.z0) * t));
  const [baixo, alto] = [Math.min(...ys), Math.max(...ys)];
  return { baixo, alto, ladeira: alto - baixo > 0.45 };
};

export interface PedacoRua extends Pedaco {
  config: ConfigRua;
  perfil: PerfilRua;
}

export const ehRua = (p: Pedaco): p is PedacoRua => 'config' in p;

export function criarPedacoRua(c: ConfigRua, extras: (corpos: Corpos) => void = () => undefined): PedacoRua {
  const perfil = new PerfilRua(c);
  const altura = (x: number, z: number) => perfil.altura(x, z);
  const corpos = new Corpos(altura);
  const { muro } = perfil;
  const frentes: Record<LadoRua, Objeto[]> = { esquerdo: [], direito: [] };
  for (const l of c.lotes) {
    const s = l.lado === 'esquerdo' ? 1 : -1;
    const [a, b] = s > 0 ? [muro, muro + ESPESSURA_MURO] : [-muro - ESPESSURA_MURO, -muro];
    const y = alturasDoLote(perfil, l);
    const topo = y.alto + (y.ladeira ? 2.2 : 2.4);
    if (l.tipo === 'loja') {
      corpos.entre('parede', a, b, y.baixo - 0.4, topo, l.z0, l.z1);
      continue;
    }
    // o portão é dele mesmo: quando ele cai, o vão fica aberto
    const meio = l.portao ?? l.garagem;
    const vao = meio === undefined ? null : ([meio - PORTAO.meia, meio + PORTAO.meia] as const);
    const cheios: (readonly [number, number])[] = vao ? [[l.z0, vao[0]], [vao[1], l.z1]] : [[l.z0, l.z1]];
    for (const [z0, z1] of cheios) {
      if (z1 - z0 < 0.02) continue;
      corpos.entre('muro', a, b, y.baixo - 0.4, topo, z0, z1);
      frentes[l.lado].push(Object.assign(corpos.lista.at(-1)!, { reacao: MURO, linha: frentes[l.lado] }));
    }
    if (vao) {
      const [c, d] = [s * (muro - PORTAO.folga), s * (muro + 0.08)].sort((p, q) => p - q) as [number, number];
      corpos.caixa('portao', c, d, ...vao, PORTAO.altura, Math.min(altura(s * muro, vao[0]), altura(s * muro, vao[1])));
      frentes[l.lado].push(Object.assign(corpos.lista.at(-1)!, { linha: frentes[l.lado] }));
    }
    // quem passa pelo muro para na casa: em lote vazio, só no fundo do terreno
    const longe = Math.min(c.fundo - 0.6, muro + (l.tipo === 'muro' ? 16 : ATE_A_CASA));
    corpos.entre('parede', ...([s * longe, s * (longe + 0.3)].sort((p, q) => p - q) as [number, number]), y.baixo - 0.4, topo + 1, l.z0, l.z1);
  }
  extras(corpos);
  for (const p of c.postes) {
    corpos.cilindro('poste', p.x, p.z, 0.15, 7.6);
    // o braço da luz fica para o lado da rua
    if (p.x < 0) corpos.lista.at(-1)!.rot = emVolta([0, 1, 0], Math.PI);
  }
  c.arvores.forEach((a, i) => {
    const arvore = { especie: especieDe(a, i), porte: a.porte };
    corpos.cilindro('arvore', a.x, a.z, raioDoTronco(arvore), 2.6);
    corpos.lista.at(-1)!.arvore = arvore;
  });
  for (const l of c.lixeiras) porCoisa(corpos, { nome: 'lixeira', ...l, aoLongo: true });
  for (const v of c.coisas ?? []) porCoisa(corpos, v);
  for (const p of c.placas) corpos.cilindro('placa', p.x, p.z, 0.03, 2.3);
  const fixos: readonly Objeto[] = corpos.lista;
  return {
    id: c.id, config: c, perfil, altura, fixos,
    area: { x0: -c.fundo, x1: c.fundo, z0: c.z0, z1: c.z1 },
    rodavel: (x, z) => perfil.rodavel(x, z) || Math.abs(x) > muro - 0.05,
    piso: (x) => {
      const d = Math.abs(x);
      if (d < c.meiaLargura) return c.pista ?? 'asfalto';
      return d < muro ? 'calcada' : 'concreto';
    },
    malhas: () => perfil.malhas(),
    planta: plantaDaRua(c, muro),
    entradas: [
      { id: `${c.id}:fim`, x: 0, y: c.alturaEm(c.z1), z: c.z1, rumo: 0, largura: c.meiaLargura * 2 },
      { id: `${c.id}:inicio`, x: 0, y: c.alturaEm(c.z0), z: c.z0, rumo: Math.PI, largura: c.meiaLargura * 2 },
    ],
    pontos: [],
    passeios: passeiosDaRua(c, perfil),
    lampadas: c.postes.map((p) => [p.x - Math.sign(p.x) * 1.75, altura(p.x, p.z) + 6.45, p.z]),
  };
}

/** Meio e largura da parte livre da calçada, entre as árvores e o muro. */
export const passeioDe = (c: Pick<ConfigRua, 'calcada' | 'meiaLargura'>): { x: number; largura: number } => {
  const de = Math.min(1.12, c.calcada * 0.4);
  return { x: c.meiaLargura + (de + c.calcada - 0.06) / 2, largura: c.calcada - 0.06 - de };
};

function passeiosDaRua(c: ConfigRua, perfil: PerfilRua): Passeio[] {
  const { x, largura } = passeioDe(c);
  return (['direito', 'esquerdo'] as const).map((lado) => {
    const s = lado === 'esquerdo' ? 1 : -1;
    const cortes = cortar(c.z0, c.z1, 2);
    return {
      id: `${c.id}:${lado}`, largura,
      pontos: cortes.map((z) => [s * x, perfil.altura(s * x, z), z] as const),
      ligaInicio: [], ligaFim: [],
      garagens: c.rebaixos.filter((r) => r.lado === lado).map((r) => ({ de: r.z - r.largura / 2 - c.z0, ate: r.z + r.largura / 2 - c.z0 })),
    };
  });
}

/** Planta da rua, tirada das mesmas medidas que a física e o desenho usam. */
function plantaDaRua(c: ConfigRua, muro: number): Area[] {
  const m = c.meiaLargura;
  const areas: Area[] = [];
  const por = (tipo: TipoArea, x0: number, x1: number, z0: number, z1: number) => areas.push({ tipo, pontos: retangulo(x0, x1, z0, z1) });
  por('calcada', -muro, muro, c.z0, c.z1);
  por('rua', -m, m, c.z0, c.z1);
  for (const s of [-1, 1]) por('guia', s * m - 0.07, s * m + 0.07, c.z0, c.z1);
  for (const g of c.rebaixos) {
    const s = g.lado === 'direito' ? -1 : 1;
    const [a, b] = [s * m - s * 0.08, s * muro].sort((p, q) => p - q) as [number, number];
    por('rua', a, b, g.z - g.largura / 2 + 0.4, g.z + g.largura / 2 - 0.4);
  }
  for (const p of c.pintura) {
    if (p.tipo === 'eixo') for (const z of tracos(c, p.pula)) por('amarela', -0.09, 0.09, z, z + 2.6);
    else if (p.tipo === 'pedestres') for (let x = -m + 0.6; x < m - 0.9; x += 0.82) por('branca', x, x + 0.42, p.z0, p.z1);
    else if (p.tipo === 'portao') {
      const s = p.lado === 'direito' ? -1 : 1;
      const [a, b] = [s * (m - 0.48), s * (m - 1.4)].sort((q, r) => q - r) as [number, number];
      por('amarela', a, b, p.z0, p.z1);
    }
  }
  return areas;
}

/** Começo de cada traço da linha do meio. */
export function tracos(c: ConfigRua, pula: readonly [number, number][] = []): number[] {
  const saida: number[] = [];
  for (let z = c.z0 + 3; z < c.z1 - 4; z += 5.2) if (!pula.some(([a, b]) => z > a && z < b)) saida.push(z);
  return saida;
}
