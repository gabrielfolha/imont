// Prepara o jeito de andar das pessoas do jogo: node ferramentas/movimento/preparar.mjs <pasta com as gravações>
// Movimento: CMU Graphics Lab Motion Capture Database (NSF Grant 0196217), livre para qualquer uso. As gravações ficam fora do repositório.
// Sai src/pessoas/anim/gravado.ts: um ciclo médio de passada para cada ritmo, igual dos dois lados.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FASES, ciclosDe } from './ciclos.mjs';
import { lerEsqueleto, lerQuadros } from './ler.mjs';

const pasta = process.argv[2];
if (!pasta) throw new Error('uso: node ferramentas/movimento/preparar.mjs <pasta com as gravações>');
/** Polegadas de 0,45 para metros. */
const ESCALA = 0.056444;
/** De cada ritmo, as gravações e o quadro em que a pessoa já anda firme. */
const RITMOS = {
  devagar: [['16', '15', 0]],
  normal: [['16', '31', 210], ['35', '01', 0]],
  depressa: [['16', '21', 0]],
  trote: [['16', '35', 0], ['35', '17', 0]],
};
/** Quantas voltas de cada curva ficam. */
const HARMONICAS = 7;
const GRAU = Math.PI / 180;

const media = (l) => l.reduce((a, x) => a + x, 0) / l.length;
const mediaDe = (series) => series[0].map((_, i) => media(series.map((s) => s[i])));
const esqueletos = new Map();
const esqueleto = (quem) => esqueletos.get(quem) ?? esqueletos.set(quem, lerEsqueleto(join(pasta, `${quem}.asf`), ESCALA)).get(quem);

/** Canais do corpo, na ordem de CANAIS: [de onde vem, componente, 1 se é igual dos dois lados ou -1 se troca de sinal]. */
const TRONCO = [
  ['lugar', 0, -1], ['lugar', 1, 1], ['lugar', 2, 1],
  ...['quadril', 'cintura', 'peito', 'cabeca'].flatMap((n) => [[n, 0, 1], [n, 1, -1], [n, 2, -1]]),
];
const BRACO = [['braco', 0, 1], ['braco', 1, -1], ['braco', 2, -1], ['resto', 0, 1], ['resto', 1, -1], ['resto', 2, 1], ['resto', 3, -1]];

/** Curva de um canal, com o lado direito trazido para o esquerdo meio ciclo depois. */
function canais({ corpos }) {
  const meia = FASES / 2;
  const juntar = (a, b, sinal) => Array.from({ length: FASES }, (_, i) => (a(i) + sinal * b((i + meia) % FASES)) / 2);
  return [
    ...TRONCO.map(([n, k, s]) => juntar((i) => corpos[n][i][k], (i) => corpos[n][i][k], s)),
    ...BRACO.map(([n, k, s]) => juntar((i) => corpos[`${n}E`][i][k], (i) => corpos[`${n}D`][i][k], s)),
  ];
}
/** Média e voltas: [média, cos 1, sen 1, cos 2, sen 2...]. */
const voltas = (c) => [media(c), ...Array.from({ length: HARMONICAS }, (_, h) => ['cos', 'sin'].map((f) => (2 / FASES) * c.reduce((t, x, i) => t + x * Math[f]((2 * Math.PI * (h + 1) * i) / FASES), 0))).flat()];

/** O pé de verdade amassa no calcanhar e dobra na ponta; o do jogo é duro e gira um pouco menos. */
const pe = (a) => (a < 0 ? a * 0.85 : a > 50 * GRAU ? 50 * GRAU + (a - 50 * GRAU) * 0.7 : a);
const degrau = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const inteiros = (l, passo) => `[${l.map((x) => Math.round(x / passo) || 0).join(',')}]`;
const linhas = [];
const conta = {};
for (const [ritmo, lista] of Object.entries(RITMOS)) {
  // cada gravação pesa igual, tenha quantos ciclos tiver
  const gravacoes = lista.map(([quem, qual, de]) => ciclosDe(lerQuadros(join(pasta, `${quem}_${qual}.amc`), esqueleto(quem)).slice(de), esqueleto(quem)));
  const numero = (nome) => media(gravacoes.map((c) => media(c.map((x) => x[nome]))));
  const tabela = (nome) => mediaDe(gravacoes.map((c) => mediaDe(c.map((x) => x[nome]))));
  const cs = gravacoes.map((c) => c.map(canais));
  const curvas = cs[0][0].map((_, q) => voltas(mediaDe(cs.map((c) => mediaDe(c.map((x) => x[q]))))));
  const altura = tabela('altura').map((x, i) => Math.max(0, x) * degrau(1, 0.85, i / 40));
  const avanco = tabela('avanco');
  const [v, passo, apoio] = ['v', 'passo', 'apoio'].map(numero);
  const frente = numero('frente') / (2 * passo * apoio);
  conta[ritmo] = { ciclos: gravacoes.map((c) => c.length), v: v.toFixed(2), passo: passo.toFixed(3), apoio: apoio.toFixed(3), frente: frente.toFixed(2), medias: curvas.map((c, i) => (c[0] * (i < 3 ? 100 : 1 / GRAU)).toFixed(1)).join(' ') };
  linhas.push(`  // ${ritmo}
  {
    v: ${v.toFixed(2)}, passo: ${passo.toFixed(3)}, apoio: ${apoio.toFixed(3)}, frente: ${frente.toFixed(2)},
    rola: ${inteiros(tabela('rola').map(pe), 0.002)},
    noAr: ${inteiros(tabela('noAr').map(pe), 0.002)},
    avanco: ${inteiros(avanco, 0.001)},
    altura: ${inteiros(altura, 0.0005)},
    corpo: [
${curvas.map((c) => `      ${inteiros(c, 0.0005)},`).join('\n')}
    ],
  },`);
}
const nomes = [...['x', 'y', 'z'].map((k) => `lugar ${k}`), ...['quadril', 'cintura', 'peito', 'cabeca'].flatMap((n) => ['x', 'y', 'z'].map((k) => `${n} ${k}`)), 'braco x', 'braco y', 'braco z', 'cotovelo', 'torce', 'mao x', 'mao z'];
const texto = `/**
 * Gerado por ferramentas/movimento/preparar.mjs. Movimento: CMU Graphics Lab Motion Capture Database (NSF Grant 0196217).
 * Um ciclo de dois passos por ritmo, para quem tem 1,70 m; começa quando o calcanhar esquerdo bate.
 * \`rola\` e \`noAr\` (passo de 0,002 rad), \`avanco\` (milésimos) e \`altura\` (meio milímetro) são do pé no chão e no ar.
 * \`corpo\`: por canal, a média e ${HARMONICAS} voltas de cosseno e seno, em passos de 0,0005 (metro ou radiano): ${nomes.join(', ')}.
 */
export const PASSOS_GRAVADOS: readonly PassoGravado[] = [
${linhas.join('\n')}
];

export interface PassoGravado {
  /** Velocidade, em m/s; comprimento de um passo, em metros; parte do ciclo com o pé no chão; e quanto do apoio fica à frente do quadril. */
  v: number;
  passo: number;
  apoio: number;
  frente: number;
  rola: readonly number[];
  noAr: readonly number[];
  avanco: readonly number[];
  altura: readonly number[];
  corpo: readonly (readonly number[])[];
}
`;
writeFileSync(new URL('../../src/pessoas/anim/gravado.ts', import.meta.url), texto);
console.log(JSON.stringify(conta, null, 1), `${(texto.length / 1024).toFixed(1)} KB`);
