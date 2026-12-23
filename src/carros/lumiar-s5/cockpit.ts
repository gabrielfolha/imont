/** Coluna do meio virada para o motorista, as abas que descem do painel e o console alto entre os bancos. */
import { CatmullRomCurve3, Euler, Matrix4, Vector3 } from 'three';
import { arredondar, deslocar, faixa, misturar, misturar3, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { risco } from '../comum/lataria';
import { Curva } from '../comum/curva';
import { circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { T } from '../comum/materiais';
import { ICONES, JANELAS } from './mostradores';
import { barbatana, baseEm, botao, costura, dentroDe, estampa, faixaTecida, giratorio } from './teclas';

export const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'XYZ')).setPosition(c[0], c[1], c[2]);
const PLANO: Mapa = { sinal: 1, p: (u, v) => [u, v, 0] };
/** Frente da coluna como a vê quem dirige: X para a direita, Y para cima e Z saindo dela. */
const COLUNA = giro(0.5, [0, 0.842, 0.592]).multiply(new Matrix4().makeRotationY(Math.PI));
const nas = (p: Pecas, m: Matrix4, fazer: () => void) => p.paleta.com(m, () => p.placas.com(m, fazer));
const em = (x: number, y: number, z = 0, g = 0) => new Matrix4().makeRotationZ(g).setPosition(x, y, z);

const CORPO = arredondar(
  [[-0.112, -0.176, 0.02], [0.108, -0.176, 0.02], [0.148, -0.1, 0.05], [0.17, 0.0, 0.05], [0.176, 0.164, 0.01], [-0.052, 0.174, 0.02], [-0.108, 0.166, 0.03], [-0.139, 0.1, 0.03], [-0.156, 0.03, 0.03], [-0.169, -0.05, 0.03], [-0.166, -0.115, 0.03]], 0, 3,
);

export function colunaCentral(p: Pecas) {
  const m = p.paleta;
  const saida = arredondar([[-0.05, 0.1, 0.007], [0.162, 0.102, 0.007], [0.166, 0.156, 0.007], [-0.042, 0.159, 0.007]], 0, 2);
  const vao = arredondar([[-0.106, -0.0095, 0.012], [0.137, -0.0075, 0.012], [0.139, 0.0905, 0.008], [-0.098, 0.0905, 0.008]], 0, 2);
  const radio: P2[] = [[-0.1, -0.108], [0.139, -0.108], [0.155, -0.04], [0.155, -0.016], [-0.1, -0.016]];
  nas(p, COLUNA, () => {
    m.tinta(T.metalFosco, 0.9);
    m.painel(PLANO, deslocar(CORPO, -0.004), { us: [], vs: [], furos: [deslocar(saida, 0.003), vao, radio] });
    m.beirada(PLANO, CORPO, [[-0.004, 0], [-0.001, 0.001], [0, 0.0042], [0.002, 0.016], [0.002, 0.075]], { escurecer: false });
    estampa(p.placas, PLANO, radio, JANELAS.radio, 0);
    saidasDoMeio(m, saida);
    relogioEPartida(p);

    // tela no fundo de um vão, com o lado do motorista em rampa
    m.tinta(T.plasticoFosco, 0.8);
    m.beirada(PLANO, vao, [[0, 0], [0.001, 0.0006], [0.0024, 0.004], [0.006, 0.022]], { paraDentro: true, escurecer: false });
    m.tinta(T.pretoBrilho, 0.7);
    m.painel(PLANO, deslocar(vao, -0.0055), { us: [], vs: [], prof: 0.022 });
    m.tinta(T.plasticoFosco, 0.7);
    m.grade([[[-0.102, 0.003], [-0.098, 0.086]], [[-0.045, 0.003], [-0.045, 0.086]]].map((l, i) => l.map(([x, y]): P3 => [x!, y!, i ? -0.0215 : -0.003])), { fora: [0.3, 0, 1] });
    estampa(p.placas, PLANO, [[-0.036, -0.0045], [0.121, -0.0045], [0.121, 0.0865], [-0.036, 0.0865]], JANELAS.tela, 0.0205);

    // pisca-alerta em pé, do lado do passageiro
    const alerta = arredondar([[0.1475, -0.004], [0.1635, 0.0], [0.168, 0.062], [0.1515, 0.058]], 0.003, 2);
    m.tinta(T.pecaVermelha, 0.95);
    m.painel(PLANO, alerta, { us: [], vs: [], prof: -0.0028, borda: [[0, 0], [0.0009, 0.0005], [0.0012, 0.0034]] });
    p.placas.com(em(0.158, 0.03, 0.0032), () => p.placas.retangulo([0, 0, 0], 0.0125, 0.0125, [0, 0, 0], ICONES.triangulo));

    // teclas do rádio, uma barrinha para cada letreiro
    const tecla = (x: number, y: number, l: number) => {
      m.tinta(T.plasticoFosco, 0.95);
      m.caixa([-0.1 + (x * 0.255) / 512, -0.016 - (y * 0.092) / 184, 0.0012], [l, 0.0056, 0.0038], 0);
    };
    for (let i = 0; i < 6; i++) tecla(150 + i * 44, 22, 0.0205);
    for (let i = 0; i < 5; i++) tecla(455, 22 + i * 35, 0.022);
    for (const [x, y] of [[270, 92], [214, 126], [270, 126], [326, 126], [270, 160], [134, 126]] as const) tecla(x, y, x === 134 ? 0.02 : 0.0245);

    // ar: linha em curva que o separa do rádio, dois botões com a temperatura e as teclas
    m.tinta(T.vazio, 0.2);
    risco(m, PLANO, arredondar([[0.152, -0.1095], [0.0, -0.1095, 0.08], [-0.106, -0.082, 0.05], [-0.106, -0.018], [-0.1062, -0.018]], 0, 4).slice(0, -1), 0.0018, 0.0004);
    giratorio(p, em(-0.036, -0.1405), 0.0262, 0.0165, JANELAS.tempE);
    giratorio(p, em(0.062, -0.1435), 0.0262, 0.0165, JANELAS.tempD);
    botao(p, em(0.013, -0.1305), 0.022, 0.0165, 0.0026, 'duplo');
    botao(p, em(0.013, -0.1515), 0.022, 0.0165, 0.0026, 'recircula');
    (['auto', 'vidroQuente', 'frio', 'ventilador'] as const).forEach((s, i) => botao(p, em(-0.0845 + i * 0.001, -0.0985 - i * 0.0185), 0.0195, 0.0155, 0.0026, s));
    // os dois botões grandes na beirada do motorista
    giratorio(p, em(-0.1315, 0.008), 0.0245, 0.0185, JANELAS.volume);
    giratorio(p, em(-0.1355, -0.069), 0.0292, 0.0195, JANELAS.ar);
  });
}

/** Boca de ar: moldura de metal, fundo escuro e lâminas nos trechos pedidos. */
export function bocaDeAr(m: Malha, c: readonly P2[], trechos: readonly P2[], y0: number, passo: number, n: number) {
  m.tinta(T.metalEscovado, 0.95);
  m.beirada(PLANO, c, [[-0.0042, 0.0002], [-0.0038, -0.0026], [-0.001, -0.0034], [0.001, -0.002], [0.0012, 0.006]], { paraDentro: true, escurecer: false });
  m.tinta(T.vazio, 0.2);
  m.beirada(PLANO, c, [[0.0012, 0.006], [0.0012, 0.03]], { paraDentro: true, escurecer: false });
  m.painel(PLANO, deslocar(c, -0.001), { us: [], vs: [], prof: 0.03 });
  m.tinta(T.plasticoFosco, 0.85);
  for (const [x0, x1] of trechos)
    for (let i = 0; i < n; i++) {
      const y = y0 + i * passo;
      m.grade([x0, x1].map((x): P3[] => [[x, y + 0.004, -0.02], [x, y + 0.0016, -0.0035], [x, y - 0.0004, -0.0028], [x, y - 0.0012, -0.0046], [x, y + 0.001, -0.02]]), { fora: [0, 0.2, 1], limiar: 40 });
    }
}

/** Duas saídas de ar numa moldura só, com a peça de metal que as une. */
function saidasDoMeio(m: Malha, c: readonly P2[]) {
  bocaDeAr(m, c, [[-0.048, 0.046], [0.068, 0.164]], 0.1085, 0.0105, 5);
  // pega central com a rodinha, e a lingueta de cada lado
  m.tinta(T.metalEscovado, 0.95);
  for (const x of [0.0485, 0.0655]) m.caixa([x, 0.1295, -0.001], [0.0075, 0.057, 0.012], 0.0022);
  m.caixa([0.057, 0.1295, -0.004], [0.012, 0.012, 0.01], 0.002);
  m.tinta(T.plasticoFosco, 0.8);
  m.caixa([0.057, 0.1475, -0.003], [0.0095, 0.018, 0.01], 0.003);
  m.caixa([0.057, 0.1115, -0.003], [0.0095, 0.018, 0.01], 0.003);
  m.tinta(T.metalEscovado, 0.9);
  for (const x of [-0.006, 0.116]) m.caixa([x, 0.1295, -0.002], [0.02, 0.0042, 0.005], 0.0014);
}

/** Saída de ar do canto: trapézio de metal com um bloco largo do lado da porta, onde fica a rodinha. */
export function saidaDoCanto(m: Malha, l: 1 | -1) {
  m.com(giro(0.5, [l * 0.706, 0.945, 0.707], l * -0.22).multiply(new Matrix4().makeRotationY(Math.PI)), () => {
    // X local cresce para a direita de quem olha; a porta fica do lado `-l`
    const porta = (c: readonly (readonly number[])[]) => (l === 1 ? c : c.map(([x, ...r]) => [-x!, ...r]).reverse());
    const c = arredondar(porta([[-0.05, -0.034, 0.01], [0.054, -0.03, 0.008], [0.058, 0.026, 0.008], [-0.066, 0.034, 0.01]]), 0, 2);
    bocaDeAr(m, c, [l === 1 ? [-0.034, 0.056] : [-0.056, 0.034]], -0.0245, 0.0105, 5);
    m.tinta(T.plasticoFosco, 0.6);
    m.beirada(PLANO, c, [[-0.0042, 0.0002], [-0.0044, 0.04]], { escurecer: false });
    const bloco = arredondar(porta([[-0.0485, -0.032, 0.006], [-0.036, -0.032, 0.002], [-0.033, 0.031, 0.002], [-0.0635, 0.032, 0.006]]), 0, 1);
    m.painel(PLANO, bloco, { us: [], vs: [], prof: 0.0005, borda: [[0, 0], [0.001, 0.0012], [0.0012, 0.012]] });
    m.tinta(T.plasticoFosco, 0.7);
    m.caixa([-l * 0.0465, 0.0, 0.0005], [0.0085, 0.026, 0.006], 0.0025);
    m.tinta(T.metalEscovado, 0.9);
    m.caixa([l * 0.012, -0.003, -0.002], [0.02, 0.0042, 0.005], 0.0014);
  });
}

/** Régua de metal escovado, o relógio em pé e o botão de partida, seguindo a curva da beirada. */
function relogioEPartida(p: Pecas) {
  const m = p.paleta;
  const regua = arredondar([[-0.0692, 0.0935], [-0.0585, 0.0935], [-0.0495, 0.1635], [-0.0603, 0.1635]], 0.0015, 1);
  estampa(p.placas, PLANO, regua, JANELAS.escovado, -0.0045, true);
  m.tinta(T.metalEscovado, 0.95);
  m.beirada(PLANO, regua, [[0, -0.0045], [0.0008, -0.0038], [0.001, 0.0004]], { escurecer: false });
  nas(p, em(-0.0898, 0.1275, 0, -0.13), () => {
    const c = arredondar([[-0.0212, -0.0355], [0.0212, -0.0355], [0.0212, 0.0355], [-0.0212, 0.0355]], 0.0025, 2);
    m.tinta(T.metalEscovado, 0.95);
    m.beirada(PLANO, c, [[-0.0016, 0.0002], [-0.0014, -0.0026], [0, -0.0032], [0.0009, -0.0024], [0.001, 0.0002]], { paraDentro: true, escurecer: false });
    estampa(p.placas, PLANO, deslocar(c, -0.0008), JANELAS.relogio, -0.0004);
  });
  nas(p, em(-0.1115, 0.0675, 0, -0.17), () => {
    const c = arredondar([[-0.0115, -0.015, 0.003], [0.0115, -0.015, 0.003], [0.0165, 0.0165, 0.0015], [-0.0165, 0.0165, 0.0015]], 0, 2);
    const anel = (d: number, z: number) => deslocar(c, d).map(([x, y]): P3 => [x, y, z]);
    m.tinta(T.metalFosco, 0.95);
    m.grade([anel(0.0042, 0), anel(0.004, 0.0022), anel(0.0012, 0.0026), anel(0.001, 0.0008)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    // anel aceso em volta da tecla
    p.placas.grade([anel(0.001, 0.0012), anel(-0.0006, 0.001)], { fechaJ: true, fora: [0, 0, 1], uv: () => dentroDe(JANELAS.brasa, 0.5, 0.5) });
    m.tinta(T.plasticoFosco, 0.95);
    m.grade([anel(-0.0006, 0.0006), anel(-0.0008, 0.0034), anel(-0.0016, 0.0042)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    estampa(p.placas, PLANO, deslocar(c, -0.0016), JANELAS.partida, -0.0042);
  });
}

/** Aba macia que sai do painel, contorna a coluna e desce até a lateral do console. `l`: 1 no motorista. */
export function abaDoPainel(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const da = (x: number, y: number, z: number): P3 => {
    const v = new Vector3(-l * x, y, z).applyMatrix4(COLUNA);
    return [v.x, v.y, v.z];
  };
  const k = l === 1 ? -0.008 : 0;
  const crista: P3[] = [da(0.189 + (l === 1 ? -0.05 : 0), 0.17, -0.004), da(0.188 + (l === 1 ? -0.026 : 0), 0.08, 0.008), da(0.185 + (l === 1 ? -0.001 : 0), 0.0, 0.013), da(0.178 + k * 0.2, -0.08, 0.015), da(0.164, -0.16, 0.016), [l * 0.163, 0.628, 0.45], [l * 0.16, 0.58, 0.34], [l * 0.154, 0.52, 0.2], [l * 0.146, 0.455, 0.06], [l * 0.14, 0.4, -0.05]];
  const larga = l === 1 ? 0.62 : 1;
  const pe = (x: number, y: number, z: number, i: number): P3 => [misturar(crista[i]![0], l * x, larga), y, z];
  const fora: P3[] = [pe(0.3, 0.955, 0.69, 0), pe(0.31, 0.89, 0.625, 1), pe(0.3, 0.82, 0.602, 2), pe(0.28, 0.74, 0.585, 3), pe(0.25, 0.64, 0.545, 4), pe(0.215, 0.53, 0.47, 5), pe(0.195, 0.46, 0.35, 6), pe(0.18, 0.4, 0.2, 7), pe(0.168, 0.34, 0.06, 8), pe(0.158, 0.29, -0.05, 9)];
  const macia = (c: readonly P3[]) => {
    const curva = new CatmullRomCurve3(c.map((q) => new Vector3(...q)), false, 'centripetal');
    return faixa(0, 1, 18).map((t): P3 => { const v = curva.getPoint(t); return [v.x, v.y, v.z]; });
  };
  const [topo, base] = [macia(crista), macia(fora)];
  const secoes = topo.map((r, i): P3[] => {
    const o = base[i]!;
    const cheio = 0.018 * suave(i / 5) * (1 - 0.4 * suave((i - 13) / 5));
    return [soma(r, [-l * 0.016, -0.016, 0.014]), soma(r, [-l * 0.0095, -0.003, 0.003]), soma(r, [-l * 0.003, 0.001, -0.001]), soma(misturar3(r, o, 0.06), [0, 0.0, -0.003]), soma(misturar3(r, o, 0.3), [0, cheio * 0.4, -cheio]), soma(misturar3(r, o, 0.62), [0, cheio * 0.35, -cheio * 0.9]), soma(o, [0, -0.01, 0.02])];
  });
  m.tinta(T.painelGrafite, 0.86);
  m.grade(secoes, { fora: [l * 0.5, 0.4, -1], limiar: 75, ao: (i, j) => [0.35, 0.7, 0.9, 0.9, 0.84, 0.66, 0.36][j]! * (i > 14 ? 0.7 : 1) });
  costura(p, secoes.slice(0, 16).map((s) => misturar3(s[3]!, s[4]!, 0.25)), () => [l * 0.2, 0.45, -0.85]);
}

// ------------------------------------------------------------ console entre os bancos

const topo = new Curva([[-0.05, 0.622], [0.08, 0.629], [0.3, 0.647], [0.46, 0.669], [0.56, 0.694]]);
const V_TAMPO = [0.02, 0.08, 0.162, 0.21, 0.25, 0.3, 0.36, 0.42, 0.48];
/** Tampo do console visto pelo motorista: u para a direita, v para a frente. */
const tampo: Mapa = { sinal: 1, p: (u, v) => [-u, topo.em(v), v] };

export function consoleAlto(p: Pecas) {
  const m = p.paleta;
  const espelhar = (c: readonly P2[]) => c.map(([u, v]): P2 => [-u, v]).reverse();
  const trilho = arredondar([[0.063, 0.272, 0.006], [0.0635, 0.13, 0.006], [0.097, 0.108, 0.006], [0.097, 0.256, 0.006]], 0, 2);
  const trilhos = [trilho, espelhar(trilho)];
  const grade = arredondar([[-0.02, 0.322, 0.008], [0.013, 0.316, 0.008], [0.02, 0.462, 0.008], [-0.013, 0.468, 0.008]], 0, 2);
  const bolso = arredondar([[-0.0432, 0.104, 0.002], [0.0432, 0.104, 0.002], [0.0448, 0.1585, 0.004], [-0.0448, 0.1585, 0.004]], 0, 2);
  const borda = [0.545, 0.46, 0.36, 0.26, 0.16, 0.06, -0.03];
  m.tinta(T.metalFosco, 0.9);
  m.painel(tampo, [...borda.map((v): P2 => [0.1, v]), ...[...borda].reverse().map((v): P2 => [-0.1, v])], { us: [], vs: V_TAMPO, furos: [...trilhos, grade, bolso] });

  // abas estampadas que acompanham o tampo, com um filete liso em cima e a lateral escura embaixo
  for (const l of [1, -1]) {
    const zs = [0.545, 0.47, 0.39, 0.31, 0.23, 0.15, 0.07, -0.03];
    const dentro = new Curva([[-0.03, 0.1], [0.12, 0.1], [0.3, 0.1035], [0.45, 0.103], [0.55, 0.1]]);
    const cai = new Curva([[-0.03, 0.026], [0.1, 0.03], [0.25, 0.034], [0.4, 0.052], [0.55, 0.06]]);
    const linha = (z: number): P3[] => {
      const [x, d, y] = [dentro.em(z), cai.em(z), topo.em(z)];
      return [[l * x, y + 0.0025, z], [l * (x + d * 0.5), y - d * 0.32, z], [l * (x + d), y - d * 1.15, z]];
    };
    faixaTecida(p.placas, zs.map(linha), [l * 0.6, 1, 0], JANELAS.escama, 0.075);
    m.tinta(T.metalEscovado, 0.9);
    m.grade(zs.map((z) => { const a = linha(z)[0]!; return [soma(a, [-l * 0.0022, -0.004, 0]), soma(a, [-l * 0.0018, 0.0004, 0]), soma(a, [0, 0.0006, 0])]; }), { fora: [0, 1, 0], limiar: 60 });
    m.tinta(T.plasticoFosco, 0.6);
    m.grade([...zs, -0.42].map((z) => { const a = linha(Math.max(z, -0.03))[2]!; const q: P3 = [a[0], a[1], z]; return [q, soma(q, [l * 0.002, -0.004, 0]), soma(q, [-l * 0.004, -0.05, 0]), [q[0] - l * 0.004, 0.27, z]]; }), { fora: [l, 0, 0], limiar: 50, ao: (_i, j) => [0.8, 0.8, 0.5, 0.12][j]! });
  }
  m.tinta(T.plasticoFosco, 0.4);
  m.caixa([0, 0.46, -0.21], [0.235, 0.33, 0.42], 0.012);

  apoio(p);
  alavanca(p, grade);

  // trilhos das teclas dos vidros: três barbatanas de cada lado
  for (const c of [...trilhos, bolso]) {
    m.tinta(T.plasticoFosco, 0.7);
    m.beirada(tampo, c, [[0, 0], [0.001, 0.0006], [0.002, 0.003], [0.003, c === bolso ? 0.03 : 0.018]], { paraDentro: true });
    m.tinta(T.plasticoFosco, 0.25);
    m.painel(tampo, deslocar(c, -0.0028), { us: [], vs: [], prof: c === bolso ? 0.03 : 0.0175 });
  }
  ([[-1, 'vidroDE', 'vidroTE', 'crianca'], [1, 'vidroDD', 'vidroTD', 'trava']] as const).forEach(([u, ...t]) =>
    t.forEach((icone, i) => barbatana(p, baseEm(tampo, u * 0.08, 0.2375 - i * 0.0425, -0.0015), { l: 0.0295, icone, frente: 1, vies: u })),
  );
  // o recorte baixo das abas, ao lado dos trilhos, em metal
  m.tinta(T.metalEscovado, 0.85);
  for (const u of [-1, 1]) risco(m, tampo, [[u * 0.0995, 0.262], [u * 0.0995, 0.106]], 0.0022, 0.0008);

  seletorGiratorio(p);

  // freio de estacionamento: tecla larga entre duas cunhas de metal, colada no pé do bolso
  const v0 = 0.0935;
  botao(p, baseEm(tampo, 0, v0), 0.055, 0.0205, 0.0052);
  p.placas.com(baseEm(tampo, 0, v0, 0.0056), () => p.placas.retangulo([0, 0, 0], 0.016, 0.016, [0, 0, 0], ICONES.freioP));
  m.tinta(T.metalEscovado, 0.95);
  for (const u of [-1, 1]) m.com(baseEm(tampo, u * 0.0355, v0, 0.0024), () => m.caixa([0, 0, 0], [0.0165, 0.021, 0.0085], 0.002, [0, 0, 0], ([x, y, z]) => [x - (u * x > 0 ? 0 : u * 0.007 * (0.5 - y / 0.021)), y, z]));
  // filete que abraça teclado, bolso e freio numa peça só
  const conjunto = arredondar([[-0.0455, 0.0815, 0.004], [0.0455, 0.0815, 0.004], [0.0475, 0.16, 0.05], [0.0482, 0.252, 0.013], [-0.0482, 0.252, 0.013], [-0.0475, 0.16, 0.05]], 0, 3);
  m.tinta(T.metalEscovado, 0.9);
  m.beirada(tampo, conjunto, [[0, 0.0004], [0.0002, -0.0012], [0.0011, -0.0014], [0.0015, 0.0004]], { escurecer: false });
}

/** Teclado de oito lados com o botão recartilhado no meio. */
function seletorGiratorio(p: Pecas) {
  const m = p.paleta;
  const c = arredondar([[-0.0448, 0.162, 0.004], [0.0448, 0.162, 0.004], [0.0462, 0.2505, 0.0115], [-0.0462, 0.2505, 0.0115]], 0, 3);
  estampa(p.placas, tampo, c, JANELAS.seletor, -0.0012, false, V_TAMPO);
  m.com(baseEm(tampo, 0, 0.2055, 0.0012), () => {
    const n = 22;
    const aro = (r: number, z: number, serra = 0) => circulo(1, z, n).map(([x, y], i): P3 => [x * (r - (i % 2) * serra), y * (r - (i % 2) * serra), z]);
    m.tinta(T.plasticoFosco, 0.85);
    m.grade([aro(0.0255, 0), aro(0.025, 0.004), aro(0.0215, 0.0065), aro(0.0208, 0.008, 0.0008), aro(0.0196, 0.0205, 0.0008), aro(0.018, 0.0222)], { fechaJ: true, fora: [0, 0, 1], limiar: 32 });
    m.tinta(T.metalEscovado, 0.95);
    m.grade([aro(0.0182, 0.0218), aro(0.0174, 0.0232), aro(0.0162, 0.0226)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
    m.tinta(T.metalFosco, 0.95);
    m.tampa(aro(0.0162, 0.0226), [0, 0, 1]);
  });
}

/** Rasgo do câmbio com moldura de metal, letras do lado do motorista e a alavanca de pega dobrada. */
function alavanca(p: Pecas, c: readonly P2[]) {
  const m = p.paleta;
  m.tinta(T.metalEscovado, 0.95);
  m.beirada(tampo, c, [[-0.0038, 0.0002], [-0.0034, -0.0016], [-0.0006, -0.0018], [0.0006, 0.0004], [0.001, 0.006]], { paraDentro: true, escurecer: false });
  m.tinta(T.vazio, 0.3);
  m.painel(tampo, deslocar(c, -0.0008), { us: [], vs: [], prof: 0.006 });
  // plaqueta das letras e a barra clara na ponta
  estampa(p.placas, tampo, [[0.0265, 0.333], [0.05, 0.333], [0.056, 0.449], [0.0325, 0.449]] as P2[], JANELAS.cambio, -0.0009, false, V_TAMPO);
  m.com(baseEm(tampo, 0, 0.495, 0.0004), () => m.caixa([0, 0, 0], [0.105, 0.009, 0.004], 0.0014));
  const base = topo.em(0.4);
  const eixo = new Curva([[0, 0.398], [0.05, 0.394], [0.085, 0.383], [0.112, 0.364]]);
  const corte = (h: number, l: number, a: number, inc: number): P3[] => retArredondado(l, a, Math.min(l, a) * 0.42, 3).map(([x, y]): P3 => [x, base + h - y * Math.sin(inc), eixo.em(h) + y * Math.cos(inc)]);
  const pega = [[-0.004, 0.022, 0.03, 0], [0.014, 0.024, 0.032, 0], [0.036, 0.033, 0.041, 0.1], [0.06, 0.043, 0.05, 0.26], [0.084, 0.05, 0.064, 0.4], [0.102, 0.051, 0.071, 0.44], [0.112, 0.045, 0.063, 0.44], [0.117, 0.03, 0.044, 0.44]] as const;
  m.tinta(T.metalEscovado, 0.95);
  m.loft(pega.map(([h, l, a, inc]) => corte(h, l, a, inc)), 65);
  // couro preto encaixado no meio, por trás e por cima
  m.tinta(T.couroLado, 0.95);
  const tira = pega.slice(2, 7).map(([h, l, a, inc]) => [-0.36, -0.2, 0, 0.2, 0.36].map((k): P3 => [k * l * 1.35, base + h + (a / 2 + 0.0008) * Math.sin(inc), eixo.em(h) - (a / 2 + 0.0008 - 6 * l * k * k * 0.02) * Math.cos(inc)]));
  m.grade(tira, { fora: [0, 0.3, -1], limiar: 70 });
  m.grade([0.5, 0.25, -0.1, -0.42].map((y) => [-0.36, -0.2, 0, 0.2, 0.36].map((k): P3 => { const [h, l, a, inc] = [0.1175, 0.04, 0.06, 0.44]; return [k * l * 1.25, base + h + 0.0012 + y * a * Math.sin(inc) - (Math.abs(y) > 0.4 ? 0.004 : 0), eixo.em(h) - y * a * Math.cos(inc)]; })), { fora: [0, 1, 0], limiar: 70 });
}

/** Apoio de braço em couro claro, com a emenda costurada em volta. */
function apoio(p: Pecas) {
  const m = p.paleta;
  const secoes = [[-0.012, 0.648, 0.17, 0.026], [-0.022, 0.659, 0.196, 0.05], [-0.05, 0.665, 0.206, 0.06], [-0.2, 0.668, 0.208, 0.062], [-0.35, 0.667, 0.2, 0.06], [-0.395, 0.662, 0.186, 0.048], [-0.408, 0.654, 0.15, 0.026]] as const;
  m.tinta(T.caramelo, 0.92);
  m.loft(secoes.map(([z, y, l, a]) => retArredondado(l, a, a * 0.4, 3).map(([x, h]): P3 => [x, y + h, z])), 62);
  const volta = secoes.slice(1, 6);
  for (const l of [1, -1]) costura(p, volta.map(([z, y, w, a]): P3 => [l * (w / 2 + 0.0002), y + a * 0.08, z]), () => [l, 0.12, 0], true);
  costura(p, faixa(-0.075, 0.075, 4).map((x): P3 => [x, 0.6625, -0.0135 + 0.03 * x * x]), () => [0, 0.5, 0.87], true);
}
