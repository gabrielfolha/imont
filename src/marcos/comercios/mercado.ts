import { type Acabamento, acabamento, cor } from '../../cenario/camadas';
import { CONCRETO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import type { Vao } from '../../cenario/construcao/paredes';
import { recorteIcone } from '../letras';
import { levantarCasco, marcarPorta, nivelar, reboco } from '../obra';
import {
  ACM, ALUMINIO, type Obra, PRETO, anotarSolido, coresDoLetreiro, embasamento, escrever, fachadaDeVidro, marquise, painel, pontas, portaDeAco, subida, vagasNaFrente,
} from '../pecas';

const MARCAS = [['#c8321f', '#ffffff', '#f2c22e'], ['#1f6a3f', '#ffe36a', '#e8e4d8'], ['#f0a81e', '#7a1f14', '#c8321f'], ['#1f4f9a', '#ffffff', '#e4482f'], ['#e9e6dc', '#c8321f', '#1f6a3f']] as const;

/** Supermercado: galpão com frente de chapa colorida, entrada de vidro, carrinhos na porta, vagas e totem. */
export function mercado(o: Obra): void {
  const { m, r, L } = o;
  const [fundo, letra, detalhe] = coresDoLetreiro(o, MARCAS);
  const { piso, porta, baixo } = nivelar(o, 0, L, Math.min(3.2, L * 0.3), escolher(r, [0.25, 0.5, 0.75]), 1.5);
  const altoVidro = 2.9;
  const pe = entre(r, 5, 5.8);
  const cega = L > 13 ? Math.min(6, L * 0.24) : 0;
  const naEsquerda = porta[0] > L / 2;
  const [v0, v1] = naEsquerda ? [cega + 0.4, L - 0.6] : [0.6, L - cega - 0.4];
  const parede = reboco(escolher(r, ['#dcdad2', '#d5cdb8', '#c9ccc9']), 0.45);
  const vaos: Vao[] = [{ x0: v0, x1: v1, y0: piso, y1: piso + altoVidro, recuo: 0.3, desenhar: fachadaDeVidro(o, { interior: 'mercado', sala: [0.3, L - 0.3], piso, porta, correr: true, folha: 1.8, mureta: 0.4, acabamentoMureta: ACM(detalhe) }) }];
  if (cega > 4) {
    // doca de carga na ponta cega
    const c = naEsquerda ? cega / 2 : L - cega / 2;
    const y = o.chao(c) + 0.03;
    vaos.push({ x0: c - 1.6, x1: c + 1.6, y0: y, y1: y + 3.4, recuo: 0.15, desenhar: portaDeAco(o, '#9aa0a2') });
  }
  m.marcar('mercado');
  const topo = levantarCasco(o, {
    piso, pe, terreo: parede, parede, vaosTerreo: vaos, platibanda: 1.5, telhado: 'zinco', janelasDoLado: false,
    esquina: { interior: 'mercado', marca: [fundo, letra, detalhe], vidro: 3, letreiro: 1.3, texto: o.nome, fechada: true },
  });
  // testeira de chapa com a parte da entrada mais alta
  const [t0, t1] = [piso + altoVidro + 0.35, topo + 1.5];
  painel(o, ...pontas(o, 0.05), t0 + 0.55, t1 - 0.4, 0, 0.35, ACM(fundo), 'fedcb', 1.6);
  painel(o, ...pontas(o, 0.05), t0, t0 + 0.55, 0, 0.35, ACM(detalhe), 'fedb', 1.6);
  const pl = Math.min(L - 1, Math.max(9, L * 0.5));
  const p0 = Math.min(Math.max((porta[0] + porta[1] - pl) / 2, 0.3), L - pl - 0.3);
  painel(o, p0, p0 + pl, t0 - 0.2, t1 + 0.7, 0, 0.75, ACM(fundo), 'fedcb', 1.6);
  escrever(o, o.nome, p0 + 0.6, p0 + pl - 0.6, t0 + 0.45, t1 + 0.25, 0.76, letra, { icone: 'carrinho', brilho: 1, relevo: 0.1 });
  marquise(o, porta[0] - 1, porta[1] + 1, t0 - 0.35, Math.min(2.4, 1.2 + o.recuo), 0.22, ACM('#d9d8d2'));
  subida(o, porta[0], porta[1], piso);
  marcarPorta(o, (porta[0] + porta[1]) / 2, 1.2);
  embasamento(o, piso, baixo, 0.04, CONCRETO);
  escrever(o, 'ENTRADA', porta[0] + 0.3, porta[1] - 0.3, piso + 2.4, piso + 2.72, -0.24, '#ffffff', { brilho: 0.6 });

  const asfalto = acabamento('asfaltoVelho', '#ffffff', { baixo: 'asfalto', falha: 0.14 });
  const comVagas = vagasNaFrente(o, 0, L, porta, asfalto);
  // com o pátio raso a frente do carro parado chegaria neles
  if (o.recuo > 1.2 && (!comVagas || o.recuo > 6.2)) carrinhos(o, naEsquerda ? porta[0] - 3.2 : porta[1] + 0.9, 0.35, detalhe);
  if (!m.simples) {
    // cartazes de oferta entre as folhas de vidro
    const livres = ([[v0 + 0.3, porta[0] - 0.8], [porta[1] + 0.8, v1 - 0.3]] as const).filter(([a, b]) => b - a > 1.4);
    m.com({ classe: 'miudo' }, () => livres.forEach(([a, b]) => {
      for (let x = a; x + 1.2 < b; x += 1.8) {
        if (chance(r, 0.35)) continue;
        const amarelo = chance(r, 0.6);
        m.placa(x, x + 1.2, piso + 0.6, piso + 2.1, -0.29, ACM(amarelo ? '#f0c52e' : '#d8372a'));
        escrever(o, escolher(r, ['PROMOÇÃO', 'HORTIFRUTI', 'AÇOUGUE', 'LIQUIDA TUDO'] as const), x + 0.06, x + 1.14, piso + 1.7, piso + 2.0, -0.28, amarelo ? '#b3261f' : '#ffffff');
        escrever(o, escolher(r, ['5,98', '4,29', '6,19'] as const), x + 0.08, x + 1.12, piso + 0.85, piso + 1.6, -0.28, amarelo ? '#b3261f' : '#fff3a0');
      }
    }));
    if (cega > 4) escrever(o, 'CARGA E DESCARGA', naEsquerda ? 0.6 : L - cega + 0.4, naEsquerda ? cega - 0.4 : L - 0.6, t0 - 0.35, t0 - 0.05, 0.02, '#4a4a46');
  }
  if (comVagas) totem(o, naEsquerda ? 1 : L - 1, o.recuo - 0.5, fundo, letra);
}

/** Fila de carrinhos encaixados, atrás da barra. */
function carrinhos(o: Obra, x: number, z: number, tom: string): void {
  const { m } = o;
  const y = o.chao(x + 1, z + 0.3) + 0.015;
  const arame: Acabamento = acabamento('liso', '#9fa4a6', { aspereza: 0.4, metal: true });
  anotarSolido(o, x + 0.02, x + 2.05, y, y + 1, z - 0.01, z + 0.51);
  anotarSolido(o, x - 0.225, x + 2.425, y, y + 0.98, z + 0.695, z + 0.745);
  if (m.simples) return;
  for (let i = 0; i < 5; i++) {
    const a = x + i * 0.3;
    // cesto que afunila, visto como quatro grades
    m.com({ classe: 'miudo' }, () => {
      const [q0, q1] = [a, a + 0.85];
      for (const s of [0, 1]) {
        const w = z + s * 0.5;
        for (const h of [0.45, 0.6, 0.75, 0.9]) m.caixa(q0 + (0.9 - h) * 0.2, q1, y + h, y + h + 0.012, w - 0.006, w + 0.006, arame, 'ftc');
        for (let k = 0; k < 6; k++) m.caixa(q0 + 0.1 + k * 0.15, q0 + 0.11 + k * 0.15, y + 0.45, y + 0.9, w - 0.005, w + 0.005, arame, 'ft');
        for (const p of [q0 + 0.16, q1 - 0.1]) m.tubo([p, y + 0.02, w], [p, y + 0.14, w], 0.05, PRETO, 6);
        m.tubo([q0 + 0.16, y + 0.12, w], [q0 + 0.05, y + 0.95, w], 0.012, arame, 4);
      }
      m.tubo([q0 + 0.02, y + 0.98, z - 0.01], [q0 + 0.02, y + 0.98, z + 0.51], 0.018, ACM(tom), 6);
    });
  }
  m.com({ classe: 'miudo' }, () => {
    // a frente do cesto do último da fila
    for (const h of [0.45, 0.6, 0.75, 0.9]) m.caixa(x + 2.038, x + 2.05, y + h, y + h + 0.012, z, z + 0.5, arame, 'dc');
    for (const h of [0.35, 0.95]) m.tubo([x - 0.2, y + h, z + 0.72], [x + 2.4, y + h, z + 0.72], 0.025, ALUMINIO, 6);
    for (const p of [x - 0.2, x + 1.1, x + 2.4]) m.tubo([p, y, z + 0.72], [p, y + 0.95, z + 0.72], 0.025, ALUMINIO, 6);
  });
}

/** Placa em poste na entrada das vagas. */
function totem(o: Obra, x: number, z: number, fundo: string, letra: string): void {
  const { m } = o;
  const y = o.chao(x, z);
  m.tubo([x, y - 0.3, z], [x, y + 4, z], 0.1, ALUMINIO, 10);
  m.caixa(x - 0.9, x + 0.9, y + 3.4, y + 5.4, z - 0.13, z + 0.13, ACM(fundo), 'ftedcb', { topo: y + 5.4 });
  anotarSolido(o, x - 0.12, x + 0.12, y, y + 4, z - 0.12, z + 0.12);
  for (const s of [1, -1]) {
    m.em({ x, z, dx: s, dz: 0 }, () => {
      o.x.letra(m, recorteIcone('carrinho'), -0.6, 0.6, y + 4.05, y + 5.25, 0.14, cor(letra), 0.9);
      escrever(o, 'CLIENTES', -0.75, 0.75, y + 3.5, y + 3.9, 0.14, letra, { brilho: 0.6 });
    });
  }
}
