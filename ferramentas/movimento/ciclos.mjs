// Dos quadros gravados para um ciclo de passada: acha onde cada calcanhar bate, põe tudo no rumo de quem anda e passa para os ossos do jogo.
import { euler, levar, vezes, virada } from './ler.mjs';

/** Direção da coxa no repouso da gravação. */
const FEMUR = [0.34202, -0.939693, 0];
const LADO = { l: 'r', r: 'l' };
/** Pontos do ciclo guardados antes de virar curva. */
export const FASES = 128;
/** Coxa mais canela de quem tem 1,70 m no jogo. */
const PERNA = 0.8353;
/** Do tornozelo ao calcanhar, à bola do pé e à ponta dos dedos: os mesmos de src/pessoas/anim/passos.ts. */
const [CALCANHAR, BOLA, DEDOS] = [-0.07, 0.118, 0.036];
/** Altura do tornozelo descalço de quem tem 1,70 m. */
const TORNOZELO = 0.066;

const degrau = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const soma = (a, b, t = 1) => a.map((x, k) => x + b[k] * t);

/** Eixo vezes ângulo, do jeito que as curvas guardam os giros. */
export function deGiro(m) {
  const [x, y, z] = [m[7] - m[5], m[2] - m[6], m[3] - m[1]];
  const s = Math.hypot(x, y, z) / 2;
  const a = Math.atan2(s, (m[0] + m[4] + m[8] - 1) / 2);
  const f = s > 1e-9 ? a / (2 * s) : 0.5;
  return [x * f, y * f, z * f];
}

/** Tudo no rumo de quem anda (z para a frente, x para a esquerda), na escala de quem tem 1,70 m. `espelho` troca os lados. */
function endireitar(quadros, esqueleto, espelho) {
  const { ossos } = esqueleto;
  const [a, b] = [quadros[0].root.ponta, quadros.at(-1).root.ponta];
  const rumo = Math.atan2(b[0] - a[0], b[2] - a[2]);
  const vira = euler(0, -rumo, 0);
  const escala = PERNA / (ossos.get('lfemur').comprido + ossos.get('ltibia').comprido);
  const e = espelho ? -1 : 1;
  const nome = (n) => (espelho && /^[lr](hip|fem|tib|foot|toes|clav|hum|rad|wri|hand|fin|thu)/.test(n) ? LADO[n[0]] + n.slice(1) : n);
  return quadros.map((q) => Object.fromEntries(Object.entries(q).map(([n, { giro, ponta }]) => {
    const g = vezes(vira, giro);
    const p = levar(vira, [ponta[0] - a[0], ponta[1], ponta[2] - a[2]]);
    return [nome(n), { giro: g.map((x, i) => (i % 3 === 0) !== (i < 3) ? x * e : x), ponta: [p[0] * e * escala, p[1] * escala, p[2] * escala] }];
  })));
}

/** Quadros em que o pé esquerdo bate: ali ele está o mais à frente do quadril. */
function batidas(q, folga = 8) {
  const d = q.map((x) => x.ltibia.ponta[2] - x.root.ponta[2]);
  return d.flatMap((x, i) => (i >= folga && i < d.length - folga && x > 0.12 && x === Math.max(...d.slice(i - folga, i + folga + 1)) ? [i] : []));
}
/** Quando ele sai do chão: a bola do pé é a última a largar, e está o mais atrás. */
function saida(q, de, ate) {
  let [m, i] = [Infinity, de];
  for (let k = de + 10; k < ate - 10; k++) { const d = q[k].lfoot.ponta[2] - q[k].root.ponta[2]; if (d < m) [m, i] = [d, k]; }
  return i;
}

const DEITA = { l: euler(0, 0, Math.PI / 2), r: euler(0, 0, -Math.PI / 2) };
/** Na gravação o cotovelo dobra num eixo torcido 30 graus; no jogo ele dobra para a frente. */
const COTOVELO = { l: euler(0, Math.PI / 6, 0), r: euler(0, -Math.PI / 6, 0) };
/** A marca do joelho lê uns 12 graus a mais: a perna de verdade é um centímetro mais comprida do que a gravação diz. */
const JOELHO = 0.01;
const local = (pai, filho) => deGiro(vezes(virada(pai), filho));

/** Torção em volta do braço e o que sobra dela. */
function torcer(m) {
  const t = Math.atan2(m[2] - m[6], m[0] + m[8]);
  return [t, vezes(euler(0, -t, 0), m)];
}

/** O corpo num quadro: lugar do quadril e giros dos ossos do jogo, por eixo e ângulo. */
function corpo(q, chao) {
  const meio = soma(q.lhipjoint.ponta, q.rhipjoint.ponta).map((x) => x / 2);
  const r = {
    lugar: [meio[0], meio[1] - chao - PERNA - TORNOZELO + JOELHO, meio[2]],
    quadril: deGiro(q.root.giro), cintura: local(q.root.giro, q.upperback.giro), peito: local(q.upperback.giro, q.thorax.giro), cabeca: deGiro(q.head.giro),
  };
  for (const [l, n] of [['l', 'E'], ['r', 'D']]) {
    // no jogo o braço descansa caído; na gravação, aberto na altura do ombro
    const braco = vezes(vezes(q[`${l}humerus`].giro, DEITA[l]), COTOVELO[l]);
    const ante = vezes(vezes(q[`${l}radius`].giro, DEITA[l]), COTOVELO[l]);
    const [torce, mao] = torcer(vezes(virada(ante), vezes(q[`${l}hand`].giro, DEITA[l])));
    const [vaiMao, , ladoMao] = deGiro(mao);
    r[`braco${n}`] = local(q[`${l}clavicle`].giro, braco);
    r[`resto${n}`] = [-deGiro(vezes(virada(braco), ante))[0], torce, vaiMao, ladoMao];
  }
  return r;
}

/** Inclinação do pé, positiva com a ponta para baixo, e para onde ele aponta. */
const doPe = (q) => { const f = levar(q.lfoot.giro, [0, 0, 1]); return { inclina: -Math.asin(f[1]), rumo: Math.atan2(f[0], f[2]) }; };

const amostrar = (l, x) => { const i = Math.min(l.length - 2, Math.max(0, Math.floor(x))); return l[i].map((a, k) => a + (l[i + 1][k] - a) * (x - i)); };

/** O ponto debaixo do tornozelo se o pé estivesse chapado, a inclinação dele em volta da ponta ou do calcanhar, e para onde ele aponta: [x, y, z, inclina, rumo]. */
function pisada(q, chao, zero) {
  const { inclina: bruto, rumo } = doPe(q);
  const a = bruto - zero;
  const eixo = a > 0 ? BOLA + DEDOS * degrau(0.3, 1, a) : CALCANHAR;
  const [s, k] = [Math.sin(a), Math.cos(a)];
  const p = q.ltibia.ponta;
  return [p[0], p[1] - chao - (TORNOZELO * k + eixo * s), p[2] - (eixo + TORNOZELO * s - eixo * k), a, rumo];
}

/** Os ciclos de uma gravação reta, começando na batida do esquerdo; os do direito entram espelhados. */
export function ciclosDe(quadros, esqueleto) {
  const r = [];
  for (const espelho of [false, true]) {
    const q = endireitar(quadros, esqueleto, espelho);
    const n = q.length;
    const v = (q[n - 1].root.ponta[2] - q[0].root.ponta[2]) / ((n - 1) / 120);
    const bate = batidas(q);
    for (let c = 0; c + 1 < bate.length; c++) {
      let [de, ate] = [bate[c], bate[c + 1]];
      let sai = saida(q, de, ate);
      // no meio do apoio o pé está chapado: dali saem o chão e o zero da inclinação
      const cheio = Array.from({ length: q.length }, (_, i) => i).filter((i) => i >= de && i < de + (ate - de) * 0.4).sort((a, b) => q[a].ltoes.ponta[1] + q[a].ltibia.ponta[1] - q[b].ltoes.ponta[1] - q[b].ltibia.ponta[1]).slice(0, 7);
      const media = (f) => cheio.reduce((t, i) => t + f(q[i]), 0) / cheio.length;
      const chao = media((x) => x.ltibia.ponta[1]) - TORNOZELO;
      const zero = media((x) => doPe(x).inclina);
      // correndo, o pé ainda desce depois de chegar à frente, e fica atrás depois de largar o chão
      const alto = (i) => pisada(q[i], chao, zero)[1];
      const encosta = (i) => { while (alto(i) > 0.012 && i < q.length - 1) i++; return i; };
      [de, ate] = [encosta(de), encosta(ate)];
      while (alto(sai) > 0.03) sai--;
      const apoio = (sai - de) / (ate - de);
      const partes = q.slice(de, ate + 1).map((x) => corpo(x, chao));
      const nomes = Object.keys(partes[0]);
      const corpos = {};
      for (const nome of nomes) {
        const serie = partes.map((x) => x[nome]);
        const fim = soma(serie.at(-1), serie[0], -1);
        corpos[nome] = Array.from({ length: FASES }, (_, i) => {
          const f = i / FASES;
          // o que não fecha de um ciclo para o outro se espalha por ele
          return soma(amostrar(serie, f * (ate - de)), fim, 0.5 - f);
        });
        if (nome === 'lugar') { const m = [0, 2].map((k) => corpos.lugar.reduce((t, x) => t + x[k], 0) / FASES); for (const x of corpos.lugar) { x[0] -= m[0]; x[2] -= m[1]; } }
      }
      const pes = Array.from({ length: ate - de + 1 }, (_, i) => pisada(q[de + i], chao, zero));
      const [t0, t1] = [sai - de, ate - de];
      const serie = (a, b, m) => Array.from({ length: m + 1 }, (_, i) => amostrar(pes, a + ((b - a) * i) / m));
      const [chaoS, ar] = [serie(0, t0, 40), serie(t0, t1, 40)];
      const [p0, p1] = [ar[0], ar.at(-1)];
      const quadrilEm = (i) => q[i].root.ponta;
      const m0 = (q[de].lhipjoint.ponta[2] + q[de].rhipjoint.ponta[2]) / 2;
      r.push({
        v, segundos: (ate - de) / 120, passo: (v * (ate - de)) / 240, apoio, espelho, corpos,
        frente: chaoS[0][2] - m0, largura: chaoS[12][0] - quadrilEm(Math.round((de + ate) / 2))[0],
        perna: partes.map((_, i) => q[de + i]).map((x) => [x.ltibia.ponta[2] - x.lhipjoint.ponta[2], x.ltibia.ponta[1] - x.lhipjoint.ponta[1], x.ltibia.ponta[1] - chao, doPe(x).inclina - zero]),
        joelho: partes.map((_, i) => q[de + i]).map((x) => { const [a, b] = [levar(x.lfemur.giro, FEMUR), levar(x.ltibia.giro, FEMUR)]; return Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])); }),
        rola: chaoS.map((x) => x[3]), noAr: ar.map((x) => x[3]),
        avanco: ar.map((x) => (x[2] - p0[2]) / (p1[2] - p0[2])),
        altura: ar.map((x, i) => x[1] - p0[1] - ((p1[1] - p0[1]) * i) / 40),
        abre: ar.map((x, i) => x[0] - p0[0] - ((p1[0] - p0[0]) * i) / 40),
        rumo: [...chaoS.map((x) => x[4]), ...ar.map((x) => x[4])], solta: p0[1], pousa: p1[1], escorrega: chaoS[8][2] - chaoS[24][2],
      });
    }
  }
  return r;
}
