import { type Acabamento, acabamento, cor } from '../../cenario/camadas';
import { CONCRETO, FIBROCIMENTO, GRANITO } from '../../cenario/construcao/paleta';
import { type Ponto, arrumar } from '../../cenario/construcao/paredes';
import { cobertura, platibanda } from '../../cenario/construcao/telhados';
import type { P3 } from '../../cenario/malha';
import { type Interior, INTERIORES } from '../interiores';
import { ALUMINIO, escrever } from '../pecas';
import type { Marco, Obrado } from './marco';

/*
 * Os três prédios altos que se veem da praça, do outro lado da Rua Guarani e da Iguaçu. Largura, recuo, altura de
 * andar, cor e desenho das sacadas foram medidos numa foto de licença livre, com a posição da máquina calculada; o
 * lote é do OpenStreetMap. O alto (fora do quadro nos dois primeiros), os fundos e as lojas são palpite, e nenhum
 * leva o nome verdadeiro.
 */
const loja = (i: Interior) => INTERIORES.indexOf(i);
const VIDRO = acabamento('liso', '#6f8b99', { aspereza: 0.12, sujeira: 0.1 });
const VIDRO_ESCURO = acabamento('liso', '#2c343a', { aspereza: 0.15, sujeira: 0.1 });

/** Lojas de vidro no térreo de uma parede, com pilares entre elas e letreiro em cima. Base local: x ao longo, z para a rua. */
function terreo(o: Obrado, l: number, y: number, alto: number, pilar: Acabamento, lojas: readonly (readonly [string, Interior])[], letra: string, sobra = 0.55): void {
  const { m } = o;
  const n = lojas.length;
  const vao = l / n;
  lojas.forEach(([nome, dentro], i) => {
    const [x0, x1] = [vao * i + 0.35, vao * (i + 1) - 0.35];
    o.x.vitrine(m, x0, x1, y + 0.08, y + alto - 0.5, -0.05, loja(dentro), y, [x0 - 0.3, x1 + 0.3]);
    m.placa(x0, x1, y + alto - 0.5, y + alto, -0.05, VIDRO_ESCURO);
    m.com({ classe: 'miudo' }, () => { for (const t of [0, 0.36, 0.64, 1]) { const x = x0 + (x1 - x0) * t; m.caixa(x - 0.03, x + 0.03, y, y + alto - 0.5, -0.05, 0.03, ALUMINIO, 'fed'); } });
    escrever(o, nome, x0 + 0.3, x1 - 0.3, y + alto + 0.25, y + alto + 0.25 + sobra, 0.06, letra, { brilho: 0.5 });
  });
  for (let i = 0; i <= n; i++) { const x = Math.min(l - 0.35, Math.max(0.35, vao * i)); m.caixa(x - 0.35, x + 0.35, y - 1.2, y + alto, -0.4, 0.05, pilar, 'fed'); }
  m.placa(0, l, y - 1.5, y + 0.08, -0.05, GRANITO);
}

const contornoDe = (a: Ponto, b: Ponto, fundo: number): Ponto[] => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, nz] = [((b[1] - a[1]) / l) * fundo, (-(b[0] - a[0]) / l) * fundo];
  return [a, b, [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]];
};
const chaoDoLote = (o: Obrado, c: readonly Ponto[]) => Math.max(...c.map(([x, z]) => o.chao(x, z))) + 0.12;

/* ------------------------------------------------------------------ azul e creme, de ponta redonda */

const [AZ_A, AZ_B]: [Ponto, Ponto] = [[57.2, 91], [93.1, 69.9]];
const AZUL_LOTE = contornoDe(AZ_A, AZ_B, 24.5);
const CREME = acabamento('reboco', '#e6cfa8', { sujeira: 0.3 });
const MARINHO = acabamento('reboco', '#2f4460', { sujeira: 0.25 });
const AZULAO = acabamento('reboco', '#4673b8', { sujeira: 0.25 });
const SALMAO = acabamento('reboco', '#d98d6c', { sujeira: 0.25 });
const VINHO = acabamento('reboco', '#6d2a24', { sujeira: 0.3 });

export const torreAzul: Marco = {
  id: 'torre-azul',
  nome: 'Prédio azul e creme da Rua Guarani',
  centro: [68, 71],
  raio: 33,
  ocupa: [AZUL_LOTE],
  pisos: [],
  paredes: [AZUL_LOTE],
  erguer(o) {
    const { m } = o;
    const [PE, N, BASE] = [2.86, 15, 8.8];
    const y = chaoDoLote(o, AZUL_LOTE);
    m.com({ semente: 0.61, solo: y }, () => m.entre(AZ_A, AZ_B, (L) => {
      const F = 24.5;
      const [h0, topo] = [y + BASE, y + BASE + PE * N];
      m.marcar('embasamento');
      // térreo de lojas, parede azul-marinho em cima e o bloco do meio mais alto
      terreo(o, L, y, 3.7, CREME, [['Farmácia Vai Passar', 'farmacia'], ['Ótica Letra Miúda', 'otica'], ['Edifício Dona da Esquina', 'recepcao'], ['Celulares Tela Trincada', 'celulares'], ['Boutique Ficou Ótimo', 'roupa'], ['Papelaria Cola Seca', 'papelaria']], '#f2efe6');
      m.placa(0, L, y + 3.7, y + 6.3, 0, MARINHO, { topo: y + 6.3 });
      m.piso(0, L, y + 6.3, -1.4, 0, CONCRETO);
      const c = L / 2 + 3.9;
      m.placa(0, L, y + 6.3, h0, -1.4, CREME, { topo: h0 });
      o.x.janelas(m, 0.6, c - 5, y + 6.4, h0, -1.38, 5, 1, 0, cor('#dfe2e2'), 0.3);
      o.x.janelas(m, c + 5, L - 0.4, y + 6.4, h0, -1.38, 3, 1, 0, cor('#dfe2e2'), 0.4);
      m.caixa(c - 4.4, c + 4.4, y + 6.3, h0 + 0.35, -1.6, 0.02, MARINHO, 'fedc');
      for (const s of [-1, 1]) { const [a, b] = [c + s * 2.55 - 1.45, c + s * 2.55 + 1.45]; m.placa(a - 0.08, b + 0.08, y + 6.75, y + 8.35, 0.05, ALUMINIO); o.x.janelas(m, a, b, y + 6.8, y + 8.3, 0.07, 3, 1, 0, cor('#c9cdcd'), 0.5); }
      if (!m.simples) m.com({ classe: 'miudo' }, () => { for (const [a, b] of [[0.2, c - 4.6], [c + 4.6, L - 0.2]] as const) for (const h of [0.5, 0.85]) m.caixa(a, b, y + 6.3 + h, y + 6.34 + h, -0.12, -0.08, ALUMINIO, 'ftc'); });
      // lado da Guarani, fundos e divisa
      m.em({ x: L, z: 0, dx: 0, dz: -1 }, () => {
        terreo(o, F, y, 3.7, CREME, [['Lanches Tudo no Meio', 'lanchonete'], ['Barbearia Nuca Fria', 'salao'], ['Loja Tem no Meu Número', 'roupa'], ['Lotérica Agora Vai', 'loterica']], '#f2efe6');
        m.placa(0, F, y + 3.7, y + 6.3, 0, MARINHO, { topo: y + 6.3 });
      });
      m.em({ x: 0, z: -F, dx: 0, dz: 1 }, () => m.placa(0, F, y - 1.5, y + 6.3, 0, CREME, { topo: y + 6.3 }));
      m.em({ x: L, z: -F, dx: -1, dz: 0 }, () => m.placa(0, L, y - 1.5, y + 6.3, 0, CREME, { topo: y + 6.3 }));
      m.piso(0, L, y + 6.3, -F, -1.4, CONCRETO);

      m.marcar('torre');
      // a planta é espelhada no pilar azul do meio: u cresce do pilar para cada ponta
      const z0 = -1.2;
      const [RETO, A, B] = [10.1, 3.9, 2.6];
      const n = m.simples ? 4 : 8;
      const curva = (i: number): readonly [number, number] => { const t = (i / n) * (Math.PI / 2); return [RETO + A * Math.sin(t), z0 - B + B * Math.cos(t)]; };
      for (const s of [1, -1] as const) {
        const q = (a: number, b: number): readonly [number, number] => (s > 0 ? [c + a, c + b] : [c - b, c - a]);
        const plana = (a: number, b: number, e: number, f: number, z: number, t: Acabamento) => m.placa(...q(a, b), e, f, z, t, { topo });
        plana(0, RETO, h0, topo, z0, CREME);
        o.x.janelas(m, ...q(1.35, 3.05), h0, topo, z0 + 0.03, 1, N, 0, cor('#3b4247'), 0.2 + s * 0.1);
        o.x.janelas(m, ...q(3.7, 6.5), h0 - 0.5, topo - 0.5, z0 + 0.03, 1, N, 0, cor('#dfe2e2'), 0.6 + s * 0.1);
        plana(6.8, 7.3, h0, topo, z0 + 0.03, VIDRO_ESCURO);
        for (let k = 0; k <= N; k++) {
          // cada faixa azul cobre a laje e o peitoril
          const [e, f] = [h0 + k * PE - 0.45, h0 + k * PE + 0.62];
          m.caixa(...q(7.3, 9.7), e, f, z0, z0 + 0.07, MARINHO, m.simples ? 'f' : 'fcb');
        }
        m.caixa(...q(9.7, 10.12), h0, topo + 1.1, z0, z0 + 0.22, SALMAO, 'fed');
        // ponta redonda: cheia no começo, fita de janela depois
        for (let i = 0; i < n; i++) {
          const [p, r] = [curva(i), curva(i + 1)];
          const [a, b]: [Ponto, Ponto] = s > 0 ? [[c + p[0], p[1]], [c + r[0], r[1]]] : [[c - r[0], r[1]], [c - p[0], p[1]]];
          m.entre(a, b, (l) => {
            m.placa(0, l, h0, topo, 0, CREME, { topo });
            if ((i + 0.5) / n > 0.2) m.placa(0, l, h0, topo, 0.01, VIDRO);
            if ((i + 0.5) / n > 0.2) o.x.janelas(m, 0, l, h0 + 0.02, topo + 0.02, 0.03, 1, N, 0, cor('#dfe2e2'), i / 9 + s * 0.05);
            for (let k = 0; k <= N; k++) m.caixa(-0.02, l + 0.02, h0 + k * PE - 0.45, h0 + k * PE + 0.62, 0, 0.09, MARINHO, m.simples ? 'f' : 'fcb');
          });
        }
        // lateral curta: pilar vinho, rasgo escuro e a quina cinza
        const xl = RETO + A;
        m.em(s > 0 ? { x: c + xl, z: z0 - B, dx: 0, dz: -1 } : { x: c - xl, z: z0 - B, dx: 0, dz: 1 }, () => {
          const v = (a: number, b: number): readonly [number, number] => (s > 0 ? [a, b] : [-b, -a]);
          m.caixa(...v(0, 1.2), h0, topo + 1.1, -0.1, 0.25, VINHO, 'fed');
          m.placa(...v(1.2, 2.4), h0, topo, -0.02, VIDRO_ESCURO);
          m.placa(...v(2.4, 3.7), h0, topo, 0, CONCRETO, { topo });
        });
        // costas: a torre fica mais estreita atrás
        const [zf, zt] = [z0 - B - 3.7, z0 - 13.2];
        m.em(s > 0 ? { x: c + xl, z: zf, dx: -1, dz: 0 } : { x: c - 12, z: zf, dx: -1, dz: 0 }, () => m.placa(0, xl - 12, h0, topo, 0, CREME, { topo }));
        m.em(s > 0 ? { x: c + 12, z: zf, dx: 0, dz: -1 } : { x: c - 12, z: zt, dx: 0, dz: 1 }, () => { m.placa(0, zf - zt, h0, topo, 0, CREME, { topo }); o.x.janelas(m, 0.6, zf - zt - 0.6, h0, topo, 0.02, 2, N, 1, cor('#3b4247'), 0.7); });
        m.em({ x: s > 0 ? c + 12 : c, z: zt, dx: -1, dz: 0 }, () => { m.placa(0, 12, h0, topo, 0, CREME, { topo }); o.x.janelas(m, 0.5, 11.5, h0, topo, 0.02, 4, N, 1, cor('#3b4247'), 0.8); });
        if (m.simples) { for (let k = 0; k < N; k++) { const [e, f] = q(3.4, 6.8); m.caixa(e, f, h0 + k * PE - 0.15, h0 + k * PE + 0.9, z0, z0 + 1, k % 1 ? MARINHO : SALMAO, 'fb'); } continue; }
        m.marcar('sacadas');
        for (let k = 0; k < N; k++) {
          const e = h0 + k * PE - 0.2;
          const f = e + 1;
          // metade reta azul, metade salmão com a quina arredondada
          m.caixa(...q(3.4, 4.95), e, f, z0, z0 + 1.15, MARINHO, 'fedcb');
          const volta: Ponto[] = [[4.95, 1.02], [6.1, 1.02], [6.62, 0.72], [6.85, 0]];
          volta.slice(1).forEach((r, i) => {
            const p = volta[i]!;
            const [a, b]: [Ponto, Ponto] = s > 0 ? [[c + p[0], z0 + p[1]], [c + r[0], z0 + r[1]]] : [[c - r[0], z0 + r[1]], [c - p[0], z0 + p[1]]];
            m.entre(a, b, (l) => { m.placa(0, l, e, f, 0, SALMAO, { topo: f }); m.com({ classe: 'miudo' }, () => m.placa(0, l, f, f + 0.22, -0.03, VIDRO)); });
          });
          const laje = (h: number, baixo: boolean) => { const p = [[4.95, 0], ...volta].map(([u, v]): P3 => [c + s * u!, h, z0 + v!]); m.face((s > 0) === baixo ? p.reverse() : p, baixo ? SALMAO : CONCRETO); };
          m.com({ luz: 0.6 }, () => laje(e, true));
          laje(f - 0.02, false);
          // caixa do ar-condicionado embaixo de cada janela
          m.com({ classe: 'miudo' }, () => m.caixa(...q(1.75, 2.55), h0 + k * PE + 0.12, h0 + k * PE + 0.55, z0, z0 + 0.36, CONCRETO, 'fedcb'));
        }
        m.marcar('torre');
      }
      m.caixa(c - 1.05, c + 1.05, h0 + 0.3, topo + 3.4, z0 - 0.4, z0 + 0.55, AZULAO, 'fedtc');
      // coroamento
      const planta: Ponto[] = [[c - RETO, z0], [c + RETO, z0]];
      for (let i = 1; i <= n; i++) planta.push([c + curva(i)[0], curva(i)[1]]);
      planta.push([c + RETO + A, z0 - B - 3.7], [c + 12, z0 - B - 3.7], [c + 12, z0 - 13.2], [c - 12, z0 - 13.2], [c - 12, z0 - B - 3.7], [c - RETO - A, z0 - B - 3.7]);
      for (let i = n; i >= 1; i--) planta.push([c - curva(i)[0], curva(i)[1]]);
      platibanda(m, planta, topo, 1.1, MARINHO, CONCRETO);
      m.com({ classe: m.classe }, () => planta.forEach((a, i) => m.entre(a, planta[(i + 1) % planta.length]!, (l) => m.placa(0, l, topo, topo + 1.1, 0.01, MARINHO))));
      cobertura(m, planta, topo + 0.1, CONCRETO, 0);
      m.caixa(c - 5.5, c + 5.5, topo, topo + 3.1, z0 - 11, z0 - 4, CREME, 'ftedc', { topo: topo + 3.1 });
      m.caixa(c - 5.7, c + 5.7, topo + 3.1, topo + 3.7, z0 - 11.2, z0 - 3.8, MARINHO, 'ftedcb');
    }));
  },
};

/* ------------------------------------------------------------------ branco com ondas vermelhas */

const VERM_LOTE: readonly Ponto[] = [[35.2, 53], [71, 32.2], [60.2, 11.8], [24.2, 32.6]];
const [VE_A, VE_B]: [Ponto, Ponto] = [[46.4, 35.9], [66.4, 24.3]];
const GELO = acabamento('reboco', '#cdd0d6', { sujeira: 0.35 });
const VERMELHO = acabamento('reboco', '#dc4a3c', { sujeira: 0.22 });
const TIJOLO_VERM = acabamento('reboco', '#a53c30', { sujeira: 0.3 });

export const torreVermelha: Marco = {
  id: 'torre-vermelha',
  nome: 'Prédio branco de sacadas vermelhas da Rua Guarani',
  centro: [48, 32],
  raio: 34,
  ocupa: [VERM_LOTE],
  pisos: [],
  paredes: [VERM_LOTE],
  erguer(o) {
    const { m } = o;
    const [PE, N, BASE] = [3.1, 17, 5.9];
    const lote = arrumar(VERM_LOTE);
    const y = chaoDoLote(o, lote);
    const h0 = y + BASE;
    const topo = h0 + PE * N;
    m.com({ semente: 0.23, solo: y }, () => {
      m.marcar('embasamento');
      lote.forEach((a, i) => m.entre(a, lote[(i + 1) % lote.length]!, (l) => {
        const [mx] = m.noMapa(l / 2, 1);
        // só o lado da Guarani dá para a rua
        const rua = mx > 62;
        if (!rua) return m.placa(0, l, y - 1.5, h0, 0, i % 2 ? GELO : TIJOLO_VERM, { topo: h0 });
        terreo(o, l, y, 3.5, GELO, [['Padaria Cinco da Manhã', 'padaria'], ['Edifício Elevador Social', 'recepcao'], ['Banco Volte Amanhã', 'banco']], '#f4f1ea', 0.7);
        m.placa(0, l, y + 3.5, h0, 0, TIJOLO_VERM, { topo: h0 });
      }));
      platibanda(m, lote, h0, 0.9, TIJOLO_VERM, CONCRETO);
      lote.forEach((a, i) => m.entre(a, lote[(i + 1) % lote.length]!, (l) => m.placa(0, l, h0, h0 + 0.9, 0.01, TIJOLO_VERM)));
      cobertura(m, lote, h0 + 0.05, CONCRETO, 0);

      m.marcar('torre');
      const F = 13.8;
      m.entre(VE_A, VE_B, (L) => {
        m.caixa(0, L, h0, topo, -F, 0, GELO, 'fted', { topo });
        // fitas de janelinha dos dois lados e o vidro das salas
        for (const [a, b] of [[2.3, 3.5], [0.75, 1.45]] as const) o.x.janelas(m, a, b, h0, topo, 0.02, 1, N, 2, cor('#3b4247'), a);
        const vao = [[6, 13.6], [14.1, 23.1]] as const;
        m.placa(9.5, 13.6, h0, topo, 0.02, VIDRO_ESCURO);
        m.placa(19.2, 23.1, h0, topo, 0.02, VIDRO_ESCURO);
        m.placa(6, 9.4, h0, topo, 0.02, VIDRO);
        m.placa(14.1, 17.4, h0, topo, 0.02, VIDRO);
        o.x.janelas(m, 6, 9.4, h0 + 0.35, topo + 0.35, 0.03, 2, N, 0, cor('#dfe2e2'), 0.31);
        o.x.janelas(m, 14.1, 17.4, h0 + 0.35, topo + 0.35, 0.03, 2, N, 0, cor('#dfe2e2'), 0.47);
        if (!m.simples) for (const [a, b] of [[9.7, 13.3], [19.4, 22.8]] as const) o.x.janelas(m, a, b, h0, topo, 0.035, 1, N, 0, cor('#dfe2e2'), a / 40);
        for (const x of [5.6, 13.6]) m.caixa(x, x + 0.5, h0, topo + 0.9, 0, x > 9 ? 1.45 : 0.5, GELO, 'fed');
        m.caixa(17.4, 19.2, h0, topo, 0, 0.35, GELO, 'fed');
        // cada peitoril ondula na planta: de baixo se vê a onda
        const suave = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
        const onda = [(t: number) => 0.5 + 0.9 * suave((t - 0.35) / 0.4) - 0.2 * suave((t - 0.8) / 0.2), (t: number) => 1.25 - 0.45 * suave(t / 0.2) + 0.95 * suave((t - 0.4) / 0.3) - 0.85 * suave((t - 0.76) / 0.24)] as const;
        const n = m.simples ? 4 : 9;
        for (let k = 0; k <= N; k++) vao.forEach(([a, b], v) => {
          const [e, f] = [h0 + k * PE - 0.16, h0 + k * PE + 0.92];
          for (let i = 0; i < n; i++) {
            const [x0, x1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
            const [z0, z1] = [onda[v]!(i / n), onda[v]!((i + 1) / n)];
            m.face([[x0, e, z0], [x1, e, z1], [x1, f, z1], [x0, f, z0]], VERMELHO, { topo: f });
            if (m.simples) continue;
            m.com({ luz: 0.6 }, () => m.face([[x0, e, 0], [x1, e, 0], [x1, e, z1], [x0, e, z0]], VERMELHO));
            m.face([[x0, f, z0], [x1, f, z1], [x1, f, z1 - 0.16], [x0, f, z0 - 0.16]], VERMELHO);
          }
          if (!m.simples) for (const [x, t, f2] of [[a, 0, 'e'], [b, 1, 'd']] as const) m.caixa(x - 0.01, x + 0.01, e, f, 0, onda[v]!(t), VERMELHO, f2);
        });
        // lado da rua: tocos vermelhos perto da quina e janelas para o fundo
        const lateral = (desenhar: () => void) => m.em({ x: L, z: 0, dx: 0, dz: -1 }, desenhar);
        lateral(() => {
          o.x.janelas(m, 1.1, 2.1, h0, topo, 0.02, 1, N, 2, cor('#3b4247'), 0.7);
          m.placa(4, 6.4, h0, topo, 0.02, VIDRO_ESCURO);
          o.x.janelas(m, 7.3, 13.2, h0, topo, 0.02, 3, N, 0, cor('#dfe2e2'), 0.8);
          for (let k = 0; k <= N; k++) m.caixa(3.9, 6.5, h0 + k * PE - 0.16, h0 + k * PE + 0.92, 0, 0.8, VERMELHO, m.simples ? 'f' : 'fedcb');
        });
        m.em({ x: 0, z: -F, dx: 0, dz: 1 }, () => {
          o.x.janelas(m, 0.6, 6.5, h0, topo, 0.02, 3, N, 0, cor('#dfe2e2'), 0.9);
          m.placa(7.4, 9.8, h0, topo, 0.02, VIDRO_ESCURO);
          for (let k = 0; k <= N; k++) m.caixa(7.3, 9.9, h0 + k * PE - 0.16, h0 + k * PE + 0.92, 0, 0.8, VERMELHO, m.simples ? 'f' : 'fedcb');
        });
        m.em({ x: L, z: -F, dx: -1, dz: 0 }, () => { o.x.janelas(m, 1, 9, h0, topo, 0.02, 4, N, 1, cor('#dfe2e2'), 0.15); o.x.janelas(m, L - 9, L - 1, h0, topo, 0.02, 4, N, 1, cor('#dfe2e2'), 0.55); });
        // coroamento
        const planta: Ponto[] = [[0, 0], [L, 0], [L, -F], [0, -F]];
        platibanda(m, planta, topo, 1.1, GELO, CONCRETO);
        planta.forEach((a, i) => m.entre(a, planta[(i + 1) % 4]!, (l) => m.placa(0, l, topo, topo + 1.1, 0.01, GELO)));
        cobertura(m, planta, topo + 0.1, CONCRETO, 0);
        m.caixa(7.5, 16.5, topo, topo + 3.4, -11, -3.4, GELO, 'fted', { topo: topo + 3.4 });
        m.caixa(7.3, 16.7, topo + 3.4, topo + 4, -11.2, -3.2, VERMELHO, 'ftedcb');
      });
    });
  },
};

/* ------------------------------------------------------------------ salmão, com cinco furos no alto */

const SAL_LOTE: readonly Ponto[] = [[24, -12], [40, -20], [31, -38], [15, -29]];
const TERRACOTA = acabamento('reboco', '#cc8a63', { sujeira: 0.3 });
const CLARA = acabamento('reboco', '#d6a68c', { sujeira: 0.3 });
const BARRO = acabamento('reboco', '#8d4938', { sujeira: 0.3 });
const VERDINHO = acabamento('liso', '#8fcfbd', { aspereza: 0.14, sujeira: 0.1 });

export const torreSalmao: Marco = {
  id: 'torre-salmao',
  nome: 'Prédio salmão da Rua Iguaçu',
  centro: [28, -25],
  raio: 20,
  ocupa: [SAL_LOTE],
  pisos: [],
  paredes: [SAL_LOTE],
  erguer(o) {
    const { m } = o;
    const [PE, N, BASE] = [3.05, 19, 6.4];
    const y = chaoDoLote(o, SAL_LOTE);
    const h0 = y + BASE;
    const topo = h0 + PE * N + 2.6;
    const c = arrumar(SAL_LOTE);
    m.com({ semente: 0.81, solo: y }, () => {
      m.marcar('torre');
      c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => {
        const [fx, fz] = [m.noMapa(0, 1)[0] - m.noMapa(0, 0)[0], m.noMapa(0, 1)[1] - m.noMapa(0, 0)[1]];
        const frente = fz > 0.7;
        const rua = !frente && fx > 0.7;
        const cheio = topo - PE * N - 2.6;
        if (frente) terreo(o, l, y, 4, BARRO, [['Edifício Sol da Tarde', 'recepcao'], ['Clínica Diga 33', 'recepcao']], '#f4ead8', 0.7);
        else m.placa(0, l, y - 1.5, y + 4, 0, BARRO);
        m.placa(0, l, y + 4, topo, 0, frente ? TERRACOTA : rua ? CLARA : TERRACOTA, { topo });
        if (frente) {
          // bloco escuro à esquerda, coluna de janelas em creme e os furos no alto
          m.caixa(0, 11.2, y + 4, topo - 9.4, 0, 0.9, BARRO, 'fdc', { topo: topo - 9.4 });
          o.x.janelas(m, 1, 10.2, cheio, topo - 11.2, 0.92, 4, N - 3, 0, cor('#dfe2e2'), 0.4);
          m.placa(12.1, 15.8, cheio, topo - 14.2, 0.03, acabamento('reboco', '#e6d2ae', { sujeira: 0.3 }));
          o.x.janelas(m, 12.1, 15.8, cheio, cheio + PE * 16, 0.05, 2, 16, 0, cor('#dfe2e2'), 0.5);
          const lados = m.simples ? 6 : 12;
          for (let k = 0; k < 7; k++) {
            const [x, yf] = [l - 1.5 - k * 1.8, topo - 3.8];
            const roda = (r: number, z: number) => Array.from({ length: lados }, (_, q): P3 => [x + Math.cos((q / lados) * 6.2832) * r, yf + Math.sin((q / lados) * 6.2832) * r, z]);
            m.face(roda(0.36, 0.02), acabamento('liso', '#f4f2ea', { aspereza: 0.6 }));
          }
        } else if (rua) {
          // sacadas de vidro verde agarradas na quina da frente
          for (let k = 0; k < N - 2; k++) {
            const e = cheio + k * PE;
            m.caixa(0.2, 6.4, e - 0.18, e, 0, 2, CLARA, m.simples ? 'f' : 'fedcb');
            m.caixa(0.25, 6.35, e, e + 1.05, 1.88, 1.93, VERDINHO, m.simples ? 'f' : 'ftc');
            if (!m.simples) for (const x of [0.25, 6.3]) m.caixa(x, x + 0.05, e, e + 1.05, 0, 1.9, VERDINHO, 'ed');
          }
          o.x.janelas(m, 0.4, 6.2, cheio, topo - 8.7, 0.03, 2, N - 2, 0, cor('#bfe0d6'), 0.6);
          o.x.janelas(m, 8.4, l - 1, cheio, topo - 8.7, 0.03, 4, N - 2, 1, cor('#dfe2e2'), 0.2);
        } else o.x.janelas(m, 1.2, l - 1.2, cheio, topo - 8.7, 0.03, 5, N - 2, 1, cor('#dfe2e2'), i / 7);
      }));
      platibanda(m, c, topo, 0.5, TERRACOTA, CONCRETO);
      cobertura(m, c, topo + 0.05, FIBROCIMENTO, 0);
    });
  },
};
