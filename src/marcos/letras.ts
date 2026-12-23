import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat } from 'three';
import { AVISOS, ICONES, type Icone, NOMES } from './nomes';

/*
 * Uma folha só com todos os letreiros: o recorte de cada texto sai de uma conta, sem medir letra nenhuma,
 * então quem monta a cidade fora da tela (worker) acha o mesmo lugar que quem pinta a folha.
 * O texto curto que o jogo já conhece tem um quadro inteiro; o resto (nome de comércio de verdade, que vem com a cidade, e nome
 * comprido) se compõe com as letras avulsas do fim da folha.
 */

/** Retângulo na folha, de 0 a 1, e a proporção largura/altura. */
export interface Recorte {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  razao: number;
}

const LARGO = 2048;
const COMPRIDO = 4096;
const ALTO = 54;
const VAO = 6;
/** Traços diferentes: grossa, estreita, com serifa e de pincel. */
const FONTES = [
  '900 $px "Arial Black", "Helvetica Neue", Arial, sans-serif',
  'bold $px "Trebuchet MS", "Helvetica Neue", Arial, sans-serif',
  'italic bold $px Georgia, "Times New Roman", serif',
  'bold italic $px "Brush Script MT", "Snell Roundhand", "Comic Sans MS", cursive',
] as const;
const LARGURAS = [0.7, 0.56, 0.58, 0.46] as const;

interface Celula {
  texto: string;
  fonte: number;
  x: number;
  y: number;
  l: number;
}

/** Mais comprido que isto, o texto é composto letra a letra: na folha ele ocuparia meia linha. */
const INTEIRO = 24;

// Letra avulsa: a largura (milésimos do corpo) vem desta tabela, igual para quem monta e para quem pinta. A fonte do computador
// pode ser outra: a pintura estica cada letra até a largura daqui.
const CARACTERES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,&-\'/!+:ºª';
const AVULSAS = [
  { fonte: 0, vao: 333, l: '778 778 778 833 722 667 833 833 389 667 833 667 944 833 833 722 833 778 722 722 833 778 1000 778 778 722 667 667 667 667 667 389 667 667 333 333 667 333 1000 667 667 667 667 444 611 444 667 611 944 667 611 556 667 667 667 667 667 667 667 667 667 667 333 333 889 333 278 278 333 660 333 400 400' },
  { fonte: 1, vao: 301, l: '633 596 612 643 570 583 671 683 278 532 617 552 745 667 703 586 709 610 511 612 678 622 884 602 613 560 532 581 511 580 574 370 501 592 298 366 547 295 859 590 565 582 582 427 430 396 590 527 784 552 533 527 585 585 585 585 585 585 585 585 585 585 367 367 706 367 229 390 367 585 367 450 450' },
  { fonte: 2, vao: 254, l: '757 757 723 830 722 687 810 912 464 604 831 691 1032 845 824 701 824 795 649 684 800 767 1128 812 729 669 664 634 537 653 565 398 602 677 380 372 652 357 1020 684 624 655 638 518 505 403 673 589 873 593 598 531 710 710 710 710 710 710 710 710 710 710 328 328 881 379 260 469 380 680 380 480 480' },
].map(({ fonte, vao, l }) => {
  const larguras = new Map(l.split(' ').map((n, i) => [CARACTERES[i]!, Number(n) / 1000]));
  larguras.set(' ', vao / 1000);
  // o acento não muda a largura da letra
  for (const c of 'ÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç') larguras.set(c, larguras.get(c.normalize('NFD')[0]!)!);
  return { fonte, larguras };
});
/** Corpo das letras avulsas e, em partes dele, quanto a folha guarda acima e abaixo da linha. O acento da maiúscula cabe em cima. */
const CORPO = 45;
const [ACIMA, ABAIXO] = [0.96, 0.24];
/** Sobra dos lados de cada letra, para a perna que passa da largura dela. */
const FOLGA = 4;

const celulas = new Map<string, Celula>();
const avulsas = new Map<string, { x: number; y: number; l: number }>();
const icones = new Map<Icone, { x: number; y: number }>();
{
  // cada texto vai para a primeira linha em que cabe, do mais comprido para o mais curto
  const linhas: number[] = [];
  const por = (l: number): { x: number; y: number } => {
    let k = linhas.findIndex((x) => x + l + VAO <= LARGO);
    if (k < 0) k = linhas.push(VAO) - 1;
    const aqui = { x: linhas[k]!, y: VAO + k * (ALTO + VAO) };
    linhas[k]! += l + VAO;
    return aqui;
  };
  // nome de prédio é escrito pequeno em cima da porta: letra simples; o pincel e a serifa ficam para as lojas
  const PREDIAIS = new Set<string>([...NOMES.escritorios, ...NOMES.apartamentos, ...NOMES.galeria, ...NOMES.hospital, ...NOMES.clinica, ...NOMES.escola, ...NOMES.igreja]);
  const nomes = [...new Set(Object.values(NOMES).flat())];
  const textos = [...nomes.map((texto, i) => ({ texto, fonte: PREDIAIS.has(texto) ? 1 : i % 4 })).filter((t) => t.texto.length <= INTEIRO), ...AVISOS.map((texto) => ({ texto, fonte: texto === 'Parque do Alvorecer' ? 3 : 1 }))]
    .map((t) => ({ ...t, l: Math.round(t.texto.length * ALTO * LARGURAS[t.fonte]! + ALTO * 0.35) }));
  for (const t of textos.sort((a, b) => b.l - a.l)) celulas.set(t.texto, { ...t, ...por(t.l) });
  for (const i of ICONES) icones.set(i, por(ALTO));
  AVULSAS.forEach(({ larguras }, f) => { for (const [c, k] of larguras) if (c !== ' ') avulsas.set(`${f}${c}`, { l: k, ...por(Math.ceil(k * CORPO) + FOLGA * 2) }); });
  if (VAO + linhas.length * (ALTO + VAO) > COMPRIDO) throw new Error(`folha de letreiros cheia: ${linhas.length} linhas`);
}

const recorte = (x: number, y: number, l: number): Recorte => ({ u0: x / LARGO, u1: (x + l) / LARGO, v0: 1 - (y + ALTO) / COMPRIDO, v1: 1 - y / COMPRIDO, razao: l / ALTO });

/** Um texto pronto para escrever: os pedaços da folha, com o lugar de cada um em alturas do texto, e a largura total. */
export interface Letreiro {
  razao: number;
  pedacos: readonly { r: Recorte; x0: number; x1: number }[];
}

const COM_PERNA = /[gjpqyQÇç,]/;
const COM_ACENTO = /[ÁÀÂÃÉÊÍÓÔÕÚÜ]/;
const compostos = new Map<string, Letreiro>();

function compor(texto: string): Letreiro {
  // a letra de cada casa é sempre a mesma
  let semente = 7;
  for (const c of texto) semente = (Math.imul(semente, 31) + c.charCodeAt(0)) >>> 0;
  const f = ((semente ^ (semente >>> 9)) >>> 0) % AVULSAS.length;
  const { larguras } = AVULSAS[f]!;
  // só a faixa que o texto usa: sem acento em cima nem perna embaixo a letra enche a placa
  const sobe = COM_ACENTO.test(texto) ? ACIMA : 0.78;
  const desce = COM_PERNA.test(texto) ? ABAIXO : 0.03;
  const alto = sobe + desce;
  const folga = FOLGA / CORPO / alto;
  const pedacos: Letreiro['pedacos'][number][] = [];
  let x = 0;
  for (const c of texto) {
    const l = (larguras.get(c) ?? larguras.get(' ')!) / alto;
    const q = avulsas.get(`${f}${c}`);
    if (q) {
      const [topo, base] = [q.y + (ACIMA - sobe) * CORPO, q.y + (ACIMA + desce) * CORPO];
      pedacos.push({ x0: x - folga, x1: x + l + folga, r: { u0: q.x / LARGO, u1: (q.x + q.l * CORPO + FOLGA * 2) / LARGO, v0: 1 - base / COMPRIDO, v1: 1 - topo / COMPRIDO, razao: l + folga * 2 } });
    }
    x += l;
  }
  return { razao: Math.max(0.2, x), pedacos };
}

/** O texto inteiro da folha, se ele tem um quadro lá; senão, composto com as letras avulsas. Caractere que a folha não tem vira espaço. */
export function letreiroDe(texto: string): Letreiro {
  let l = compostos.get(texto);
  if (l) return l;
  const c = celulas.get(texto);
  if (c) {
    const r = recorte(c.x, c.y, c.l);
    l = { razao: r.razao, pedacos: [{ r, x0: 0, x1: r.razao }] };
  } else l = compor(texto);
  compostos.set(texto, l);
  return l;
}
export function recorteIcone(i: Icone): Recorte {
  const c = icones.get(i)!;
  return recorte(c.x, c.y, ALTO);
}

/** Pinta a folha: branco no preto, num canal só. A cor de cada letreiro vem do vértice. */
export function pintarLetras(): CanvasTexture {
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [LARGO, COMPRIDO];
  const g = tela.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, LARGO, COMPRIDO);
  g.fillStyle = g.strokeStyle = '#fff';
  g.textBaseline = 'alphabetic';
  for (const c of celulas.values()) {
    // acento e cedilha cabem inteiros na célula: a letra encolhe o quanto precisar
    const fonte = (px: number) => FONTES[c.fonte]!.replace('$', String(px));
    g.font = fonte(100);
    const cem = g.measureText(c.texto);
    const [sobe, desce] = [cem.actualBoundingBoxAscent, cem.actualBoundingBoxDescent];
    const corpo = Math.min(ALTO * 1.18, ((ALTO - 6) * 100) / (sobe + desce));
    g.font = fonte(corpo);
    const largura = g.measureText(c.texto).width;
    const k = Math.min(1.18, (c.l - 8) / largura);
    g.save();
    g.beginPath();
    g.rect(c.x, c.y, c.l, ALTO);
    g.clip();
    g.translate(c.x + c.l / 2, c.y + (ALTO + ((sobe - desce) * corpo) / 100) / 2);
    g.scale(k, 1);
    g.fillText(c.texto, -largura / 2, 0);
    g.restore();
  }
  AVULSAS.forEach(({ fonte, larguras }, f) => {
    g.font = FONTES[fonte]!.replace('$', String(CORPO));
    for (const [c, k] of larguras) {
      const q = avulsas.get(`${f}${c}`);
      if (!q) continue;
      g.save();
      g.beginPath();
      g.rect(q.x, q.y, q.l * CORPO + FOLGA * 2, ALTO);
      g.clip();
      g.translate(q.x + FOLGA, q.y + ACIMA * CORPO);
      g.scale((k * CORPO) / g.measureText(c).width, 1);
      g.fillText(c, 0, 0);
      g.restore();
    }
  });
  for (const [i, { x, y }] of icones) {
    g.save();
    g.translate(x, y);
    g.scale(ALTO / 100, ALTO / 100);
    desenharIcone(g, i);
    g.restore();
  }
  const t = new CanvasTexture(tela);
  t.colorSpace = NoColorSpace;
  t.format = RedFormat;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  return t;
}

/** Desenho num quadro de 100 por 100. */
function desenharIcone(g: CanvasRenderingContext2D, i: Icone): void {
  const cheio = (d: string) => g.fill(new Path2D(d));
  const traco = (d: string, l = 9) => {
    g.lineWidth = l;
    g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D(d));
  };
  const deFundo = (f: () => void) => {
    g.fillStyle = g.strokeStyle = '#000';
    f();
    g.fillStyle = g.strokeStyle = '#fff';
  };
  const furo = (d: string) => deFundo(() => cheio(d));
  const risco = (d: string, l = 6) => deFundo(() => traco(d, l));
  const roda = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  if (i === 'pao') {
    cheio('M10 62C4 36 32 24 50 24S96 36 90 62C88 78 72 78 50 78S12 78 10 62Z');
    for (const x of [32, 50, 68]) risco(`M${x + 6} 34L${x - 6} 56`);
  } else if (i === 'xicara') {
    cheio('M18 40H70V62C70 80 60 86 44 86S18 80 18 62Z');
    traco('M70 48C92 44 90 72 68 70', 8);
    for (const x of [32, 46, 60]) traco(`M${x} 30C${x - 8} 22 ${x + 8} 18 ${x} 8`, 5);
  } else if (i === 'carrinho') {
    traco('M8 20H22L34 62H76L88 30H26', 8);
    cheio(roda(40, 80, 8) + roda(72, 80, 8));
  } else if (i === 'cruz') cheio('M36 8H64V36H92V64H64V92H36V64H8V36H36Z');
  else if (i === 'cabide') traco('M50 40V32C64 30 60 12 48 16M50 40L92 74H8Z', 8);
  else if (i === 'sofa') cheio('M20 26H80C86 26 88 32 86 42C96 40 98 50 94 58L90 78H84V86H76V78H24V86H16V78H10L6 58C2 50 4 40 14 42C12 32 14 26 20 26Z');
  else if (i === 'chave') {
    traco('M34 66L74 26', 17);
    cheio(roda(26, 74, 19) + roda(76, 24, 19));
    furo('M66 10L78 24L92 12L98 0H70ZM34 90L22 76L8 88L2 100H30Z');
  } else if (i === 'pneu') {
    cheio(roda(50, 50, 44));
    furo(roda(50, 50, 24));
    cheio(roda(50, 50, 13));
    for (let k = 0; k < 14; k++) risco(`M${50 + 40 * Math.cos(k * 0.449)} ${50 + 40 * Math.sin(k * 0.449)}L${50 + 50 * Math.cos(k * 0.449 + 0.1)} ${50 + 50 * Math.sin(k * 0.449 + 0.1)}`, 4);
  } else if (i === 'garfo') {
    traco('M30 10V34M20 10V32C20 46 40 46 40 32V10M30 44V90', 7);
    cheio('M64 8C84 14 84 46 72 54V92H62V8Z');
  } else if (i === 'lanche') {
    cheio('M10 42C10 8 90 8 90 42ZM10 66H90C90 88 80 88 72 88H28C20 88 10 88 10 66Z');
    traco('M10 54C24 46 30 62 42 54S66 62 76 54L90 56', 8);
  } else if (i === 'bomba') {
    cheio('M16 12H60V92H16Z');
    furo('M24 22H52V44H24Z');
    traco('M62 40C76 40 70 74 80 74S88 40 84 34L72 18', 7);
  } else if (i === 'cifrao') traco('M74 30C66 12 28 14 28 34S74 48 74 68S34 90 24 70M50 6V94', 10);
  else if (i === 'carro') {
    cheio('M8 64V50L22 46L34 26H70L84 46L94 52V66H8Z');
    furo('M32 46L40 33H50V46ZM56 46V33H67L75 46Z');
    cheio(roda(28, 68, 11) + roda(74, 68, 11));
  } else if (i === 'cama') cheio('M6 20H16V54H44V32H78C90 32 94 42 94 54V82H84V70H16V82H6ZM20 36H38V50H20Z');
  else if (i === 'coracao') cheio('M50 90C10 60 4 44 8 28C14 8 40 8 50 28C60 8 86 8 92 28C96 44 90 60 50 90Z');
  else if (i === 'dente') cheio('M16 28C16 8 36 10 50 16C64 10 84 8 84 28C84 50 76 58 72 82C70 94 60 92 58 80C56 62 44 62 42 80C40 92 30 94 28 82C24 58 16 50 16 28Z');
  else if (i === 'lapis') {
    cheio('M14 86L20 62L68 14L86 32L38 80Z');
    risco('M22 62L38 78', 4);
    risco('M60 22L78 40', 4);
  } else if (i === 'bola') {
    cheio(roda(50, 50, 42));
    // gomo no meio e cinco cortados pela beirada
    g.save();
    g.clip(new Path2D(roda(50, 50, 42)));
    const gomo = (x: number, y: number, r: number, gira: number) => furo(`M${[0, 1, 2, 3, 4].map((k) => `${x + r * Math.sin(k * 1.2566 + gira)} ${y - r * Math.cos(k * 1.2566 + gira)}`).join('L')}Z`);
    gomo(50, 50, 15, 0);
    for (let k = 0; k < 5; k++) {
      const [s, c] = [Math.sin(k * 1.2566), -Math.cos(k * 1.2566)];
      gomo(50 + s * 42, 50 + c * 42, 15, k * 1.2566 + Math.PI);
      risco(`M${50 + s * 15} ${50 + c * 15}L${50 + s * 28} ${50 + c * 28}`, 4);
    }
    g.restore();
  } else if (i === 'livro') {
    cheio('M8 20C24 14 40 16 48 24V86C40 78 24 76 8 82ZM92 20C76 14 60 16 52 24V86C60 78 76 76 92 82Z');
  } else if (i === 'peixe') cheio('M6 50C22 24 54 24 70 46L94 28V72L70 54C54 76 22 76 6 50Z');
  else if (i === 'cadeirante') {
    cheio(roda(44, 14, 9));
    traco('M44 28V56H70L82 82M44 40H64', 9);
    traco('M34 50A24 24 0 1 0 66 76', 8);
  } else if (i === 'tesoura') traco(`${roda(26, 80, 12)}${roda(74, 80, 12)}M34 69L70 10M66 69L30 10`, 9);
  else if (i === 'celular') {
    cheio('M32 4H68C75 4 80 9 80 16V84C80 91 75 96 68 96H32C25 96 20 91 20 84V16C20 9 25 4 32 4Z');
    furo('M28 17H72V76H28Z');
    furo(roda(50, 86, 5));
    traco('M38 60L48 44L54 52L62 34', 6);
  } else if (i === 'halter') cheio('M3 40H11V26H27V43H73V26H89V40H97V60H89V74H73V57H27V74H11V60H3Z');
  else if (i === 'copo') {
    cheio('M16 30H68V94H16Z');
    cheio(roda(26, 27, 13) + roda(60, 28, 12));
    cheio(roda(44, 21, 15));
    risco('M14 42H70', 4);
    traco('M70 46C94 42 94 80 70 78', 9);
    for (const x of [30, 42, 54]) risco(`M${x} 50V82`, 5);
  } else if (i === 'trevo') {
    cheio(roda(34, 30, 20) + roda(66, 30, 20) + roda(34, 60, 20) + roda(66, 60, 20));
    traco('M50 46C50 70 56 84 70 94', 8);
  } else if (i === 'martelo') cheio('M18 12H64C80 12 90 22 94 38L74 36C70 32 66 32 60 38V40H18ZM36 40H52V96H36Z');
  else if (i === 'pata') cheio(`M50 46C68 46 82 66 78 82C73 95 60 86 50 86S27 95 22 82C18 66 32 46 50 46Z${roda(17, 46, 11)}${roda(38, 24, 12)}${roda(63, 24, 12)}${roda(83, 46, 11)}`);
  else if (i === 'oculos') traco(`${roda(26, 54, 19)}${roda(74, 54, 19)}M45 50C47 43 53 43 55 50M7 50L3 34M93 50L97 34`, 9);
  else if (i === 'espiga') {
    cheio('M50 2C62 16 60 28 50 36C40 28 38 16 50 2Z');
    for (const y of [30, 50, 70]) cheio(`M47 ${y + 24}C24 ${y + 20} 18 ${y + 4} 20 ${y - 8}C40 ${y - 6} 48 ${y + 8} 47 ${y + 24}ZM53 ${y + 24}C76 ${y + 20} 82 ${y + 4} 80 ${y - 8}C60 ${y - 6} 52 ${y + 8} 53 ${y + 24}Z`);
  } else traco('M14 50H84M58 24L86 50L58 76', 13);
}
