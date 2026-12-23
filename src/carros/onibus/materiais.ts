/** Materiais do ônibus: a paleta comum com cores a mais, a pintura em três partes e o atlas com letreiros acesos. */
import { DataTexture, LinearFilter, MeshStandardMaterial, RGBAFormat, SRGBColorSpace } from 'three';
import type { MeshPhysicalMaterial, Texture } from 'three';
import type { Malha } from '../comum/malha';
import { T, TOTAL_TINTAS, criarAtlas, desenharPlaca, materiaisComuns, materialPintura } from '../comum/materiais';
import { type Servico, ateOFim } from '../../vida/servicos';

/** Cores que só o ônibus tem, no fim da paleta comum. */
const NOVAS = {
  balaustre: ['#f0ad00', 0.34, 0.05],
  bancoCasco: ['#50606c', 0.6, 0],
  bancoPano: ['#24508c', 0.95, 0],
  bancoPreferencial: ['#d9a514', 0.9, 0],
  piso: ['#5d6164', 0.75, 0],
  parede: ['#c9cdcd', 0.7, 0],
  tetoClaro: ['#dcdfde', 0.75, 0],
  faixaAmarela: ['#f5c400', 0.55, 0],
  prataRoda: ['#c3c7ca', 0.36, 0.6],
} as const satisfies Record<string, readonly [string, number, number]>;
type Nova = keyof typeof NOVAS;
const NOMES = Object.keys(NOVAS) as Nova[];
export const TOTAL = TOTAL_TINTAS + NOMES.length;
export const B = { ...T, ...(Object.fromEntries(NOMES.map((n, i) => [n, TOTAL_TINTAS + i])) as Record<Nova, number>) };

/** Copia a textura da paleta comum e emenda as colunas novas. */
function alargar(origem: DataTexture, coluna: (n: Nova, y: number) => readonly [number, number, number], srgb: boolean) {
  const { data, width: l0, height: a } = origem.image as unknown as { data: Uint8Array; width: number; height: number };
  const px = l0 / TOTAL_TINTAS;
  const l = px * TOTAL;
  const d = new Uint8Array(l * a * 4);
  for (let y = 0; y < a; y++) {
    d.set(data.subarray(y * l0 * 4, (y + 1) * l0 * 4), y * l * 4);
    NOMES.forEach((n, i) => {
      for (let x = 0; x < px; x++) d.set([...coluna(n, y / (a - 1)), 255], (y * l + l0 + i * px + x) * 4);
    });
  }
  const t = new DataTexture(d, l, a, RGBAFormat);
  t.magFilter = t.minFilter = LinearFilter;
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------ pintura

/** Que parte da pintura cada chapa usa: o desenho por posição, só o branco ou só a cor trocável. */
export const ZONA = { desenho: 0.5, branco: 0.1, cor: 0.9 } as const;
/** Marca os vértices criados por `fazer` com uma zona da pintura. */
export function comZona(m: Malha, zona: keyof typeof ZONA, fazer: () => void) {
  const de = m.uv.length;
  fazer();
  for (let i = de + 1; i < m.uv.length; i += 2) m.uv[i] = ZONA[zona];
}

/**
 * Branco, cor trocável e preto saem de contas com a posição, no próprio material:
 * as bordas ficam nítidas de perto e a chapa não precisa ser recortada.
 */
const DESENHO = /* glsl */ `
float borda(float d) { float w = fwidth(d) * 0.75 + 1e-5; return smoothstep(-w, w, d); }
float vinco(float d, float l) { float w = fwidth(d) + 1e-5; return (1.0 - smoothstep(l, l + w, abs(d))) * clamp(l * 2.5 / w, 0.0, 1.0); }
/** x: cor trocável, y: preto, z: fresta entre chapas. */
vec3 desenhoOnibus(vec3 p) {
  float onda = smoothstep(-0.9, -5.7, p.z);
  float alto = 0.985 + 2.9 * onda * onda + 0.13 * smoothstep(4.4, 5.7, p.z);
  float baixo = 0.70 - 0.5 * smoothstep(0.2, -3.6, p.z) - 0.01 * smoothstep(4.6, 6.0, p.z);
  float cor = min(borda(alto - p.y), borda(p.y - baixo));
  float filete = min(borda(alto + 0.125 - p.y), borda(p.y - alto - 0.075)) * borda(4.3 + 1.6 * (p.y - alto - 0.1) - p.z);
  cor = max(cor, filete);

  float lado = step(0.0, p.x);
  float desce = smoothstep(3.7, 5.5, p.z);
  float pe = mix(1.36, 1.10, desce);
  float topo = mix(2.755, 2.95, smoothstep(3.7, 4.5, p.z));
  // a ponta de trás da faixa preta tem os cantos redondos
  vec2 falta = max(vec2(0.0), 0.16 - vec2(min(p.y - pe, topo - p.y), p.z + 6.14));
  float preto = borda(p.y - pe) * borda(topo - p.y) * borda(0.16 - length(falta));
  // traseira: moldura do vidro e grade do motor
  float meia = 1.02 - 0.05 * (p.y - 1.7);
  preto = max(preto, borda(meia - abs(p.x)) * borda(p.y - 1.70) * borda(2.84 - p.y) * step(p.z, -6.5));
  preto = max(preto, borda(0.43 - p.y) * step(abs(p.z), 6.9) * step(p.y, 0.6));

  float f = 0.0;
  float saia = step(p.y, 1.34) * step(abs(p.z), 6.3);
  float esq = saia * lado;
  float dir = saia * (1.0 - lado);
  f = max(f, esq * max(max(vinco(p.z - 2.02, 0.003), vinco(p.z - 0.35, 0.003)), max(vinco(p.z + 1.55, 0.003), vinco(p.z + 2.42, 0.003))));
  f = max(f, dir * max(vinco(p.z - 2.02, 0.003), vinco(p.z + 2.42, 0.003)));
  f = max(f, esq * step(p.z, 0.35) * step(-1.55, p.z) * vinco(p.y - 0.62, 0.0025));
  f = max(f, vinco(p.y - 2.80, 0.0025) * step(p.z, 3.4) * step(-6.3, p.z));
  float gomo = abs(mod(p.z + 0.62, 1.42) - 0.71);
  f = max(f, step(2.80, p.y) * step(abs(p.z), 5.2) * vinco(gomo - 0.71, 0.0025));
  // frente: emenda do para-choque, na divisa das cores
  f = max(f, step(5.2, p.z) * vinco(p.y - baixo, 0.003));
  // traseira: tampa do motor e para-choque
  float costas = step(p.z, -6.55);
  float tampa = 0.93 - 0.06 * (1.7 - p.y);
  f = max(f, costas * step(p.y, 1.70) * step(0.74, p.y) * vinco(abs(p.x) - tampa, 0.003));
  f = max(f, costas * step(abs(p.x), tampa) * vinco(p.y - 0.74, 0.003));
  return vec3(cor, preto, f);
}
`;

export function pinturaOnibus(): MeshPhysicalMaterial {
  const m = materialPintura();
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLugar;\nvarying float vZona;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLugar = position;\nvZona = uv.y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLugar;\nvarying float vZona;\n${DESENHO}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 partes = desenhoOnibus(vLugar);
        if (vZona < 0.3) partes = vec3(0.0);
        else if (vZona > 0.7) partes = vec3(1.0, 0.0, 0.0);
        diffuseColor.rgb = mix(vec3(0.80, 0.815, 0.80), diffuseColor.rgb, partes.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0035, 0.004, 0.0045), partes.y);
        diffuseColor.rgb *= 1.0 - 0.88 * partes.z;`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= partes.x * (1.0 - partes.y);');
  };
  m.customProgramCacheKey = () => 'onibus';
  return m;
}

// ------------------------------------------------------------ atlas

/** Pedaço do atlas de 1024 x 512, em pixels a partir do canto de cima. */
const janela = (x: number, y: number, l: number, a: number) => [x / 1024, 1 - (y + a) / 512, (x + l) / 1024, 1 - y / 512] as const;
export const J = {
  placa: janela(0, 0, 512, 128),
  frente: janela(0, 130, 1024, 136),
  lado: janela(0, 268, 512, 124),
  tras: janela(514, 268, 250, 124),
  luz: janela(780, 280, 40, 100),
  frase: janela(514, 2, 508, 60),
  prefixo: janela(514, 66, 250, 60),
  acesso: janela(770, 66, 60, 60),
  limite: janela(834, 66, 60, 60),
  curva: janela(898, 66, 60, 60),
  painel: janela(0, 396, 512, 116),
  aviso: janela(514, 396, 250, 114),
  roteiro: janela(768, 396, 254, 114),
} as const;

/** Letreiro de pontos: escreve pequeno, lê os pixels e acende uma bolinha por ponto. */
function pontos(g: CanvasRenderingContext2D, x: number, y: number, passo: number, colunas: number, linhas: number, apagado: boolean, escrever: (c: CanvasRenderingContext2D) => void) {
  const t = document.createElement('canvas');
  t.width = colunas;
  t.height = linhas;
  const c = t.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#000';
  c.fillRect(0, 0, colunas, linhas);
  c.fillStyle = '#fff';
  c.textBaseline = 'middle';
  escrever(c);
  const d = c.getImageData(0, 0, colunas, linhas).data;
  g.fillStyle = '#050505';
  g.fillRect(x, y, colunas * passo, linhas * passo);
  for (let j = 0; j < linhas; j++)
    for (let i = 0; i < colunas; i++) {
      const k = d[(j * colunas + i) * 4]! / 255;
      if (k < 0.42 && !apagado) continue;
      g.fillStyle = k >= 0.42 ? '#ffa526' : '#17120a';
      g.beginPath();
      g.arc(x + (i + 0.5) * passo, y + (j + 0.5) * passo, passo * (k >= 0.42 ? 0.46 : 0.3), 0, 7);
      g.fill();
    }
}

function letreiros(g: CanvasRenderingContext2D, apagado: boolean) {
  const fonte = (px: number, peso = 700) => `${peso} ${px}px "Helvetica Neue", Arial, sans-serif`;
  pontos(g, 0, 130, 4, 256, 34, apagado, (c) => {
    c.font = fonte(33, 800);
    c.fillText('404-X', 5, 18.5);
    c.font = fonte(33, 700);
    c.fillText('LOGO ALI', 109, 18.5, 143);
  });
  pontos(g, 0, 268, 4, 128, 31, apagado, (c) => {
    c.font = fonte(17, 800);
    c.fillText('404-X', 3, 9);
    c.fillText('LOGO ALI', 54, 9, 72);
    c.font = fonte(12, 700);
    c.fillText('VIA DEPOIS DA CURVA', 3, 24, 122);
  });
  pontos(g, 514, 268, 4, 62, 31, apagado, (c) => {
    c.font = fonte(25, 800);
    c.fillText('404-X', 2, 17, 58);
  });
  g.fillStyle = '#fff4df';
  g.fillRect(776, 272, 48, 116);
}

function pintarAtlas(g: CanvasRenderingContext2D) {
  const fonte = (px: number, peso = 700) => `${peso} ${px}px "Helvetica Neue", Arial, sans-serif`;
  desenharPlaca(g, 'IMT 0404');
  letreiros(g, true);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e9ebe8';
  g.fillRect(514, 0, 510, 64);
  g.fillStyle = '#15181a';
  g.font = fonte(30, 800);
  g.fillText('SE DEU PRA LER, TÁ PERTO DEMAIS', 768, 33, 488);
  // prefixo do carro, para a faixa preta
  g.fillStyle = '#08090a';
  g.fillRect(514, 64, 254, 64);
  g.fillStyle = '#eef0ee';
  g.font = fonte(56, 800);
  g.fillText('40 404', 639, 98, 236);
  // acessibilidade: uma pessoa na cadeira, de lado
  const bloco = (x: number, cor: string) => {
    g.fillStyle = cor;
    g.fillRect(x, 64, 64, 64);
  };
  bloco(768, '#1d57b0');
  g.strokeStyle = g.fillStyle = '#ffffff';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(797, 79, 5, 0, 7);
  g.fill();
  g.beginPath();
  g.moveTo(797, 88);
  g.lineTo(798, 101);
  g.lineTo(811, 101);
  g.lineTo(817, 114);
  g.stroke();
  g.beginPath();
  g.arc(797, 106, 12, 0.35, 4.2);
  g.stroke();
  // limite de velocidade
  bloco(832, '#e9ebe8');
  g.beginPath();
  g.arc(864, 96, 26, 0, 7);
  g.lineWidth = 7;
  g.strokeStyle = '#c3160f';
  g.stroke();
  g.fillStyle = '#15181a';
  g.font = fonte(28, 800);
  g.fillText('50', 864, 98);
  // cuidado: veículo longo na curva
  bloco(896, '#f5c400');
  g.fillStyle = g.strokeStyle = '#15181a';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(912, 116);
  g.quadraticCurveTo(912, 88, 938, 86);
  g.stroke();
  g.beginPath();
  g.moveTo(936, 72);
  g.lineTo(952, 86);
  g.lineTo(936, 100);
  g.fill();
  // quadro de instrumentos
  g.fillStyle = '#0a0b0c';
  g.fillRect(0, 394, 512, 118);
  for (const [x, n, r] of [[140, 6, ['0', '20', '40', '60', '80', '100', '120']], [372, 6, ['0', '5', '10', '15', '20', '25', '30']]] as const) {
    g.fillStyle = '#15181a';
    g.beginPath();
    g.arc(x, 454, 54, 0, 7);
    g.fill();
    g.strokeStyle = g.fillStyle = '#e8ebe6';
    g.font = fonte(11, 600);
    for (let i = 0; i <= n * 2; i++) {
      const a = Math.PI * (0.78 + (1.44 * i) / (n * 2));
      g.lineWidth = i % 2 ? 1 : 2.2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 51, 454 + Math.sin(a) * 51);
      g.lineTo(x + Math.cos(a) * 45, 454 + Math.sin(a) * 45);
      g.stroke();
      if (i % 2 === 0) g.fillText(r[i / 2]!, x + Math.cos(a) * 34, 454 + Math.sin(a) * 34);
    }
  }
  g.fillStyle = '#0d2416';
  g.fillRect(214, 420, 84, 62);
  g.fillStyle = '#7fd08a';
  g.font = fonte(13, 600);
  g.fillText('12:04', 256, 437);
  g.fillText('PORTAS OK', 256, 464, 78);
  // avisos de dentro
  g.fillStyle = '#f3f1e6';
  g.fillRect(514, 394, 252, 118);
  g.fillStyle = '#15181a';
  g.font = fonte(25, 800);
  g.fillText('PUXE A CORDINHA', 640, 424, 232);
  g.font = fonte(20, 600);
  g.fillText('com carinho. Ela também', 640, 455, 232);
  g.fillText('trabalha no feriado.', 640, 483, 232);
  g.fillStyle = '#ffffff';
  g.fillRect(768, 394, 256, 118);
  g.strokeStyle = '#0b7a72';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(786, 440);
  g.lineTo(1006, 440);
  g.stroke();
  g.fillStyle = '#15181a';
  g.font = fonte(17, 800);
  g.fillText('404-X  LOGO ALI', 896, 412);
  g.font = fonte(12, 600);
  ['Garagem', 'Padaria', 'Outra padaria', 'Curva', 'Logo ali'].forEach((t, i) => {
    const x = 794 + i * 51;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, 440, 7, 0, 7);
    g.fill();
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#15181a';
    g.fillText(t, x + (i ? (i > 3 ? -8 : 0) : 8), 462 + (i % 2) * 18, 74);
  });
}

function pintarBrilho(g: CanvasRenderingContext2D) {
  g.fillStyle = '#000000';
  g.fillRect(0, 0, 1024, 512);
  letreiros(g, false);
}

let prontos: { paleta: MeshStandardMaterial; placas: MeshStandardMaterial } | null = null;
export const materiaisOnibus = () => ateOFim(materiaisAosPoucos());

export function* materiaisAosPoucos(): Servico<NonNullable<typeof prontos>> {
  if (prontos) return prontos;
  const comum = materiaisComuns().paleta;
  const cor = alargar(comum.map as DataTexture, (n) => [1, 3, 5].map((i) => parseInt(NOVAS[n][0].slice(i, i + 2), 16)) as unknown as [number, number, number], true);
  const orm = alargar(comum.roughnessMap as DataTexture, (n, k) => [k * 255, NOVAS[n][1] * 255, NOVAS[n][2] * 255], false);
  const paleta = new MeshStandardMaterial({ name: 'paletaOnibus', map: cor, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 });
  yield;
  const map: Texture = criarAtlas(pintarAtlas);
  yield;
  const placas = new MeshStandardMaterial({ name: 'placasOnibus', map, roughness: 0.55, metalness: 0, emissive: '#ffffff', emissiveMap: criarAtlas(pintarBrilho), emissiveIntensity: 1.1 });
  return (prontos = { paleta, placas });
}
