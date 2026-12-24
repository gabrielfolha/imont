import { type Acabamento, acabamento } from '../camadas';
import type { Malha, P3 } from '../malha';
import { sorteio } from '../ruido';
import { vidro } from './aberturas';
import { arCondicionado } from './miudezas';
import { CONCRETO, FIO, PVC, type Sorte, TIJOLO, ZINCO, chance, entre, escolher } from './paleta';
import type { Ponto } from './paredes';

/*
 * A lateral que o prédio encosta no vizinho, e que ninguém fez para ser vista: reboco velho com mofo escorrido, tijolo sem
 * reboco entre as vigas, a marca da casa que foi demolida, o cano do banheiro e a janelinha dele, um ar-condicionado aqui e ali.
 */

export type Olhar = 'rua' | 'lado' | 'fundo';

/** Até esta distância da calçada, um lado voltado para ela é fachada de esquina, se não houver outro lote no meio. */
const PERTO_DA_RUA = 8;

/** O que sai da parede fica pelo menos a isto do chão, para o carro passar por baixo. */
export const PASSA_CARRO = 2.3;

/** Quantos andares tem o vizinho que cobre um ponto: 0 é terreno vazio e -1 é não haver lote nenhum. */
export type Vizinho = (x: number, z: number) => number;

/** Para onde dá o lado de `a` a `b` de um contorno, na base em que a frente olha para +z. `borda` é a distância de um ponto até a calçada mais perto. */
export function olharDe(a: Ponto, b: Ponto, borda?: (x: number, z: number) => number, vizinho?: Vizinho): Olhar {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  const daRua = (k: number): boolean => {
    const [x, z] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const d = borda!(x, z);
    // perto da calçada e andando para ela: a lateral de um lote raso também fica perto, mas corre ao longo
    if (d >= PERTO_DA_RUA || borda!(x + nx, z + nz) > d - 0.6) return false;
    return !vizinho || ![0.5, 2.5, 4.5, 6.5].some((s) => s < d && vizinho(x + nx * s, z + nz * s) >= 0);
  };
  // junto das quinas a calçada mais perto é a da outra ponta do lote: duas amostras das cinco já dizem que ali passa rua
  if (borda && l > 3 && [0.1, 0.3, 0.5, 0.7, 0.9].filter(daRua).length > 1) return 'rua';
  return nz < -0.6 ? 'fundo' : 'lado';
}

export interface Empena {
  l: number;
  /** Onde a parede começa, já dentro da terra, e onde acaba, com a platibanda. */
  base: number;
  topo: number;
  /** Piso do térreo e, de baixo para cima, o de cada andar em cima dele. */
  chao: number;
  pisos: readonly number[];
  parede: Acabamento;
  detalhe: Acabamento;
  esquadria: Acabamento;
  idade: number;
  /** De 0 a 1; a mesma dá sempre a mesma parede, de longe e de perto. */
  semente: number;
  /** Só a parede, sem janela nem cano: em cima vai um anúncio pintado. */
  limpa?: boolean;
  /** Altura até onde a parede ganhou tinta mais nova. */
  repintada?: number;
}

/** A tinta que sobrou, ou a que estava em promoção: nunca é a mesma do prédio. */
const TINTA_NOVA = ['#d9d4c6', '#c9b48c', '#9db0a2', '#aebbc2', '#c79273', '#8f9a9c', '#d8c9a2'] as const;

/**
 * Até onde pintaram a empena de novo: quem pinta em pé no telhado do vizinho alcança uns dois metros acima dele, e quem
 * pinta do terreno vazio alcança a altura da escada. Devolve nada quando ninguém pintou. `chao` é o do pé da parede.
 */
export function repintada(r: Sorte, vizinho: number, chao: number, topo: number): number | undefined {
  const [sorte, alcance] = [r(), entre(r, 0, 0.9)];
  const y = chao + (vizinho > 0 ? vizinho * 3 + 1.6 : 2.7) + alcance;
  return sorte < (vizinho > 0 ? 0.6 : 0.5) && y < topo - 0.8 ? y : undefined;
}

/** A faixa de tinta mais nova de um lado de `l` metros. */
export function faixaNova(m: Malha, l: number, base: number, y: number, semente: number): void {
  const cor = TINTA_NOVA[Math.floor(((semente * 7.31) % 1) * TINTA_NOVA.length)]!;
  m.placa(0, l, base, y, 0.007, acabamento('reboco', cor, { sujeira: 0.45, baixo: 'mofo', falha: 0.1 }), { topo: y });
}

const CASA_DEMOLIDA = ['#9fb8a8', '#8fb0c4', '#d8b98a', '#c98f74', '#d9d4c6', '#a9a08c'] as const;
const VIGA = acabamento('concreto', '#b9b5aa', { sujeira: 0.7, baixo: 'mofo', falha: 0.25 });
/** Reboco trincado na linha da laje, sempre úmido. */
export const JUNTA = acabamento('concreto', '#a19d92', { sujeira: 0.85, baixo: 'mofo', falha: 0.35 });
/** Acima de tantos andares sobre o térreo o prédio é alto: tem elevador, reboco em toda a volta e janela só em prumada. */
const ALTA = 5;
const AZULEJO = acabamento('pastilha', '#d5dcda', { sujeira: 0.7, baixo: 'concreto', falha: 0.35 });
const PLASTICO = acabamento('liso', '#d8d5ca', { aspereza: 0.6, sujeira: 0.4 });

/** Desenha a parede inteira, no lugar da placa lisa. */
export function empena(m: Malha, e: Empena): void {
  const r = sorteio(Math.floor((e.semente % 1) * 1e9) + 7);
  const { l, base, topo, pisos } = e;
  const velha = Math.min(1, 0.35 + e.idade * 0.65);
  // prédio alto sem reboco nenhum quase não existe: ali o tijolo só aparece no andar que subiu depois
  const alta = pisos.length > ALTA;
  const sorteado = escolher(r, alta ? (['pintada', 'pintada', 'pintada', 'pintada', 'cimento', velha > 0.55 ? 'puxado' : 'cimento'] as const)
    : velha > 0.55 ? (['pintada', 'pintada', 'pintada', 'pintada', 'pintada', 'tijolo', 'cimento', 'cimento', 'puxado'] as const) : (['pintada', 'pintada', 'pintada', 'pintada', 'pintada', 'pintada', 'pintada', 'cimento', 'cimento', 'tijolo'] as const));
  const feitio = e.parede.camada === TIJOLO.camada ? 'tijolo' : sorteado;
  // revestimento caro é só da frente: do lado vai reboco na cor dele ou, se era branco de foto, um bege qualquer
  const cor = Math.min(...e.parede.tinta) > 0.96 ? acabamento('reboco', '#c9c3b4') : e.parede;
  const solta = escolher(r, ['mofo', 'mofo', 'mofo', 'concreto', 'tijolo'] as const);
  const tinta: Acabamento = { ...cor, camada: 'reboco', sujeira: 0.5 + velha * 0.45, baixo: solta, falha: solta === 'mofo' ? 0.2 + velha * 0.4 : 0.08 + velha * 0.24 };
  const cimento = acabamento('concreto', escolher(r, ['#b3afa4', '#a5a298', '#bdb8ab']), { sujeira: 0.9, baixo: 'mofo', falha: 0.45 });
  // o último andar subiu depois do resto e ficou sem reboco
  const puxado = feitio === 'puxado' && pisos.length > 1 ? pisos.at(-1)! : Infinity;
  const deQue = (y: number): Acabamento => (feitio === 'tijolo' || y >= puxado - 0.01 ? TIJOLO : feitio === 'cimento' ? cimento : tinta);
  const sombra = { tem: chance(r, 0.24) && l > 6 && feitio !== 'tijolo' && !e.limpa, larga: l * entre(r, 0.4, 0.75), alta: entre(r, 3.2, 5.4), cai: entre(r, 0.16, 0.3), naEsquerda: chance(r, 0.5), cor: escolher(r, CASA_DEMOLIDA) };
  const nova = sorteio(Math.floor(r() * 1e9));

  // a junta da laje aparece no reboco de muito prédio, e em algumas a mancha de chuva recomeça
  const emenda = feitio !== 'tijolo' && pisos.length > 1 && chance(r, alta ? 0.65 : 0.4);
  const recomeca = pisos.filter((y) => { const sim = chance(r, 0.4); return sim || y === puxado || feitio === 'tijolo'; });
  const cortes = [base, ...recomeca, topo];
  for (let i = 0; i + 1 < cortes.length; i++) m.placa(0, l, cortes[i]!, cortes[i + 1]!, 0, deQue(cortes[i]!), { topo: cortes[i + 1]! });
  if (emenda) for (const y of pisos) if (y < puxado) m.placa(0, l, y - 0.13, y + 0.01, 0.004, JUNTA, { topo: y + 0.3 });
  if (!m.simples) {
    // sem reboco se veem a viga e os pilares
    const andares = [base, ...pisos, topo];
    for (let i = 0; i + 1 < andares.length; i++) {
      const [y0, y1] = [andares[i]!, andares[i + 1]!];
      if (deQue(y0) !== TIJOLO) continue;
      const n = Math.max(1, Math.round(l / 3.8));
      for (let k = 0; k <= n; k++) {
        const x = Math.min(l - 0.13, Math.max(0.13, (l * k) / n));
        m.placa(x - 0.13, x + 0.13, y0, y1, 0.005, VIGA, { topo: y1 });
      }
      m.placa(0, l, y1 - 0.32, y1, 0.007, VIGA, { topo: y1 });
    }
    if (feitio === 'pintada' && !emenda && chance(nova, 0.4)) for (const y of pisos) m.placa(0, l, y - 0.03, y + 0.03, 0.004, e.detalhe, { topo });
  }

  // com a marca da casa demolida à mostra ninguém pintou nada
  if (e.repintada !== undefined && !sombra.tem) faixaNova(m, l, base, e.repintada, e.semente);
  if (sombra.tem) {
    // a casa do lado caiu e a parede dela ficou pintada aqui, com a linha do telhado e o azulejo da cozinha
    const alto = Math.max(base + 0.6, Math.min(e.chao + sombra.alta, topo - 1.2));
    const cume = Math.min(topo - 0.4, alto + sombra.larga * sombra.cai);
    const [x0, x1] = sombra.naEsquerda ? [0, sombra.larga] : [l - sombra.larga, l];
    const p = (x: number, y: number): P3 => [x, y, 0.009];
    const [ye, yd] = sombra.naEsquerda ? [cume, alto] : [alto, cume];
    m.face([p(x0, base), p(x1, base), p(x1, yd), p(x0, ye)], acabamento('reboco', sombra.cor, { sujeira: 0.8, baixo: 'tijolo', falha: 0.42 }), { topo: cume });
    if (!m.simples) {
      m.face([p(x0, ye - 0.02), p(x1, yd - 0.02), p(x1, yd + 0.16), p(x0, ye + 0.16)].map(([x, y]): P3 => [x, y, 0.012]), VIGA, { topo: cume });
      const c = x0 + sombra.larga * entre(nova, 0.15, 0.5);
      if (e.chao > base) m.placa(c, Math.min(x1 - 0.2, c + 2.2), e.chao + 0.6, e.chao + 2.1, 0.012, AZULEJO, { topo: alto });
    }
  }
  if (!m.simples && !e.limpa) penduricalhos(m, e, nova);
}

/** O que os anos foram pendurando: janelinha de banheiro com o cano do lado, janela aberta depois, ar-condicionado, calha e duto de cozinha. */
function penduricalhos(m: Malha, e: Empena, r: () => number): void {
  const { l, base, topo, chao } = e;
  const cheios: [number, number][] = [];
  /** Um lugar livre de `w` metros na parede, ou nulo. */
  const vaga = (w: number): number | null => {
    for (let k = 0; k < 6 && l > w + 0.8; k++) {
      const x = entre(r, 0.4, l - 0.4 - w);
      if (cheios.some(([a, b]) => x < b + 0.15 && x + w > a - 0.15)) continue;
      cheios.push([x, x + w]);
      return x;
    }
    return null;
  };
  const cano = (x: number, y0: number, y1: number): void => m.com({ classe: 'miudo' }, () => m.tubo([x, y0, 0.038], [x, y1, 0.038], 0.034, PVC, 5));
  const janela = (x: number, w: number, y0: number, y1: number, folhas: number): void => {
    m.placa(x - 0.04, x + w + 0.04, y0 - 0.05, y1 + 0.04, 0.012, e.esquadria);
    vidro(m, x, x + w, y0, y1, 0.02, r, chance(r, 0.4) ? 1 : r() * 0.6);
    if (folhas > 1) m.com({ classe: 'miudo' }, () => m.placa(x + w / 2 - 0.02, x + w / 2 + 0.02, y0, y1, 0.026, e.esquadria));
  };

  // a descida da calha, sempre numa das quinas
  cano(chance(r, 0.5) ? 0.16 : l - 0.16, base + 0.1, topo - 0.35);
  if (!e.pisos.length) {
    if (chance(r, 0.6)) { const x = vaga(0.9); if (x !== null) janela(x, 0.9, chao + 2.15, chao + 2.65, 1); }
    if (chance(r, 0.35) && topo - chao > 3.3) { const x = vaga(1); if (x !== null) arCondicionado(m, x, chao + 2.45, 0); }
    return;
  }
  // ou não há janela nenhuma, ou elas vêm em prumada: a do banheiro de um apartamento encostada na do vizinho, com o cano no meio
  const jeito = escolher(r, e.pisos.length > ALTA ? (['cega', 'cega', 'banheiros', 'banheiros', 'servico'] as const) : (['cega', 'banheiros', 'banheiros', 'servico', 'solta'] as const));
  const noAlto = (k: number): boolean => k > 0;
  if (jeito !== 'cega') for (let k = l > 14 && jeito !== 'solta' ? 2 : 1; k > 0; k--) {
    const par = l > 5;
    const x = vaga(par ? 2 : 1.05);
    if (x === null) continue;
    for (const y of e.pisos) for (const q of par ? [x, x + 1.45] : [x]) janela(q, 0.55, y + 1.55, y + 2.1, 1);
    cano(x + (par ? 1 : 0.75), base + 0.1, topo - entre(r, 0.4, 0.9));
    if (chance(r, 0.5)) cano(x + (par ? 1.15 : 0.9), base + 0.1, e.pisos.at(-1)! + 1.2);
  }
  if (jeito === 'servico' || jeito === 'solta') {
    // a área de serviço, ou a janela que cada um abriu onde quis
    const x = vaga(2.1);
    if (x !== null) e.pisos.forEach((y, k) => {
      if (jeito === 'servico' || chance(r, 0.5)) janela(x, 1.05, y + 1, y + 2.05, 2);
      if (chance(r, 0.3)) arCondicionado(m, x + 1.25, y + 0.55, 0, noAlto(k));
    });
  } else if (chance(r, 0.5)) {
    // aparelhos empilhados na mesma linha, por fora do quarto
    const x = vaga(0.9);
    if (x !== null) e.pisos.forEach((y, k) => { if (chance(r, 0.4)) arCondicionado(m, x, y + 0.6, 0, noAlto(k)); });
  }
  if (chance(r, 0.15)) {
    // coifa do restaurante do térreo, que sobe até passar da platibanda
    const x = vaga(0.5);
    if (x !== null) {
      const y0 = Math.max(e.pisos[0]! - 0.4, chao + 2.6);
      m.caixa(x, x + 0.42, y0, topo + 0.7, 0.02, 0.4, ZINCO, 'fedb', { topo: topo + 0.7 });
      m.caixa(x - 0.08, x + 0.5, topo + 0.86, topo + 0.92, -0.04, 0.48, ZINCO);
      for (const y of e.pisos) m.com({ classe: 'miudo' }, () => m.caixa(x - 0.03, x + 0.45, y - 0.03, y + 0.03, 0, 0.42, CONCRETO, 'fedcb'));
    }
  }
  if (chance(r, 0.45)) m.com({ classe: 'miudo' }, () => {
    const y = e.pisos[0]! + entre(r, 0.1, 0.7);
    m.tubo([0, y, 0.02], [l, y + entre(r, -0.1, 0.1), 0.02], 0.011, FIO, 3);
    const x = entre(r, 0.5, Math.max(0.6, l - 0.8));
    m.caixa(x, x + 0.26, y - 0.18, y + 0.14, 0, 0.09, PLASTICO, 'fedcb');
  });
}
