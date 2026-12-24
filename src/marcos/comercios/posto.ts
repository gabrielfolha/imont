import { type Acabamento, acabamento, cor as corDe } from '../../cenario/camadas';
import { CONCRETO, chance, escolher } from '../../cenario/construcao/paleta';
import { type Vao, parede, retangulo } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { recorteIcone } from '../letras';
import { type Marca, semDesenho } from '../marca';
import type { Aviso } from '../nomes';
import { marcarPorta, reboco } from '../obra';
import {
  ACM, ALUMINIO, AMARELO, BORRACHA, BRANCO, INOX, type Obra, PRETO, TINTA_BRANCA, anotarCorpo, anotarSolido, coresDoLetreiro, escrever, fachadaDeVidro, faixa, freezer, gaiolaDeGas, luminaria, painel, piso, portaDeAco, retanguloDentro, rumoDe, subida,
} from '../pecas';

const MARCAS = [
  ['#e3b01e', '#1f3d73', '#1f3d73'], ['#c62f27', '#ffffff', '#f0efe9'], ['#1f7a4a', '#ffe14a', '#ffe14a'], ['#e06a1e', '#ffffff', '#2a2c33'], ['#1d5fa8', '#ffffff', '#d8372c'],
] as const;
const PRECOS: readonly (readonly [Aviso, readonly Aviso[]])[] = [['GASOLINA', ['6,19', '6,05']], ['ADITIVADA', ['6,39']], ['ETANOL', ['4,29', '4,35']], ['DIESEL', ['5,98', '6,05']]];
const ILHA = 4.4;

/** O carro para nivelado aqui? Posto em terreno que desce fica só de cenário: sem isto a roda sairia do piso. `dx`, `dz`: o rumo do carro. */
const nivelado = (o: Obra, x: number, z: number, dx: number, dz: number): boolean =>
  [[1.3, 0.74], [1.3, -0.74], [-1.3, 0.74], [-1.3, -0.74]].every(([ao, lado]) => Math.abs(o.chao(x + dx * ao! - dz * lado!, z + dz * ao! + dx * lado!) - o.chao(x, z)) < 0.07);

/** Posto inteiro no contorno: loja no fundo, cobertura na frente com as ilhas, calibrador e totem na beira da rua. */
export function posto(o: Obra): void {
  const { m } = o;
  o.feito.fechado = false;
  const [x0, x1, z0, z1] = retanguloDentro(o.contorno);
  const [W, D] = [x1 - x0, z1 - z0];
  const marca = coresDoLetreiro(o, MARCAS);
  const fundoLoja = D > 13.5 ? Math.min(7, D * 0.36) : D > 10.5 && W > 14 ? 4 : 0;
  const pista: Acabamento = acabamento('cimentado', '#ffffff', { baixo: 'cimentadoVelho', falha: 0.22, sujeira: 0.2 });
  // o piso vai da loja até a calçada
  piso(o, x0, x1, z0 + fundoLoja, z1 + o.recuo, pista);

  // cobertura
  const [c0, c1] = [x0 + Math.min(1.2, W * 0.06), x1 - Math.min(1.2, W * 0.06)];
  const [k0, k1] = [z0 + fundoLoja + (fundoLoja ? 1.6 : 0.3), z1 - (D > 16 ? 1.8 : 0.3)];
  const cantos = [[c0, k0], [c1, k0], [c0, k1], [c1, k1]].map(([a, b]) => o.chao(a!, b!));
  const alto = Math.max(...cantos) + 4.7;
  const testa = 1.05;
  m.marcar('cobertura');
  const branca = ACM('#e9e8e3', 0.2);
  painel(o, c0, c1, alto, alto + testa, k0, k1, branca, 'fedt', 2.4);
  m.piso(c0, c1, alto + testa - 0.25, k0, k1, acabamento('fibrocimento', '#c9c9c4', { sujeira: 0.3 }));
  // o forro é branco e devolve a luz do piso
  m.piso(c0, c1, alto, k0, k1, ACM('#ffffff', 0), true);
  // faixas da marca em volta
  const f = 0.02;
  const [cor1, cor2] = [ACM(marca[0]), ACM(marca[2])];
  for (const [a, b, cor] of [[0, 0.8, cor1], [0.8, 0.9, cor2]] as const) {
    m.caixa(c0 - f, c1 + f, alto + a, alto + b, k1 - 0.01, k1 + f, cor, 'fcb');
    m.caixa(c0 - f, c1 + f, alto + a, alto + b, k0 - f, k0 + 0.01, cor, 't');
    m.caixa(c0 - f, c0, alto + a, alto + b, k0 - f, k1 + f, cor, 'e');
    m.caixa(c1, c1 + f, alto + a, alto + b, k0 - f, k1 + f, cor, 'd');
  }
  const miolo = Math.min(c1 - c0 - 1, 9);
  escrever(o, o.nome, (c0 + c1 - miolo) / 2, (c0 + c1 + miolo) / 2, alto + 0.1, alto + 0.72, k1 + 0.03, marca[1], { icone: semDesenho('posto', o.sabido) ? undefined : 'bomba', brilho: 0.9, relevo: 0.06 });
  for (const [xl, s] of [[c0, -1], [c1, 1]] as const) {
    m.em({ x: xl + s * f, z: s > 0 ? k1 : k0, dx: 0, dz: -s }, () => escrever(o, o.nome, 0.5, k1 - k0 - 0.5, alto + 0.14, alto + 0.66, 0.01, marca[1], { brilho: 0.6 }));
  }

  // ilhas: uma fileira perto da rua e outra atrás quando cabe, com o carro parando dos dois lados
  const vao = k1 - k0;
  const fileiras = vao > 13 ? [k0 + vao * 0.27, k0 + vao * 0.75] : [k0 + vao / 2];
  const n = Math.max(1, Math.min(vao > 13 ? 2 : 3, Math.floor((c1 - c0 - 2) / (ILHA + 3.2))));
  for (const z of fileiras) {
    for (let i = 0; i < n; i++) {
      const x = c0 + ((c1 - c0) * (i + 0.5)) / n;
      ilha(o, x, z, alto, marca, cor1);
    }
  }
  // luz no forro
  for (let i = 0; i < Math.max(2, Math.round((c1 - c0) / 5)); i++) for (const z of [k0 + vao * 0.12, k0 + vao * 0.5, k0 + vao * 0.88]) luminaria(o, c0 + ((c1 - c0) * (i + 0.5)) / Math.max(2, Math.round((c1 - c0) / 5)), alto - 0.01, z, 0.42);
  // canaleta que segura o óleo
  const canal = acabamento('liso', '#3b3d3e', { aspereza: 0.9, metal: true });
  for (const [a, b, c, d] of [[c0, k1, c1, k1], [c0, k0, c1, k0], [c0, k0, c0, k1], [c1, k0, c1, k1]] as const) faixa(o, a, b, c, d, 0.2, canal, 0.018);

  if (fundoLoja) loja(o, x0, x1, z0, z0 + fundoLoja, marca);
  calibrador(o, x1 - 0.7, Math.min(z1 - 1.2, k1 + 0.4), cor1);
  totem(o, x0 + 1.1, z1 + Math.max(-0.6, o.recuo - 0.6), marca);
}

function ilha(o: Obra, x: number, z: number, alto: number, marca: Marca, cor: Acabamento): void {
  const { m } = o;
  const y = o.chao(x, z);
  const base = Math.min(o.chao(x - ILHA / 2, z), o.chao(x + ILHA / 2, z)) - 0.2;
  const g = y + 0.16;
  m.marcar('ilha');
  // meio-fio pintado com as pontas redondas
  const meia = 0.55;
  m.caixa(x - ILHA / 2, x + ILHA / 2, base, g, z - meia, z + meia, CONCRETO, 'ftc');
  for (const s of [-1, 1]) m.tubo([x + (s * ILHA) / 2, base, z], [x + (s * ILHA) / 2, g, z], meia, AMARELO, 12, meia, true);
  m.com({ classe: 'miudo' }, () => { for (let i = 0; i < 9; i += 2) for (const s of [-1, 1]) m.caixa(x - ILHA / 2 + (ILHA * i) / 9, x - ILHA / 2 + (ILHA * (i + 1)) / 9, g - 0.13, g + 0.002, z + s * meia - 0.004, z + s * meia + 0.004, AMARELO, s > 0 ? 'f' : 't'); });
  anotarSolido(o, x - ILHA / 2 - 0.3, x + ILHA / 2 + 0.3, base, g, z - meia, z + meia);
  // o bico das pontas redondas
  for (const [a, b] of [[-0.5, -0.3], [0.3, 0.5]] as const) anotarSolido(o, x + Math.sign(a) * (ILHA / 2) + a, x + Math.sign(b) * (ILHA / 2) + b, base, g, z - 0.3, z + 0.3);
  // colunas da cobertura nas pontas da ilha
  for (const s of [-1, 1]) {
    const px = x + s * (ILHA / 2 - 0.25);
    m.caixa(px - 0.17, px + 0.17, g - 0.02, alto + 0.02, z - 0.17, z + 0.17, BRANCO, 'fted', { topo: alto });
    m.caixa(px - 0.2, px + 0.2, g - 0.02, g + 1.1, z - 0.2, z + 0.2, cor, 'ftedc');
    anotarSolido(o, px - 0.2, px + 0.2, g, alto, z - 0.2, z + 0.2);
  }
  const quantas = ILHA > 4 ? 2 : 1;
  for (let i = 0; i < quantas; i++) bomba(o, x + (i - (quantas - 1) / 2) * 1.75, g, z, marca);
  // lixeira, balde e rodinho entre as bombas
  anotarSolido(o, x - 0.17, x + 0.17, g, g + 0.72, z - 0.16, z + 0.16);
  anotarSolido(o, x + 0.17, x + 0.4, g, g + 0.28, z + 0.03, z + 0.32);
  m.com({ classe: 'miudo' }, () => {
    m.caixa(x - 0.17, x + 0.17, g, g + 0.72, z - 0.16, z + 0.16, ACM('#3f6b46', 0.4), 'ftedc');
    m.tubo([x + 0.28, g, z + 0.2], [x + 0.28, g + 0.28, z + 0.2], 0.11, ACM(marca[2] === '#f0efe9' ? '#c62f27' : marca[2]), 8, 0.14);
    m.tubo([x + 0.28, g + 0.1, z + 0.2], [x + 0.36, g + 1.1, z + 0.05], 0.012, INOX, 4);
  });
  for (const s of [1, -1]) {
    const [mx, mz] = m.noMapa(x, z + s * (meia + 1.15));
    if (nivelado(o, x, z + s * (meia + 1.15), 1, 0)) o.feito.paradas.push({ tipo: 'abastecer', x: mx, y: o.chao(x, z + s * (meia + 1.15)), z: mz, rumo: rumoDe(m, s, 0) });
    faixa(o, x - ILHA / 2, z + s * (meia + 2.25), x + ILHA / 2, z + s * (meia + 2.25), 0.1, TINTA_BRANCA);
  }
}

/** Bomba dupla: visor dos dois lados, bicos no berço e mangueira fazendo barriga. */
function bomba(o: Obra, x: number, y: number, z: number, marca: Marca): void {
  const { m } = o;
  const corpo = ACM('#e6e6e2', 0.35);
  m.caixa(x - 0.52, x + 0.52, y, y + 0.1, z - 0.3, z + 0.3, PRETO, 'ftedc');
  m.caixa(x - 0.48, x + 0.48, y + 0.1, y + 1.5, z - 0.25, z + 0.25, corpo, 'fted');
  m.caixa(x - 0.5, x + 0.5, y + 1.5, y + 2.05, z - 0.27, z + 0.27, ACM(marca[0]), 'ftedcb', { topo: y + 2.05 });
  anotarSolido(o, x - 0.52, x + 0.52, y, y + 2.05, z - 0.3, z + 0.3);
  for (const s of [1, -1]) {
    m.em({ x, z, dx: s, dz: 0 }, () => {
      m.placa(-0.36, 0.36, y + 1.02, y + 1.42, 0.254, PRETO);
      m.placa(-0.3, 0.12, y + 1.24, y + 1.38, 0.257, acabamento('liso', '#8fa58a', { aspereza: 0.4 }));
      m.placa(-0.3, 0.12, y + 1.07, y + 1.19, 0.257, acabamento('liso', '#8fa58a', { aspereza: 0.4 }));
      escrever(o, '6,19', -0.28, 0.1, y + 1.25, y + 1.37, 0.26, '#1c241c');
      escrever(o, 'GASOLINA', -0.45, 0.45, y + 1.66, y + 1.9, 0.274, marca[1], { brilho: 0.6 });
      const tons = ['#c83a2e', '#2f8a4a', '#e0b02a'] as const;
      m.com({ classe: 'miudo' }, () => {
        tons.forEach((t, i) => {
          const bx = -0.33 + i * 0.33;
          // berço, bico com capa colorida e mangueira
          m.caixa(bx - 0.08, bx + 0.08, y + 0.52, y + 0.94, 0.25, 0.27, PRETO, 'fedc');
          m.caixa(bx - 0.035, bx + 0.035, y + 0.62, y + 0.86, 0.27, 0.36, ACM(t), 'fedcb');
          m.tubo([bx, y + 0.84, 0.32], [bx, y + 0.95, 0.27], 0.014, INOX, 5);
          const curva: P3[] = [[bx, y + 0.62, 0.32], [bx + 0.03, y + 0.36, 0.35], [bx + 0.09, y + 0.24, 0.35], [bx + 0.13, y + 0.42, 0.34], [bx + 0.13, y + 1.46, 0.29]];
          curva.slice(1).forEach((q, k) => m.tubo(curva[k]!, q, 0.017, BORRACHA, 5));
        });
      });
    });
  }
}

function loja(o: Obra, x0: number, x1: number, z0: number, z1: number, marca: Marca): void {
  const { m, r } = o;
  const W = x1 - x0;
  const comBox = W > 15;
  const boxL = comBox ? Math.min(5, W * 0.3) : 0;
  const [l0, l1] = [x0, x1 - boxL];
  const y = Math.max(o.chao(l0, z1), o.chao(l1, z1), o.chao((l0 + l1) / 2, z1)) + 0.12;
  const baixo = Math.min(o.chao(x0, z0), o.chao(x1, z0), o.chao(x0, z1), o.chao(x1, z1)) - 0.5;
  const h = 3.9;
  const casa = reboco('#dcdad2', 0.45);
  m.marcar('loja');
  const porta = [l0 + (l1 - l0) * 0.5 - 0.95, l0 + (l1 - l0) * 0.5 + 0.95] as const;
  const vaos: Vao[] = [{ x0: l0 + 1.9, x1: l1 - 0.35, y0: y, y1: y + 2.6, recuo: 0.16, desenhar: fachadaDeVidro(o, { interior: 'conveniencia', sala: [l0 + 0.1, l1 - 0.1], piso: y, porta, folha: 1.4 }) }];
  if (l1 - l0 < 6.5) vaos[0]!.x0 = l0 + 0.35;
  if (comBox) vaos.push({ x0: l1 + 0.35, x1: x1 - 0.35, y0: o.chao((l1 + x1) / 2, z1) + 0.03, y1: y + 3, recuo: 0.25, desenhar: chance(r, 0.6) ? aberto(o, l1, x1, y) : portaDeAco(o) });
  anotarCorpo(o, retangulo(x0, x1, z0, z1), baixo, y + h, vaos);
  m.andar(y, h - 0.35, retangulo(l0, l1, z0, z1));
  m.em({ x: 0, z: z1, dx: 1, dz: 0 }, () => {
    parede(m, x0, x1, baixo, y + h, vaos, casa, y + h);
    m.caixa(l0 + 0.05, l1 - 0.05, y + 2.72, y + 3.6, 0, 0.16, ACM(marca[0]), 'fedcb', { topo: y + 3.6 });
    escrever(o, 'CONVENIÊNCIA', l0 + 0.6, l1 - 0.6, y + 2.88, y + 3.44, 0.165, marca[1], { icone: 'xicara', brilho: 0.9, relevo: 0.04 });
    if (comBox) escrever(o, chance(r, 0.5) ? 'TROCA DE ÓLEO' : 'LAVAGEM', l1 + 0.4, x1 - 0.4, y + 3.15, y + 3.6, 0.01, '#2c2e31');
    if (l1 - l0 >= 6.5) {
      freezer(o, l0 + 0.25, y - 0.1, 0.02, '#3f8fc0');
      gaiolaDeGas(o, l1 - 1.35, y - 0.1, 0.05);
    }
    // calçadinha da loja
    m.caixa(l0, l1, baixo, y - 0.02, 0, 1.0, CONCRETO, 'fedc');
    anotarSolido(o, l0, l1, baixo, y - 0.02, 0, 1.0);
    marcarPorta(o, (porta[0] + porta[1]) / 2, 1.2);
  });
  m.em({ x: 0, z: z1 + 1.0, dx: 1, dz: 0 }, () => subida({ ...o, chao: (a, d = 0) => o.chao(a, z1 + 1 + d) }, porta[0], porta[1], y - 0.02));
  m.caixa(x0, x1, baixo, y + h, z0, z1, casa, 'ted', { topo: y + h });
  m.piso(x0, x1, y + h - 0.35, z0, z1, CONCRETO);
  for (const [a, b, c, d] of [[x0, x1, z1 - 0.15, z1 + 0.02], [x0, x1, z0, z0 + 0.15], [x0, x0 + 0.15, z0, z1], [x1 - 0.15, x1, z0, z1]] as const) m.caixa(a, b, y + h - 0.35, y + h + 0.03, c, d, CONCRETO, 'ftedc');
}

/** Box de troca de óleo aberto: fundo escuro com estante e o elevador. */
function aberto(o: Obra, a: number, b: number, y: number): NonNullable<Vao['desenhar']> {
  return (m, v) => {
    o.x.vitrine(m, v.x0, v.x1, v.y0, v.y1, -0.24, 6, y - 0.1, [a + 0.1, b - 0.1], 0.6, true);
    m.com({ classe: 'miudo' }, () => { for (const x of [v.x0 + 0.02, v.x1 - 0.1]) m.caixa(x, x + 0.08, v.y0, v.y1, -0.24, -0.14, ALUMINIO, 'fed'); });
  };
}

/** Poste do ar e da água, com a mangueira enrolada e a caixa do calibrador. */
export function calibrador(o: Obra, x: number, z: number, cor: Acabamento): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.marcar('calibrador');
  m.caixa(x - 0.35, x + 0.35, y - 0.2, y + 0.14, z - 0.3, z + 0.3, CONCRETO, 'ftedc');
  m.caixa(x - 0.18, x + 0.18, y + 0.14, y + 1.35, z - 0.12, z + 0.12, ACM('#dfe0dc', 0.4), 'fted');
  m.caixa(x - 0.24, x + 0.24, y + 1.35, y + 1.95, z - 0.14, z + 0.14, cor, 'ftedcb');
  anotarSolido(o, x - 0.35, x + 0.35, y - 0.2, y + 0.14, z - 0.3, z + 0.3);
  anotarSolido(o, x - 0.18, x + 0.18, y + 0.14, y + 1.35, z - 0.12, z + 0.12);
  anotarSolido(o, x - 0.24, x + 0.24, y + 1.35, y + 1.95, z - 0.14, z + 0.14);
  // lê-se de quem para do lado de dentro
  m.em({ x, z, dx: 0, dz: 1 }, () => {
    escrever(o, 'AR E ÁGUA', -0.13, 0.13, y + 1.72, y + 1.9, 0.245, '#ffffff');
    m.placa(-0.1, 0.1, y + 1.45, y + 1.66, 0.245, PRETO);
    m.placa(-0.075, 0.075, y + 1.54, y + 1.63, 0.248, acabamento('liso', '#d0553c', { aspereza: 0.4 }));
    m.com({ classe: 'miudo' }, () => {
      for (let v = 0; v < 2; v++) for (let i = 0; i < 12; i++) {
        const [t0, t1] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
        const R = 0.2 - v * 0.03;
        m.tubo([Math.cos(t0) * R, y + 0.95 + Math.sin(t0) * R * 1.3, 0.2 + v * 0.035], [Math.cos(t1) * R, y + 0.95 + Math.sin(t1) * R * 1.3, 0.2 + v * 0.035], 0.016, acabamento('liso', '#c9a227', { aspereza: 0.7 }), 5);
      }
    });
  });
  const px = x - 1.75;
  const [mx, mz] = m.noMapa(px, z);
  if (nivelado(o, px, z, 0, 1)) o.feito.paradas.push({ tipo: 'calibrar', x: mx, y: o.chao(px, z), z: mz, rumo: rumoDe(m, 0, 1) });
  for (const s of [-1, 1]) faixa(o, px + s * 1.25, z - 2.5, px + s * 1.25, z + 2.5, 0.1, AMARELO);
}

/** Placa alta com a marca e os preços, dos dois lados. */
function totem(o: Obra, x: number, z: number, marca: Marca): void {
  const { m, r } = o;
  const y = o.chao(x, z);
  const [l, e] = [0.85, 0.16];
  m.marcar('totem');
  m.caixa(x - 0.55, x + 0.55, y - 0.3, y + 0.25, z - 0.35, z + 0.35, CONCRETO, 'ftedc');
  anotarSolido(o, x - 0.55, x + 0.55, y - 0.3, y + 0.25, z - 0.35, z + 0.35);
  for (const s of [-1, 1]) {
    m.caixa(x + s * 0.6 - 0.08, x + s * 0.6 + 0.08, y + 0.25, y + 1.9, z - 0.08, z + 0.08, ALUMINIO, 'fted');
    anotarSolido(o, x + s * 0.6 - 0.08, x + s * 0.6 + 0.08, y, y + 1.9, z - 0.08, z + 0.08);
  }
  m.caixa(x - l, x + l, y + 1.9, y + 4.6, z - e, z + e, PRETO, 'ftedb');
  m.caixa(x - l - 0.05, x + l + 0.05, y + 4.6, y + 6.2, z - e - 0.04, z + e + 0.04, ACM(marca[0]), 'ftedcb', { topo: y + 6.2 });
  anotarSolido(o, x - l - 0.05, x + l + 0.05, y + 1.9, y + 6.2, z - e - 0.04, z + e + 0.04);
  const linhas = PRECOS.map(([t, p]) => [t, escolher(r, p)] as const);
  // a placa olha para quem vem pela rua, dos dois lados
  for (const s of [1, -1]) {
    m.em({ x, z, dx: s, dz: 0 }, () => {
      escrever(o, o.nome, -l + 0.1, l - 0.1, y + 4.7, y + 5.0, e + 0.05, marca[1], { brilho: 0.8 });
      o.x.letra(m, recorteIcone('bomba'), -0.48, 0.48, y + 5.08, y + 6.04, e + 0.05, corDe(marca[1]), 0.9);
      linhas.forEach(([t, p], i) => {
        const h = y + 4.0 - i * 0.62;
        escrever(o, t, -l + 0.08, 0.02, h + 0.08, h + 0.36, e + 0.01, '#f2f0e8', { lado: 'esquerda', brilho: 0.5 });
        escrever(o, p, 0.1, l - 0.06, h, h + 0.46, e + 0.01, '#ffcf3a', { brilho: 1.4 });
        m.com({ classe: 'miudo' }, () => m.placa(-l + 0.05, l - 0.05, h - 0.07, h - 0.055, e + 0.004, ALUMINIO));
      });
    });
  }
}
