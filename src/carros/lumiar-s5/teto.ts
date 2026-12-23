/** Teto de cabine de avião: três vãos de vidro com moldura e cortina, e o console de comandos que vem do para-brisa. */
import { arredondar, deslocar, faixa, fundo, misturar, normalDe, retArredondado, soma } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { risco } from '../comum/lataria';
import { Curva } from '../comum/curva';
import type { Pecas } from '../comum/pecas';
import { T } from '../comum/materiais';
import { beiraTeto, teto, wTeto, Z_COLA_TOPO, Z_FIM_CALHA } from './forma';
import { JANELAS } from './mostradores';
import { barbatana, baseEm, botao, estampa } from './teclas';

export const FUNDO_TETO = 0.028;
const meiaTeto = (z: number) => beiraTeto(Math.max(Z_FIM_CALHA, Math.min(Z_COLA_TOPO, z)))[0];
/** De metros [x, z] para a coordenada do teto. */
export const noTeto = ([x, z]: P2): P2 => [x / meiaTeto(z), wTeto(z)];
/** O teto em metros: x para a esquerda, z para a frente. */
export const tetoM: Mapa = { sinal: -1, p: (x, z) => teto.p(...noTeto([x, z])) };

const repartir = (c: readonly P2[], passo: number) =>
  c.flatMap((q, i) => {
    const d = c[(i + 1) % c.length]!;
    const n = Math.max(1, Math.round(Math.hypot(d[0] - q[0], d[1] - q[1]) / passo));
    return faixa(0, 1, n).slice(0, -1).map((k): P2 => [misturar(q[0], d[0], k), misturar(q[1], d[1], k)]);
  });
const espelhar = (c: readonly P2[]) => c.map(([x, z]): P2 => [-x, z]).reverse();
const MOTORISTA = [[0.178, 0.112, 0.034], [0.462, 0.092, 0.05], [0.488, -0.36, 0.045], [0.178, -0.36, 0.034]];
const TRASEIRO = [[-0.462, -0.482, 0.055], [-0.432, -1.135, 0.07], [0.432, -1.135, 0.07], [0.462, -0.482, 0.055]];
/** Vãos de vidro do teto, em metros: motorista, passageiro e o de trás. Fora e dentro usam o mesmo contorno. */
export const vaosTeto = (folga = 0): P2[][] => {
  const m = repartir(deslocar(arredondar(MOTORISTA, 0, 3), folga), 0.12);
  return [m, espelhar(m), repartir(deslocar(arredondar(TRASEIRO, 0, 3), folga), 0.16)];
};

/** Molduras, vidro à mostra, cortinas de enrolar e para-sóis. */
export function molduras(m: Malha) {
  const F = FUNDO_TETO;
  vaosTeto().forEach((c, i) => {
    m.tinta(T.forroEscuro, 0.72);
    m.beirada(tetoM, c, [[0.021, F - 0.0005], [0.0195, F + 0.0055], [0.0135, F + 0.0085], [0.004, F + 0.0078], [0, F + 0.004]], { avesso: true, escurecer: false });
    m.tinta(T.plasticoFosco, 0.4);
    m.beirada(tetoM, c, [[0, F + 0.004], [0.0015, 0.003]], { avesso: true, escurecer: false });
    // cortina recolhida até o meio do vão, com a régua de puxar na ponta
    const zs = c.map((q) => q[1]);
    const [frente, fim] = [Math.max(...zs), Math.min(...zs)];
    const z = misturar(fim, frente, i === 2 ? 0.42 : 0.4);
    const meio = (Math.min(...c.map((q) => q[0])) + Math.max(...c.map((q) => q[0]))) / 2;
    const l = (Math.max(...c.map((q) => q[0])) - Math.min(...c.map((q) => q[0]))) / 2;
    const xs = faixa(meio - l, meio + l, i === 2 ? 6 : 3);
    m.tinta(T.cortina, 0.7);
    m.grade(faixa(fim - 0.004, z, 4).map((q) => xs.map((x) => fundo(tetoM, x, q, 0.0125))), { fora: [0, -1, 0], limiar: 60 });
    m.tinta(T.metalEscovado, 0.8);
    m.grade([[-0.002, 0.0125], [-0.001, 0.0185], [0.008, 0.0195], [0.0125, 0.016], [0.0125, 0.0085]].map(([d, h]) => xs.map((x) => fundo(tetoM, x, z + d!, h!))), { fora: [0, -1, 0.4], limiar: 50 });
  });
  // para-sóis dobrados: folha grossa de canto redondo, presa por um gancho perto do console
  const F2 = F + 0.0185;
  const sol = repartir(arredondar([[0.176, 0.398, 0.02], [0.5, 0.384, 0.035], [0.486, 0.226, 0.06], [0.3, 0.206, 0.1], [0.196, 0.25, 0.05]], 0, 4), 0.12);
  for (const c of [sol, espelhar(sol)]) {
    m.tinta(T.forroEscuro, 0.86);
    m.painel(tetoM, deslocar(c, -0.007), { us: [], vs: [], prof: F2, avesso: true });
    m.beirada(tetoM, c, [[-0.007, F2], [-0.002, F2 - 0.0015], [0, F2 - 0.006], [-0.004, F - 0.002]], { avesso: true, escurecer: false });
    const l = c === sol ? 1 : -1;
    m.tinta(T.vazio, 0.3);
    m.com(baseEm(tetoM, l * 0.205, 0.386, -F2 - 0.0006), () => m.retangulo([0, 0, 0], 0.03, 0.013, [Math.PI, 0, 0]));
    m.tinta(T.metalEscovado, 0.8);
    m.tubo([-0.011, 0.011].map((d) => fundo(tetoM, l * 0.205 + d, 0.386, F2 + 0.003)), 0.0035, 6, { tampa: true });
  }
}

// ------------------------------------------------------------ console

/** Ponta da frente do console, junto do espelho. */
const Z_PONTA = 0.428;
/** Meia largura da face, altura e aba lateral a cada distância da ponta. */
const meia = new Curva([[0, 0.066], [0.05, 0.078], [0.1, 0.095], [0.15, 0.105], [0.22, 0.109], [0.4, 0.105], [0.6, 0.1], [0.8, 0.1]]);
const altura = new Curva([[0, 0.036], [0.06, 0.04], [0.14, 0.0435], [0.3, 0.043], [0.5, 0.039], [0.7, 0.033], [0.8, 0.029]]);
const aba = new Curva([[0, 0.02], [0.1, 0.03], [0.2, 0.036], [0.45, 0.04], [0.8, 0.042]]);
const noMeio = (x: number, s: number, d: number): P3 => {
  const w = wTeto(Z_PONTA - s);
  const q = soma(teto.p(0, w), normalDe(teto, 0, w), -FUNDO_TETO - d);
  return [x, q[1], q[2]];
};
/** Face de baixo do console, como a lê quem olha para cima: u para a direita, v para trás. */
const face: Mapa = { sinal: 1, p: (u, v) => noMeio(-u, v, altura.em(v)) };

export function consoleTeto(p: Pecas) {
  const m = p.paleta;
  const FIM = 0.79;
  // painel preto da frente e os três trilhos de teclas
  const preto = arredondar([[-0.06, 0.04, 0.006], [0.06, 0.04, 0.006], [0.09, 0.122, 0.012], [0.087, 0.166, 0.01], [0.047, 0.17, 0.012], [0.024, 0.188, 0.01], [-0.024, 0.188, 0.01], [-0.047, 0.17, 0.012], [-0.087, 0.166, 0.01], [-0.09, 0.122, 0.012]], 0, 2);
  const trilho = arredondar([[-0.093, 0.182, 0.008], [-0.042, 0.192, 0.008], [-0.042, 0.392, 0.008], [-0.093, 0.392, 0.008]], 0, 2);
  const trilhos = [trilho, espelhar(trilho), arredondar([[-0.026, 0.204], [0.026, 0.204], [0.026, 0.345], [-0.026, 0.345]], 0.008, 2)];
  const passos = [0.034, 0.08, 0.13, 0.18, 0.24, 0.32, 0.4, 0.5, 0.6, 0.7, FIM];
  m.tinta(T.forroEscuro, 0.82);
  m.painel(face, [...passos.map((s): P2 => [meia.em(s) - 0.004, s]), ...[...passos].reverse().map((s): P2 => [-meia.em(s) + 0.004, s])], { us: [0], vs: passos.slice(1, -1), furos: [preto, ...trilhos] });
  // flancos: quina macia e aba que encosta na moldura dos vãos
  for (const l of [1, -1]) {
    const flanco = [...passos, 0.803, 0.81].map((s, i, t) => {
      const some = i < t.length - 2 ? 1 : i === t.length - 2 ? 0.55 : 0.02;
      const [w, h, e] = [meia.em(s), altura.em(s) * some, aba.em(s)];
      return ([[w - 0.004, h], [w - 0.0005, h - 0.0009], [w + 0.0035, h * 0.94], [w + e * 0.34, h * 0.7], [w + e * 0.74, h * 0.25], [w + e, -0.002]] as P2[]).map(([x, d]) => noMeio(l * x, s, d));
    });
    m.tinta(T.forroEscuro, 0.9);
    m.grade(flanco, { fora: [l * 0.5, -1, 0], limiar: 70, ao: (_i, j) => [0.82, 0.95, 1, 0.9, 0.7, 0.4][j]! });
    // filete claro que corre na quina
    m.tinta(T.metalEscovado, 0.95);
    m.grade(faixa(0.03, 0.47, 9).map((s) => ([[0.0002, 0.0006], [0.0012, 0.0016], [0.003, 0.0004]] as P2[]).map(([x, d]) => noMeio(l * (meia.em(s) + x), s, altura.em(s) + d - 0.0012))), { fora: [l * 0.4, -1, 0], limiar: 80 });
  }
  // fecho de trás
  m.tinta(T.forroEscuro, 0.7);
  m.grade([[FIM, 1], [0.803, 0.55], [0.81, 0.02]].map(([s, k]) => faixa(-1, 1, 4).map((x) => noMeio(x * (meia.em(s!) - 0.004), s!, altura.em(s!) * k!))), { fora: [0, -1, -1], limiar: 70 });

  ponta(p);
  luzes(p, preto);

  // trilhos fundos com duas barbatanas cada um
  trilhos.forEach((c) => {
    m.tinta(T.plasticoFosco, 0.8);
    m.beirada(face, c, [[0, 0], [0.0012, 0.0008], [0.0022, 0.003], [0.003, 0.019]], { paraDentro: true });
    m.tinta(T.plasticoFosco, 0.35);
    m.painel(face, deslocar(c, -0.0028), { us: [], vs: [], prof: 0.0185 });
  });
  ([[-0.0675, 0.217, 'cortinaE', -1], [-0.0675, 0.263, 'luzTeto', -1], [0, 0.231, 'cortinaT', 0], [0, 0.277, 'projLuz', 0], [0.0675, 0.217, 'cortinaD', 1], [0.0675, 0.263, 'projSobe', 1]] as const).forEach(([u, s, icone, vies]) =>
    barbatana(p, baseEm(face, u, s, -0.0035), { l: vies ? 0.044 : 0.046, icone, frente: -1, vies: vies * 1.25, metal: T.cromado }),
  );
  // chamada de emergência e ajuda, no fim dos trilhos de fora
  botao(p, baseEm(face, -0.0675, 0.374, -0.006), 0.045, 0.022, 0.006, 'sos', T.pecaVermelha);
  botao(p, baseEm(face, 0.0675, 0.374, -0.006), 0.045, 0.022, 0.006, 'ajuda');
  estampa(p.placas, face, [[-0.016, 0.358], [0.016, 0.358], [0.016, 0.396], [-0.016, 0.396]], JANELAS.fendas);

  // dois porta-óculos: emenda em arco e as duas linhas que os separam do meio
  m.tinta(T.vazio, 0.15);
  const arco = (u: number) => 0.424 - 1.6 * u * u;
  risco(m, face, faixa(-0.1, 0.1, 8).map((u): P2 => [u, arco(u)]), 0.0022, 0.0003);
  for (const l of [1, -1]) {
    risco(m, face, faixa(0, 1, 5).map((k): P2 => [l * misturar(0.017, 0.028, k), misturar(arco(0.017), 0.772, k)]), 0.0022, 0.0003);
    risco(m, face, faixa(0, 1, 5).map((k): P2 => [l * misturar(0.0965, 0.0925, k), misturar(arco(0.0965), 0.76, k)]), 0.0018, 0.0003);
  }
  risco(m, face, faixa(-0.092, 0.092, 4).map((u): P2 => [u, 0.766 - 0.6 * u * u]), 0.0022, 0.0003);
  // rebaixo de apertar em cada tampa
  m.tinta(T.plasticoFosco, 0.45);
  for (const l of [1, -1]) {
    const c = arredondar([[l * 0.06 - 0.017, 0.452], [l * 0.06 + 0.017, 0.452], [l * 0.06 + 0.017, 0.466], [l * 0.06 - 0.017, 0.466]], 0.0068, 3);
    m.painel(face, c, { us: [], vs: [], prof: -0.0003 });
  }
}

/** Bico da frente: visor dos cintos virado para trás e a língua que segura o espelho. */
function ponta(p: Pecas) {
  const m = p.paleta;
  // perfil do lado: [distância da ponta, altura]
  const perfil: P2[] = [[0.036, 0.0375], [0.031, 0.041], [0.0145, 0.0545], [0.009, 0.0565], [0.0015, 0.053], [-0.0075, 0.036], [-0.0135, 0.014], [-0.015, -0.006]];
  const ks = [-1, -0.965, -0.88, -0.5, 0, 0.5, 0.88, 0.965, 1];
  // abre perto do forro e fecha para a frente, em proa
  const larg = (s: number, d: number) => misturar(0.078, 0.09, Math.max(0, 1 - d / 0.045)) * (s < 0 ? 1 + 26 * s : 1);
  m.tinta(T.forroEscuro, 0.9);
  m.grade(ks.map((k) => perfil.map(([s, d], j): P3 => {
    const cai = 1 - 0.55 * Math.abs(k) ** 14;
    return noMeio(-k * larg(s, d), misturar(0.012, s, 1 - 0.2 * Math.abs(k) ** 14), j === 0 ? d * misturar(1, cai, 0.4) : d * cai);
  })), { fora: [0, -1, 0], limiar: 46 });
  for (const l of [1, -1]) m.tampa(perfil.map(([s, d]) => noMeio(l * larg(s, d), misturar(0.012, s, 0.8), d * 0.45)), [l, 0, 0]);
  const visor: Mapa = { sinal: 1, p: (u, v) => noMeio(-u, misturar(0.0145, 0.031, v), misturar(0.0545, 0.041, v)) };
  m.tinta(T.pretoBrilho, 0.9);
  m.painel(visor, arredondar([[-0.058, 0.08], [0.058, 0.08], [0.058, 0.95], [-0.058, 0.95]], 0, 1), { us: [], vs: [], prof: -0.0004 });
  estampa(p.placas, visor, [[-0.049, 0.14], [0.049, 0.14], [0.049, 0.9], [-0.049, 0.9]], JANELAS.visor, -0.0008);
  m.tinta(T.metalEscovado, 0.8);
  m.beirada(visor, [[-0.058, 0.08], [0.058, 0.08], [0.058, 0.95], [-0.058, 0.95]], [[0, 0.0004], [0, -0.0011]], { paraDentro: false, escurecer: false });
}

/** Painel preto brilhante: luz do meio em moldura de metal, luzes de leitura e as teclas delas. */
function luzes(p: Pecas, preto: readonly P2[]) {
  const m = p.paleta;
  m.tinta(T.pretoBrilho, 0.95);
  m.painel(face, deslocar(preto, -0.0012), { us: [0], vs: [0.1], prof: 0.0014 });
  m.beirada(face, preto, [[0, 0], [0.0004, 0.0024], [0.0012, 0.0014]], { paraDentro: true, escurecer: false });
  const escudo = arredondar([[-0.0195, 0.066, 0.003], [0.0195, 0.066, 0.003], [0.0285, 0.142, 0.004], [0.0165, 0.166, 0.004], [-0.0165, 0.166, 0.004], [-0.0285, 0.142, 0.004]], 0, 2);
  m.tinta(T.metalEscovado, 0.95);
  m.beirada(face, escudo, [[0, 0.0012], [0.0003, -0.0028], [0.0012, -0.0038], [0.0044, -0.0038], [0.0054, -0.003], [0.0058, 0.0008]], { paraDentro: true, escurecer: false });
  estampa(p.placas, face, deslocar([[-0.0195, 0.066], [0.0195, 0.066], [0.0252, 0.1145], [-0.0252, 0.1145]], -0.0052), JANELAS.lente, 0.0002);
  estampa(p.placas, face, [[-0.0208, 0.112], [0.0208, 0.112], [0.0232, 0.1385], [-0.0232, 0.1385]], JANELAS.barraLuz, -0.0012);
  botao(p, baseEm(face, 0, 0.1505, -0.0014), 0.026, 0.0155, 0.0034, 'lampada');
  for (const l of [1, -1]) {
    // luz de leitura: quadro torto com uma aba de metal do lado de dentro
    const c: P2[] = [[l * 0.0365, 0.062], [l * 0.0575, 0.066], [l * 0.0665, 0.1], [l * 0.0405, 0.096]];
    estampa(p.placas, face, l === 1 ? c : [...c].reverse(), JANELAS.lente, 0.0002);
    m.tinta(T.metalEscovado, 0.95);
    m.grade([c[0]!, c[3]!, c[2]!].map(([u, v], i) => [0, 1].map((k) => fundo(face, u + (i === 2 ? 0 : -l * 0.0036 * k), v + (i === 0 ? 0 : 0.0036 * k), k ? 0.0004 : -0.0026))), { fora: [0, -1, 0], limiar: 60 });
    botao(p, baseEm(face, l * 0.058, 0.122, -0.0014), 0.019, 0.0125, 0.0026, 'baixo');
    botao(p, baseEm(face, l * 0.0515, 0.1465, -0.0014), 0.017, 0.0125, 0.0026, 'lampada');
  }
}

/** Língua larga que sai da ponta do console e segura o espelho por trás. */
export function linguaDoEspelho(m: Malha, centro: P3) {
  const [cx, cy, cz] = centro;
  const de = noMeio(0, -0.004, 0.03);
  const ate: P3 = [cx, cy + 0.004, cz + 0.03];
  const corte = (k: number, l: number, e: number, sobe: number): P3[] =>
    retArredondado(l, e, e * 0.45, 2).map(([x, z]): P3 => [cx + x, misturar(de[1], ate[1], k) + sobe - z * 0.35, misturar(de[2], ate[2], k) + z]);
  m.tinta(T.plasticoFosco, 0.8);
  m.loft([corte(0, 0.07, 0.024, 0.012), corte(0.25, 0.062, 0.024, 0.004), corte(0.6, 0.044, 0.022, 0), corte(1, 0.034, 0.018, 0), corte(1.12, 0.026, 0.012, -0.006)], 50);
}
