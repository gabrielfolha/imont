import { acabamento } from '../../cenario/camadas';
import { CONCRETO, TIJOLO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import type { Vao } from '../../cenario/construcao/paredes';
import { type Casco, levantarCasco, marcarPorta, nivelar, reboco } from '../obra';
import { ACM, type Obra, PRETO, anotarSolido, embasamento, escrever, legivel, portaDeAco, subida } from '../pecas';
import type { EstiloLoja } from './lojas';

/*
 * O que o cadastro de endereços da cidade tem e a rua de comércio inventada não tinha: a mercearia, o escritório, o lavacar,
 * a loja de que só se sabe o nome, a sala fechada para alugar e o prédio em obra.
 */

export const DO_CADASTRO = {
  mercearia: {
    interior: 'mercado', icone: 'carrinho', bandeira: 0.4,
    marcas: [['#c8321f', '#ffffff', '#f2c22e'], ['#2f7a45', '#f7edd2', '#f2c22e'], ['#e0a81f', '#4a2412', '#8c2f1c'], ['#f1ede0', '#b32d22', '#2f7a45']],
    modos: ['toldo', 'marquise', 'chapa', 'toldo'],
    frente: [['reboco', '#e6e1d3'], ['reboco', '#e5cf9a'], ['reboco', '#c4d3b8'], ['ladrilho', '#e4e6e2']],
    mureta: 0.5,
    avisos: ['HORTIFRUTI', 'PROMOÇÃO', 'CERVEJA GELADA'],
  },
  escritorio: {
    interior: 'escritorio',
    marcas: [['#2b3a4a', '#eef0ee', '#a9b2b6'], ['#e9e7e0', '#33404a', '#7a6a52'], ['#4a3a2c', '#efe4cc', '#b08a5e'], ['#5d666c', '#ffffff', '#c9ccca']],
    modos: ['chapa', 'marquise', 'moldura', 'marquise'],
    frente: [['reboco', '#e6e1d4'], ['reboco', '#cfd3d2'], ['pastilha', '#c9c6ba'], ['reboco', '#d8c7a6'], ['madeira', '#a77a4e']],
    avisos: ['ABERTO', 'ENTRADA', 'RECEPÇÃO'],
  },
  loja: {
    interior: 'conveniencia', bandeira: 0,
    marcas: [['#24477a', '#ffffff', '#f0c23a'], ['#8a2f2a', '#f7edd2', '#e0b04a'], ['#e9e6dc', '#2c3a44', '#a8553c'], ['#2f5a4a', '#f3ead0', '#c9a46a'], ['#3a3d42', '#f0ede2', '#c23a2c'], ['#d9a62e', '#26282b', '#26282b']],
    modos: ['chapa', 'toldo', 'marquise', 'moldura', 'chapa'],
    avisos: ['ABERTO', 'PROMOÇÃO', 'EM 10X SEM JUROS'],
  },
  lavacar: {
    interior: 'recepcao', icone: 'carro', vento: 0.9,
    marcas: [['#1f5fa0', '#ffffff', '#f2c22e'], ['#1f8a9a', '#ffffff', '#e9ebec'], ['#f2c22e', '#1f3f6a', '#1f5fa0']],
    modos: ['chapa'],
    avisos: ['LAVAGEM', 'ABERTO'],
  },
} satisfies Record<string, EstiloLoja>;

/** Portas de aço de ponta a ponta, cada uma no chão que tem na frente. */
function portoes(o: Obra, piso: number, alto: number): Vao[] {
  const n = Math.max(1, Math.round(o.L / 3.6));
  const tom = escolher(o.r, ['#a3a6a5', '#8d9390', '#b9b6ab', '#7f8f98']);
  return Array.from({ length: n }, (_, i): Vao => {
    const [x0, x1] = [(o.L * i) / n + 0.3, (o.L * (i + 1)) / n - 0.3];
    return { x0, x1, y0: Math.max(piso, o.chao(x0), o.chao(x1)), y1: piso + alto, recuo: 0.14, desenhar: portaDeAco(o, tom) };
  });
}

/** Sala comercial fechada: porta de aço baixada, a marca da placa que saiu e o cartaz de quem aluga. */
export function vago(o: Obra): void {
  const { r, L } = o;
  const { piso, porta, baixo } = nivelar(o, 0, L, Math.min(1.6, L - 0.8), 0.5);
  const parede = reboco(escolher(r, ['#d9d2c0', '#c4c5bf', '#cdbb95', '#b3bcbd', '#c9a58c']), 0.75, 0.3);
  const vaos = portoes(o, piso, 2.7);
  o.m.marcar('vago');
  const topo = levantarCasco(o, { piso, pe: 3.6, terreo: parede, parede, vaosTerreo: vaos, platibanda: entre(r, 0.7, 1.1), vaosCima: () => [] });
  embasamento(o, piso, baixo, 0.03, acabamento('pedra', '#a29c90', { sujeira: 0.7 }));
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2);
  // onde ficava o letreiro a tinta é mais nova
  const w = Math.min(L - 0.8, 5);
  o.m.placa((L - w) / 2, (L + w) / 2, piso + 2.95, piso + 3.6, 0.008, reboco('#e2ddcf', 0.3), { topo });
  // fechada sem placa: ninguém sabe de quem é
  if (!o.nome) return;
  const [a, b] = [vaos[0]!.x0 + 0.25, vaos[0]!.x1 - 0.25];
  const k = Math.min(2.2, b - a);
  const c = (a + b) / 2;
  o.m.placa(c - k / 2, c + k / 2, piso + 1.35, piso + 2.05, -0.06, ACM('#d9b32c', 0.3));
  escrever(o, o.nome, c - k / 2 + 0.08, c + k / 2 - 0.08, piso + 1.47, piso + 1.93, -0.05, '#26282b');
}

const BRUTO = acabamento('concreto', '#b5b1a6', { sujeira: 0.6, baixo: 'mofo', falha: 0.25 });
const FERRUGEM = acabamento('liso', '#5a3322', { aspereza: 1 });
const ESCURO = acabamento('liso', '#1b1a18', { aspereza: 1 });

/** Prédio em obra: tapume na calçada, tijolo e concreto à vista, vão sem janela e a espera de ferro no último andar. */
export function obra(o: Obra): void {
  const { m, r, L } = o;
  const piso = Math.max(o.chao(0), o.chao(L / 2), o.chao(L)) + 0.12;
  const n = Math.max(1, Math.round(L / 3.4));
  const vao = Math.min(1.5, L / n - 0.9);
  const buraco = (_: unknown, v: Vao): void => void m.com({ luz: 0.12 }, () => m.placa(v.x0, v.x1, v.y0, v.y1, -v.recuo, ESCURO));
  const nus = (y: number, l: number): Vao[] => {
    const q = Math.max(1, Math.round(l / 3.4));
    return vao < 0.6 ? [] : Array.from({ length: q }, (_, i): Vao => ({ x0: (l * (i + 0.5)) / q - vao / 2, x1: (l * (i + 0.5)) / q + vao / 2, y0: y + 1, y1: y + 2.2, recuo: 0.16, desenhar: buraco }));
  };
  // a entrada fica atrás da folha do tapume com o chão mais alto na frente, que é por onde se passa
  const folhas = Math.max(2, Math.round(L / 1.25));
  const meio = (i: number): number => (L * (i + 0.5)) / folhas;
  let abre = Math.floor(folhas / 2);
  for (let i = 0; i < folhas; i++) if (o.chao(meio(i)) > o.chao(meio(abre)) + 0.05) abre = i;
  const [e0, e1] = [meio(abre) - 0.45, meio(abre) + 0.45];
  const entrada: Vao[] = L > 2 ? [{ x0: e0, x1: e1, y0: piso, y1: piso + 2.1, recuo: 0.16, desenhar: () => { buraco(null, entrada[0]!); m.abertura('porta', e0, e1, piso, piso + 2.1, 0.16); } }] : [];
  const casco: Casco = { piso, pe: 3, terreo: TIJOLO, parede: TIJOLO, lateral: TIJOLO, vaosTerreo: entrada, vaosCima: (_, y, l) => nus(y, l), platibanda: 0, telhado: 'laje', janelasDoLado: false, cru: true };
  m.marcar('obra');
  const topo = levantarCasco(o, casco);
  // pilares e vigas aparentes na frente
  const base = Math.min(o.chao(0), o.chao(L)) - 0.3;
  for (let i = 0; i <= n; i++) {
    const x = Math.min(L - 0.12, Math.max(0.12, (L * i) / n));
    m.caixa(x - 0.12, x + 0.12, base, topo, 0, 0.025, BRUTO, 'fed', { topo });
  }
  for (let a = 1; a <= o.andares; a++) { const y = piso + 3 + (a - 1) * 2.95; m.caixa(0, L, y - 0.2, y + 0.06, 0, 0.035, BRUTO, 'fcb'); }
  // tapume de chapa de madeira ou de zinco, na altura do chão de cada pedaço, com o portão de correr no meio
  const tom = escolher(r, ['#b98f5a', '#a8804e', '#8f9aa0', '#4f7a5a']);
  const chapa = acabamento(tom === '#8f9aa0' ? 'enrolar' : 'madeira', tom, { sujeira: 0.7 });
  for (let i = 0; i < folhas; i++) {
    const [x0, x1] = [(L * i) / folhas, (L * (i + 1)) / folhas];
    const y = Math.min(o.chao(x0), o.chao(x1));
    const alto = Math.max(o.chao(x0), o.chao(x1)) + 2.15 + (i % 3) * 0.03;
    m.caixa(x0 + 0.01, x1 - 0.01, y - 0.05, alto, 0.04, 0.09, chapa, 'fedc');
    anotarSolido(o, x0, x1, y - 0.05, alto, 0, 0.09);
  }
  marcarPorta(o, L / 2);
  const w = Math.min(L - 1, 3);
  const y = o.chao(L / 2) + 1;
  m.placa(L / 2 - w / 2, L / 2 + w / 2, y, y + 0.8, 0.1, ACM('#e9e6da', 0.4));
  escrever(o, 'EM OBRAS', L / 2 - w / 2 + 0.1, L / 2 + w / 2 - 0.1, y + 0.14, y + 0.66, 0.105, legivel(ACM('#e9e6da'), '#26282b'));
  if (m.simples) return;
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i <= n; i++) for (const z of [-0.15, -2.6]) for (const d of [-0.06, 0.06]) {
      const x = Math.min(L - 0.2, Math.max(0.2, (L * i) / n)) + d;
      m.tubo([x, topo, z], [x + entre(r, -0.05, 0.05), topo + entre(r, 0.7, 1.05), z], 0.008, FERRUGEM, 3);
    }
    if (chance(r, 0.5)) m.caixa(L / 2 - 0.6, L / 2 + 0.6, topo + 0.06, topo + 0.5, -2.2, -1.4, PRETO, 'ftedcb');
  });
  m.caixa(0, L, topo, topo + 0.1, -0.2, 0.03, CONCRETO, 'ftc');
}
