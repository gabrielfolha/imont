import { MeshStandardMaterial } from 'three';
import type { Malha, P3 } from '../malha';
import { desenhar } from '../pintura';

/** Toda letra da rua mora numa imagem só: letreiro de loja, cavalete de propaganda, banca e ponto. Nenhum nome é de verdade. */
const [LADO, ALTO] = [1024, 1536];
const FAIXA = 100;

interface Letreiro {
  nome: string;
  frase: string;
  fundo: string;
  letra: string;
  fonte?: string;
}

const SERIFA = 'Georgia, "Times New Roman", serif';
const GIZ = '"Comic Sans MS", "Chalkboard SE", cursive';

export const LETREIROS: readonly Letreiro[] = [
  { nome: 'Mercadinho Pinhão Bravo', frase: 'secos, molhados e fofoca', fundo: '#8c2f22', letra: '#f6e7c1' },
  { nome: 'Auto Elétrica Faísca', frase: 'se deu curto, a gente encurta a conta', fundo: '#1d2f4f', letra: '#f4c430' },
  { nome: 'Padaria Miolo Mole', frase: 'pão quente às 6h e às 16h', fundo: '#c98a2b', letra: '#3b1f0f', fonte: SERIFA },
  { nome: 'Barbearia Navalha Cega', frase: 'corte, barba e coragem', fundo: '#222426', letra: '#e6e0d2', fonte: SERIFA },
  { nome: 'Bazar Tem Mas Acabou', frase: 'utilidades e inutilidades', fundo: '#d9d5ca', letra: '#8a2350' },
  { nome: 'Tijolo Torto', frase: 'materiais para construção', fundo: '#3d5b41', letra: '#f1ecdc' },
  { nome: 'Lanches Xis Tudo Mesmo', frase: 'fecha quando acaba', fundo: '#f0c23a', letra: '#7c1d14' },
  { nome: 'Relojoaria Hora Errada', frase: 'conserto na hora, às vezes', fundo: '#5b4a63', letra: '#efe6d2', fonte: SERIFA },
  { nome: 'Pet Bicho Sossegado', frase: 'banho, tosa e ração', fundo: '#2d7f86', letra: '#ffffff' },
  { nome: 'Papelaria Ponta Fina', frase: 'xerox, presente e volta às aulas', fundo: '#e8e4d8', letra: '#24508c' },
];

type Celula = readonly [x: number, y: number, l: number, a: number];
const CELULAS = {
  pastel: [0, 1000, 256, 384], prato: [256, 1000, 256, 384], corte: [512, 1000, 256, 384], revistas: [768, 1000, 256, 384],
  banca: [0, 1384, 512, 152], onibus: [512, 1384, 152, 152], carreto: [664, 1384, 360, 152],
} as const satisfies Record<string, Celula>;
export type Escrito = keyof typeof CELULAS;

function pintar(c: CanvasRenderingContext2D): void {
  const fundo = ([x, y, l, a]: Celula, cor: string) => {
    c.fillStyle = cor;
    c.fillRect(x, y, l, a);
  };
  const texto = (t: string, x: number, y: number, tamanho: number, cor: string, largura: number, fonte = 'system-ui, sans-serif', peso = 700) => {
    c.fillStyle = cor;
    c.font = `${peso} ${tamanho}px ${fonte}`;
    c.fillText(t, x, y, largura);
  };
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  LETREIROS.forEach((l, i) => {
    const y = i * FAIXA;
    fundo([0, y, LADO, FAIXA], l.fundo);
    texto(l.nome, LADO / 2, y + 40, 52, l.letra, 450, l.fonte, 800);
    texto(l.frase, LADO / 2, y + 79, 22, l.letra, 420, 'system-ui, sans-serif', 500);
  });
  const quadro = (e: Escrito, cor: string, borda: string, linhas: readonly (readonly [string, number, number, string])[], fonte: string) => {
    const [x, y, l, a] = CELULAS[e];
    fundo([x, y, l, a], borda);
    fundo([x + 10, y + 10, l - 20, a - 20], cor);
    for (const [t, dy, tamanho, tinta] of linhas) texto(t, x + l / 2, y + dy, tamanho, tinta, l - 40, fonte);
  };
  quadro('pastel', '#20302a', '#8a6138', [['HOJE TEM', 62, 38, '#f4d06f'], ['PASTEL', 130, 62, '#ffffff'], ['de carne', 192, 34, '#dfe8df'], ['de queijo', 236, 34, '#dfe8df'], ['de vento', 280, 34, '#dfe8df'], ['o de vento é mais leve', 340, 21, '#f4d06f']], GIZ);
  quadro('prato', '#f3e9cf', '#8c2f22', [['PRATO', 62, 54, '#8c2f22'], ['FEITO', 118, 54, '#8c2f22'], ['arroz, feijão,', 186, 30, '#33302b'], ['bife e saudade', 224, 30, '#33302b'], ['da mãe', 262, 30, '#33302b'], ['R$ 19,90', 330, 48, '#8c2f22']], 'system-ui, sans-serif');
  quadro('corte', '#24508c', '#e8e4d8', [['CORTE', 70, 58, '#ffffff'], ['e barba', 128, 38, '#f4d06f'], ['R$ 40', 206, 62, '#ffffff'], ['orelha inteira', 280, 30, '#dfe6f0'], ['ou o dinheiro de volta', 318, 22, '#dfe6f0']], 'system-ui, sans-serif');
  // revistas penduradas: capas de cor, sem nome nenhum
  const [rx, ry, rl, ra] = CELULAS.revistas;
  fundo([rx, ry, rl, ra], '#3a332c');
  const cores = ['#c23b2e', '#e2b13c', '#2f6fa8', '#4f8f56', '#e7e1d3', '#a5447e', '#2a2c30', '#e08a3a'];
  for (let j = 0; j < 7; j++) for (let i = 0; i < 6; i++) {
    const [x, y, cor] = [rx + 8 + i * 41, ry + 8 + j * 54, cores[(i * 3 + j * 5) % cores.length]!];
    fundo([x, y, 36, 47], cor);
    fundo([x + 3, y + 4, 30, 8], '#f4efe2');
    fundo([x + 6, y + 18, 24, 22], cores[(i * 5 + j * 3 + 2) % cores.length]!);
  }
  const [bx, by, bl, ba] = CELULAS.banca;
  fundo([bx, by, bl, ba], '#1f5a3c');
  texto('BANCA DO SEU NADO', bx + bl / 2, by + 60, 50, '#f6e7c1', bl - 40, undefined, 800);
  texto('jornal de ontem com notícia de hoje', bx + bl / 2, by + 116, 25, '#f6e7c1', bl - 40, undefined, 500);
  const [ox, oy, ol, oa] = CELULAS.onibus;
  fundo([ox, oy, ol, oa], '#24508c');
  // ônibus de frente
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(ox + 38, oy + 24, 76, 88, 10);
  c.fill();
  fundo([ox + 46, oy + 38, 60, 34], '#24508c');
  for (const x of [48, 92]) fundo([ox + x, oy + 86, 12, 9], '#24508c');
  for (const x of [46, 92]) fundo([ox + x, oy + 112, 14, 14], '#ffffff');
  const [cx, cy, cl, ca] = CELULAS.carreto;
  fundo([cx, cy, cl, ca], '#f2ead0');
  texto('FAÇO CARRETO', cx + cl / 2, cy + 52, 44, '#8c2f22', cl - 24, undefined, 800);
  texto('e não faço pergunta', cx + cl / 2, cy + 106, 30, '#26292b', cl - 24);
}

export const criarEscritos = (): MeshStandardMaterial => new MeshStandardMaterial({ map: desenhar(LADO, ALTO, pintar), roughness: 0.6 });

function colar(m: Malha, cantos: readonly [P3, P3, P3, P3], [x, y, l, a]: Celula): void {
  const [u0, u1, v0, v1] = [x / LADO, (x + l) / LADO, 1 - (y + a) / ALTO, 1 - y / ALTO];
  m.face(cantos, { camada: 'liso', tinta: [1, 1, 1], baixo: 'liso', falha: 0, sujeira: 0, aspereza: 1, metal: false, classe: 'escrito' }, { uvs: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
}

/** Cola um escrito num quadrilátero, a partir do canto de baixo à esquerda de quem lê. */
export const escrever = (m: Malha, e: Escrito, cantos: readonly [P3, P3, P3, P3]): void => colar(m, cantos, CELULAS[e]);

/** Quanto da faixa, em pontos, o nome mais comprido ocupa. */
const DO_NOME = 460;

/** Letreiro de loja em pé na profundidade z. A chapa larga mostra mais fundo, e na estreita a letra diminui: não estica nem é cortada. */
export function escreverLetreiro(m: Malha, i: number, x0: number, x1: number, y0: number, y1: number, z: number): void {
  const l = Math.min(LADO, Math.max(DO_NOME, (FAIXA * (x1 - x0)) / (y1 - y0)));
  const sobra = Math.max(0, (y1 - y0 - (FAIXA * (x1 - x0)) / l) / 2);
  colar(m, [[x0, y0 + sobra, z], [x1, y0 + sobra, z], [x1, y1 - sobra, z], [x0, y1 - sobra, z]], [(LADO - l) / 2, i * FAIXA + 1, l, FAIXA - 2]);
}
