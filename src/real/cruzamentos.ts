import type { Braco, Cruzamento } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { marcaDoMiolo } from './idade-asfalto';
import { ACOSTAMENTO_DE_TERRA, DOBRADO, NA_SAIA, altoDe, foraDe, noQuadro, quadroDe } from './perfil';
import { marcaDoPiso, pisoDo } from './pisos-calcada';

/** Um braço visto de dentro do cruzamento: direção para fora e as linhas do corte dos dois lados. */
interface Chegada {
  braco: Braco;
  /** Direção para fora do cruzamento. */
  dx: number;
  dz: number;
  rumo: number;
  /** Pontos das linhas 0 a 8 à esquerda e à direita de quem olha para fora. */
  esquerda: P3[];
  direita: P3[];
  guiaEsquerda: boolean;
  guiaDireita: boolean;
}

function chegada(b: Braco): Chegada {
  const q = quadroDe(b.estacao);
  const sinal = b.sai ? 1 : -1;
  const [dx, dz] = [Math.sin(b.estacao.rumo) * sinal, Math.cos(b.estacao.rumo) * sinal];
  // a esquerda de quem olha para fora é a esquerda das estações quando a peça sai, e a direita quando ela chega
  const lado = (esquerdaDeFora: boolean): P3[] => {
    const daEstacao = esquerdaDeFora === b.sai ? 1 : -1;
    const calcada = b.calcada[daEstacao > 0 ? 0 : 1];
    const fora = foraDe(b.g, calcada);
    const alto = altoDe(b.g, calcada, 0);
    return fora.map((f, k) => noQuadro(q, daEstacao * f, alto[k]!));
  };
  const c = (esquerdaDeFora: boolean) => b.calcada[(esquerdaDeFora === b.sai ? 1 : -1) > 0 ? 0 : 1] > 0;
  return { braco: b, dx, dz, rumo: Math.atan2(dx, dz), esquerda: lado(true), direita: lado(false), guiaEsquerda: c(true), guiaDireita: c(false) };
}

const PASSOS_DA_ESQUINA = 6;
const VOLTAS = 6;

/** Ponto a uma fração `f` do caminho do meio até um ponto da beira, numa curva suave de altura (Hermite). */
function noRaio(meio: P3, plano: readonly [number, number, number], beira: P3, rampa: number | null, f: number): P3 {
  const [dx, dz] = [beira[0] - meio[0], beira[2] - meio[2]];
  const sobeNoMeio = plano[1] * dx + plano[2] * dz;
  const reto = beira[1] - meio[1];
  // nos pontos de esquina não há rua que continue: chega na inclinação da reta
  const sobeNaBeira = rampa === null ? reto : rampa * Math.hypot(dx, dz);
  const [f2, f3] = [f * f, f * f * f];
  const y = meio[1] + (f3 - 2 * f2 + f) * sobeNoMeio + (-2 * f3 + 3 * f2) * reto + (f3 - f2) * sobeNaBeira;
  return [meio[0] + dx * f, y, meio[2] + dz * f];
}

/** Altura aproximada do asfalto dentro do cruzamento (sem a coroa de cada rua): serve para pousar coisas, com erro de poucos centímetros. */
export function alturaNoCruzamento(c: Cruzamento, x: number, z: number): number {
  const eixos = c.bracos.map((b): P3 => [b.estacao.x, b.estacao.y, b.estacao.z]);
  const plano = planoDoMeio(c.x, c.z, eixos);
  const meio: P3 = [c.x, plano[0], c.z];
  // segue o raio do braço mais virado para o ponto
  let melhor = 0;
  let nota = -Infinity;
  eixos.forEach((e, k) => {
    const n = ((e[0] - c.x) * (x - c.x) + (e[2] - c.z) * (z - c.z)) / (Math.hypot(e[0] - c.x, e[2] - c.z) || 1);
    if (n > nota) [melhor, nota] = [k, n];
  });
  const e = eixos[melhor]!;
  const f = Math.min(1, Math.max(0, nota / (Math.hypot(e[0] - c.x, e[2] - c.z) || 1)));
  return noRaio(meio, plano, e, c.bracos[melhor]!.rampa, f)[1];
}

/**
 * O plano que melhor passa pelos eixos dos braços, em volta do meio do cruzamento: y = a + b dx + c dz.
 * Com dois braços vira a reta entre eles e com um só, a altura dele.
 */
function planoDoMeio(x: number, z: number, eixos: readonly P3[]): [a: number, b: number, c: number] {
  // mínimos quadrados de y = a + b dx + c dz, com um freio em b e c para os casos em que os pontos não definem um plano
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as [number[], number[], number[]];
  const v = [0, 0, 0];
  let alcance = 0;
  for (const p of eixos) {
    const l = [1, p[0] - x, p[2] - z];
    alcance += l[1]! * l[1]! + l[2]! * l[2]!;
    for (let i = 0; i < 3; i++) {
      v[i] = v[i]! + l[i]! * p[1];
      for (let j = 0; j < 3; j++) m[i]![j] = m[i]![j]! + l[i]! * l[j]!;
    }
  }
  m[1]![1] = m[1]![1]! + alcance * 0.02 + 1e-9;
  m[2]![2] = m[2]![2]! + alcance * 0.02 + 1e-9;
  const det = (q: number[][]) => q[0]![0]! * (q[1]![1]! * q[2]![2]! - q[1]![2]! * q[2]![1]!) - q[0]![1]! * (q[1]![0]! * q[2]![2]! - q[1]![2]! * q[2]![0]!) + q[0]![2]! * (q[1]![0]! * q[2]![1]! - q[1]![1]! * q[2]![0]!);
  const d = det(m);
  if (Math.abs(d) < 1e-12) return [eixos.reduce((s, p) => s + p[1], 0) / eixos.length, 0, 0];
  // regra de Cramer
  const troca = (k: number) => det(m.map((linha, i) => linha.map((q, j) => (j === k ? v[i]! : q)))) / d;
  return [troca(0), troca(1), troca(2)];
}

/**
 * A curva de uma linha do corte entre dois braços vizinhos: sai de `a` na direção do braço, dobra no ponto em que
 * as duas bordas se encontrariam e chega em `b`. Devolve nulo se as bordas não se encontram do lado do cruzamento.
 */
function quina(a: P3, da: readonly [number, number], b: P3, db: readonly [number, number]): [number, number] | null {
  const det = da[0] * db[1] - da[1] * db[0];
  if (Math.abs(det) < 0.05) return null;
  const u = ((b[0] - a[0]) * db[1] - (b[2] - a[2]) * db[0]) / det;
  const v = ((b[0] - a[0]) * da[1] - (b[2] - a[2]) * da[0]) / det;
  if (u > 0.02 || v > 0.02) return null;
  return [a[0] + da[0] * u, a[2] + da[1] * u];
}

type Par = readonly [number, number];
const angulo = (x: number, z: number, c: Cruzamento) => Math.atan2(x - c.x, z - c.z);
/** Diferença de ângulo entre -π e π. */
const giro = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A concordância entre a guia de uma rua e o círculo da praça de uma rotatória: um arco de raio `ro` que encosta na
 * reta da guia (que passa em `p` e segue `d` para dentro) e no círculo. `n` aponta para fora do asfalto da rua.
 * Devolve quanto a guia ainda anda reta desde a boca (`t`), o centro do arco e a direção do ponto em que ele toca o círculo.
 */
function concordar(p: P3, d: Par, n: Par, c: Cruzamento, raio: number, ro: number): { t: number; fx: number; fz: number; ux: number; uz: number } | null {
  const [wx, wz] = [p[0] + n[0] * ro - c.x, p[2] + n[1] * ro - c.z];
  const meio = wx * d[0] + wz * d[1];
  const resto = meio * meio - (wx * wx + wz * wz) + (raio + ro) * (raio + ro);
  if (resto < 0) return null;
  const t = -meio - Math.sqrt(resto);
  if (t < -0.05) return null;
  const [fx, fz] = [p[0] + n[0] * ro + d[0] * t, p[2] + n[1] * ro + d[1] * t];
  const l = Math.hypot(fx - c.x, fz - c.z) || 1;
  return { t: Math.max(0, t), fx, fz, ux: (fx - c.x) / l, uz: (fz - c.z) / l };
}

const NA_CONCORDANCIA = 4;

/**
 * A esquina de uma rotatória entre duas ruas vizinhas: cada linha sai da boca reta, faz a concordância, roda no círculo
 * da praça e chega à outra rua do mesmo jeito. Nulo quando não cabe (as duas ruas chegam coladas).
 */
function esquinaRedonda(c: Cruzamento, raio: number, bi: Chegada, bj: Chegada, abre: number): P3[][] | null {
  const [A, B] = [bi.esquerda, bj.direita];
  const da: Par = [-bi.dx, -bi.dz];
  const na: Par = [bi.dz, -bi.dx];
  const db: Par = [-bj.dx, -bj.dz];
  const nb: Par = [-bj.dz, bj.dx];
  for (const ro of [8, 7, 6, 5, 4, 3, 2.2, 1.5]) {
    const [ca, cb] = [concordar(A[2]!, da, na, c, raio, ro), concordar(B[2]!, db, nb, c, raio, ro)];
    if (!ca || !cb) continue;
    const [ta, tb] = [Math.atan2(ca.ux, ca.uz), Math.atan2(cb.ux, cb.uz)];
    const vao = abre - giro(ta - angulo(A[2]![0], A[2]![2], c)) + giro(tb - angulo(B[2]![0], B[2]![2], c));
    if (vao < 0.03 || vao > Math.PI * 2) continue;
    const noArco = Math.max(2, Math.ceil(vao / 0.16));
    const curvas: P3[][] = [];
    for (let k = 1; k <= 8; k++) {
      const [a, b] = [A[k]!, B[k]!];
      // quanto esta linha fica para fora do pé da guia, em cada rua
      const [oa, ob] = [(a[0] - A[2]![0]) * na[0] + (a[2] - A[2]![2]) * na[1], (b[0] - B[2]![0]) * nb[0] + (b[2] - B[2]![2]) * nb[1]];
      const pts: [number, number][] = [[a[0], a[2]]];
      const concordancia = (q: NonNullable<typeof ca>, n: Par, o: number, volta: boolean) => {
        // do ponto em que encosta na reta (direção -n) ao ponto em que encosta no círculo (direção -u)
        const [a0, a1] = [Math.atan2(-n[0], -n[1]), Math.atan2(-q.ux, -q.uz)];
        const r = Math.max(0.05, ro - o);
        for (let m = 0; m <= NA_CONCORDANCIA; m++) {
          const f = (volta ? NA_CONCORDANCIA - m : m) / NA_CONCORDANCIA;
          const ang = a0 + giro(a1 - a0) * f;
          pts.push([q.fx + Math.sin(ang) * r, q.fz + Math.cos(ang) * r]);
        }
      };
      concordancia(ca, na, oa, false);
      for (let m = 1; m < noArco; m++) {
        const f = m / noArco;
        const [ang, r] = [ta + vao * f, raio + oa + (ob - oa) * f];
        pts.push([c.x + Math.sin(ang) * r, c.z + Math.cos(ang) * r]);
      }
      concordancia(cb, nb, ob, true);
      pts.push([b[0], b[2]]);
      curvas.push(pts.map(([x, z], m): P3 => (m === 0 ? a : m === pts.length - 1 ? b : [x, a[1] + ((b[1] - a[1]) * m) / (pts.length - 1), z])));
    }
    return curvas;
  }
  return null;
}

/**
 * Quando a concordância não cabe (a rua chega muito de lado): cada linha segue a reta da rua até encontrar o círculo
 * e roda nele até a reta da outra rua. Nulo se as duas retas se encontram antes do círculo.
 */
function esquinaNoCirculo(c: Cruzamento, raio: number, bi: Chegada, bj: Chegada, abre: number): P3[][] | null {
  const [A, B] = [bi.esquerda, bj.direita];
  const da: Par = [-bi.dx, -bi.dz];
  const db: Par = [-bj.dx, -bj.dz];
  /** Onde a reta que sai de `p` na direção `d` encontra o círculo de raio `r`; se passa por fora, o ponto mais perto dele. */
  const encontro = (p: P3, d: Par, r: number): number => {
    const [wx, wz] = [p[0] - c.x, p[2] - c.z];
    const meio = wx * d[0] + wz * d[1];
    const resto = meio * meio - (wx * wx + wz * wz) + r * r;
    const t = resto >= 0 ? -meio - Math.sqrt(resto) : -meio;
    return Math.atan2(wx + d[0] * Math.max(0, t), wz + d[1] * Math.max(0, t));
  };
  const curvas: P3[][] = [];
  let passos = 0;
  for (let k = 1; k <= 8; k++) {
    const [a, b] = [A[k]!, B[k]!];
    const fora = (lado: P3[]) => Math.hypot(lado[k]![0] - lado[2]![0], lado[k]![2] - lado[2]![2]) * (k < 2 ? -1 : 1);
    const [oa, ob] = [fora(A), fora(B)];
    const [ta, tb] = [encontro(a, da, raio + oa), encontro(b, db, raio + ob)];
    const vao = abre - giro(ta - angulo(A[2]![0], A[2]![2], c)) + giro(tb - angulo(B[2]![0], B[2]![2], c));
    // todas as linhas com a mesma contagem: a da guia (a segunda) decide
    if (k === 1) passos = Math.max(3, Math.ceil(Math.max(vao, 0.1) / 0.16));
    if (vao < 0.02) return null;
    const curva: P3[] = [a];
    for (let n = 0; n <= passos; n++) {
      const f = n / passos;
      const [ang, r] = [ta + vao * f, raio + oa + (ob - oa) * f];
      curva.push([c.x + Math.sin(ang) * r, a[1] + (b[1] - a[1]) * ((n + 1) / (passos + 2)), c.z + Math.cos(ang) * r]);
    }
    curva.push(b);
    curvas.push(curva);
  }
  return curvas;
}

/**
 * Duas ruas que chegam coladas (a entrada e a saída de uma avenida de duas pistas, ou duas ruas em bico): o que sobra
 * entre elas termina num nariz redondo antes do asfalto do cruzamento, sem calçada atravessando a pista.
 */
function nariz(c: Cruzamento, bi: Chegada, bj: Chegada, raio: number, rente = false): P3[][] {
  const [A, B] = [bi.esquerda, bj.direita];
  const meio2: Par = [(A[2]![0] + B[2]![0]) / 2, (A[2]![2] + B[2]![2]) / 2];
  const longe = Math.hypot(meio2[0] - c.x, meio2[1] - c.z) || 1;
  const [ux, uz] = [(c.x - meio2[0]) / longe, (c.z - meio2[1]) / longe];
  // num cruzamento comum a ponta NÃO avança: fecha reta de uma boca à outra, porque logo adiante passa a faixa da rua
  // que cruza. Na rotatória avança um pouco, arredondada, e nunca chega perto do círculo da praça.
  const sobra = Math.hypot(B[2]![0] - A[2]![0], B[2]![2] - A[2]![2]);
  const avanca = raio > 0 ? Math.max(0, Math.min(sobra * 0.5, 1.2, longe - raio - 0.8)) : 0;
  // a calçada de cada lado só vai até onde cabe entre as duas guias: sem isto, com as ruas coladas, a de uma cairia
  // em cima da faixa da outra
  const larguras = Math.hypot(A[7]![0] - A[2]![0], A[7]![2] - A[2]![2]) + Math.hypot(B[7]![0] - B[2]![0], B[7]![2] - B[2]![2]);
  const cabe = Math.min(1, (sobra * 0.96) / (larguras || 1));
  const curvas: P3[][] = [];
  for (let k = 1; k <= 8; k++) {
    const [a, b] = [A[k]!, B[k]!];
    // por dentro da curva, as linhas da calçada (3 em diante) encolhem para junto da guia do próprio lado
    const junto = (p: P3, guia: P3): Par => (k < 3 ? [p[0], p[2]] : [guia[0] + (p[0] - guia[0]) * cabe, guia[2] + (p[2] - guia[2]) * cabe]);
    const [ja, jb] = [junto(a, A[2]!), junto(b, B[2]!)];
    const quanto = avanca * (k <= 2 ? 1 + (2 - k) * 0.25 : Math.max(0.1, 1 - (k - 2) * 0.18));
    const q: Par = [(ja[0] + jb[0]) / 2 + ux * quanto * 2, (ja[1] + jb[1]) / 2 + uz * quanto * 2];
    const curva: P3[] = [];
    for (let n = 0; n <= PASSOS_DA_ESQUINA; n++) {
      const f = n / PASSOS_DA_ESQUINA;
      const [wa, wq, wb] = [(1 - f) * (1 - f), 2 * f * (1 - f), f * f];
      // rente: por dentro, tudo na altura do asfalto (a da beira dele em cada rua), sem guia nem degrau
      const y = rente ? A[1]![1] + (B[1]![1] - A[1]![1]) * f : a[1] + (b[1] - a[1]) * f;
      curva.push(n === 0 ? a : n === PASSOS_DA_ESQUINA ? b : [wa * ja[0] + wq * q[0] + wb * jb[0], y, wa * ja[1] + wq * q[1] + wb * jb[1]]);
    }
    curvas.push(curva);
  }
  return curvas;
}

/**
 * Quanto guia, calçada ou canteiro das esquinas deste cruzamento entra na faixa de alguma rua que chega nele, em
 * metros (0 quando nada entra), e onde. A faixa de cada rua é o asfalto dela prolongado da boca para dentro do
 * cruzamento por até 8 m. Serve para varrer a cidade atrás de canteiro no caminho do carro.
 */
export function invasao(c: Cruzamento): { metros: number; x: number; z: number } {
  const { bs, cantos } = esquinas(c);
  let pior = { metros: 0, x: c.x, z: c.z };
  for (const b of bs) {
    const e = b.braco.estacao;
    // o miolo da pista: o último metro junto à guia não conta (ali encosta o bico de qualquer canteiro)
    const meia = b.braco.g - 1.2;
    const ate = Math.min(8, Math.hypot(e.x - c.x, e.z - c.z) - (c.ilha ?? 0) - 1);
    for (const canto of cantos) {
      // o que ficou rente ao asfalto não atrapalha ninguém
      if (canto.rente) continue;
      // do pé da guia (a segunda linha) para fora
      for (const linha of canto.curvas.slice(1, 7)) {
        for (const p of linha) {
          const [px, pz] = [p[0] - e.x, p[2] - e.z];
          const dentro = -(px * b.dx + pz * b.dz);
          const lado = Math.abs(px * b.dz - pz * b.dx);
          if (dentro < 0.3 || dentro > ate || lado >= meia) continue;
          if (meia - lado > pior.metros) pior = { metros: meia - lado, x: p[0], z: p[2] };
        }
      }
    }
  }
  return pior;
}

/** Os braços em ordem e, para cada um, as oito linhas da esquina até o braço seguinte (da linha 1, a beira do asfalto, à 8). */
/** Entre duas guias a menos disto (m) não cabe ilha: o que sobra fica no nível do asfalto. */
const ILHA_MINIMA = 1.6;

export function esquinas(c: Cruzamento): { redonda: boolean; bs: Chegada[]; cantos: { curvas: P3[][]; redondo: boolean; modo: string; rente?: boolean }[] } {
  // na rotatória as ruas chegam de lado: a ordem em volta é a da posição da boca, não a da direção
  const redonda = c.tipo === 2 && c.raio !== undefined;
  const volta = (b: Chegada) => angulo(b.braco.estacao.x, b.braco.estacao.z, c);
  // (no cruzamento largo, um ponto da rua 10 m adiante da boca: duas pistas lado a lado ficam na ordem certa)
  const adiante = (b: Chegada) => angulo(b.braco.estacao.x + b.dx * 10, b.braco.estacao.z + b.dz * 10, c);
  const bs = c.bracos.map(chegada).sort((p, q) => (redonda ? volta(p) - volta(q) : c.largo ? adiante(p) - adiante(q) : p.rumo - q.rumo));
  const cantos = bs.map((bi, i) => {
    const bj = bs[(i + 1) % bs.length]!;
    // a esquina entre a esquerda deste braço e a direita do seguinte; um braço só dá a volta em si mesmo (rua sem saída)
    const [A, B] = [bi.esquerda, bj.direita];
    let abre = angulo(B[2]![0], B[2]![2], c) - angulo(A[2]![0], A[2]![2], c);
    while (abre <= 0) abre += Math.PI * 2;
    if (redonda) {
      // duas ruas coladas (as bocas se cruzam, e a volta daria o círculo inteiro): nariz
      const coladas = bi !== bj && (abre > Math.PI * 2 - 0.7 || abre < 0.12);
      // duas ruas coladas com menos de um passo entre as guias: ali não há ilha, é asfalto (uma lasca de guia no meio
      // da pista só serve para o carro tropeçar)
      // e ilha divisora só entre a entrada e a saída da MESMA rua: entre duas ruas diferentes que chegam juntas o que
      // sobrava era uma lasca torta de guia no meio do asfalto da praça
      const mesmaRua = bi.braco.nome !== '' && bi.braco.nome === bj.braco.nome;
      // quanto sobra de lado entre as duas guias (não de boca a boca: as bocas podem estar longe uma da outra e a
      // ilha, ainda assim, ser um fio)
      const [ex, ez] = [B[2]![0] - A[2]![0], B[2]![2] - A[2]![2]];
      const deLado = Math.min(Math.abs(ex * bi.dz - ez * bi.dx), Math.abs(ex * bj.dz - ez * bj.dx));
      const fina = deLado < (mesmaRua ? ILHA_MINIMA : 3.2);
      if (coladas) return { curvas: nariz(c, bi, bj, c.raio!, fina), redondo: false, modo: `coladas ${abre.toFixed(2)}`, rente: fina };
      const suave = esquinaRedonda(c, c.raio!, bi, bj, abre);
      const arco = suave ?? esquinaNoCirculo(c, c.raio!, bi, bj, abre);
      if (arco) return { curvas: arco, redondo: true, modo: suave ? 'concordancia' : 'circulo' };
      if (fina) return { curvas: nariz(c, bi, bj, c.raio!, true), redondo: false, modo: `nariz ${abre.toFixed(2)}`, rente: true };
      // o arco não coube mas há esquina de verdade entre as duas ruas: vale a esquina comum, com guia e calçada
    }
    const pontas = [1, 2, 3, 4, 5, 6, 7].map((k) => quina(A[k]!, [bi.dx, bi.dz], B[k]!, [bj.dx, bj.dz]));
    const dobra = pontas.every((q) => q !== null);
    // duas ruas em bico, com as bordas de dentro já cruzadas na boca: nariz
    let entre = bj.rumo - bi.rumo;
    while (entre <= 0) entre += Math.PI * 2;
    const cruzadas = (B[7]![0] - A[7]![0]) * bi.dz - (B[7]![2] - A[7]![2]) * bi.dx < 0.05;
    if (!dobra && bi !== bj && entre < 1 && cruzadas) {
      const fina = Math.hypot(B[2]![0] - A[2]![0], B[2]![2] - A[2]![2]) < ILHA_MINIMA;
      return { curvas: nariz(c, bi, bj, 0, fina), redondo: false, modo: 'nariz', rente: fina };
    }
    // duas ruas quase paralelas: as bordas só se encontram muito adiante, e a esquina viraria um espeto atravessado no
    // cruzamento. Aí o que sobra entre as duas fecha reto, de uma boca à outra.
    const q2 = pontas[1];
    const corda = Math.hypot(B[2]![0] - A[2]![0], B[2]![2] - A[2]![2]);
    if (dobra && bi !== bj && q2 && Math.hypot(q2[0] - (A[2]![0] + B[2]![0]) / 2, q2[1] - (A[2]![2] + B[2]![2]) / 2) > corda * 1.5 + 3) {
      const fina = corda < ILHA_MINIMA;
      return { curvas: nariz(c, bi, bj, 0, fina), redondo: false, modo: 'espeto', rente: fina };
    }
    const curvas: P3[][] = [];
    for (let k = 1; k <= 8; k++) {
      const [a, b] = [A[k]!, B[k]!];
      let q: [number, number];
      if (dobra) q = pontas[Math.min(k, 7) - 1]!;
      else if (bi === bj) {
        const meia = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2;
        q = [(a[0] + b[0]) / 2 - bi.dx * meia * 1.6, (a[2] + b[2]) / 2 - bi.dz * meia * 1.6];
      } else q = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
      const curva: P3[] = [];
      for (let n = 0; n <= PASSOS_DA_ESQUINA; n++) {
        const f = n / PASSOS_DA_ESQUINA;
        const [wa, wq, wb] = [(1 - f) * (1 - f), 2 * f * (1 - f), f * f];
        curva.push(n === 0 ? a : n === PASSOS_DA_ESQUINA ? b : [wa * a[0] + wq * q[0] + wb * b[0], a[1] + (b[1] - a[1]) * f, wa * a[2] + wq * q[1] + wb * b[2]]);
      }
      curvas.push(curva);
    }
    return { curvas, redondo: false, modo: 'quina' };
  });
  return { redonda, bs, cantos };
}

/**
 * O contorno de fora de tudo o que o cruzamento desenha (asfalto, guia e calçada das esquinas), em volta, em (x, z).
 * É o que o terreno usa para saber onde não precisa de chão: dentro dele o cruzamento cobre tudo.
 */
export function contornoDeFora(c: Cruzamento): [number, number][] {
  return esquinas(c).cantos.flatMap((q) => q.curvas[6]!.map((p): [number, number] => [p[0], p[2]]));
}

/** Asfalto do miolo e as esquinas (sarjeta, guia, calçada) de um cruzamento, casados ponto a ponto com as peças de rua. */
export function tecerCruzamento(t: Tecelao, c: Cruzamento): void {
  const { redonda, bs, cantos } = esquinas(c);
  if (bs.length === 0) return;
  // a praça da rotatória é de asfalto se alguma rua que chega for
  const piso = redonda && bs.some((b) => b.braco.piso === 'asfalto') ? 'asfalto' : (bs.find((b) => b.braco.tipo !== 'servico') ?? bs[0]!).braco.piso;
  const maior = bs.reduce((a, b) => (b.braco.piso === piso && (a.braco.piso !== piso || b.braco.g > a.braco.g) ? b : a)).braco;
  const cor = piso === 'asfalto' ? marcaDoMiolo(maior) : undefined;
  const plano = planoDoMeio(c.x, c.z, bs.map((b) => b.esquerda[0]!));
  const meio: P3 = [c.x, plano[0], c.z];
  /** Contorno do asfalto, em volta, para a esquerda; nos pontos de um braço, a rampa com que a rua continua. */
  const contorno: P3[] = [];
  const rampas: (number | null)[] = [];
  /** Onde pintar a seta de sentido dentro da rotatória: o meio de cada arco entre duas ruas. */
  const setas: number[] = [];

  bs.forEach((bi, i) => {
    const bj = bs[(i + 1) % bs.length]!;
    contorno.push(bi.direita[1]!, bi.direita[0]!, bi.esquerda[1]!);
    rampas.push(bi.braco.rampa, bi.braco.rampa, bi.braco.rampa);
    const { curvas, redondo, rente } = cantos[i]!;
    const comGuia = (bi.guiaEsquerda || bj.guiaDireita) && !rente;
    // a esquina veste a calçada do braço mais importante dos dois
    const dono = (bi.guiaEsquerda && bi.braco.g >= bj.braco.g) || !bj.guiaDireita ? bi.braco : bj.braco;
    const nomes: NomeMalha[] = comGuia ? ['sarjeta', 'guia', 'guia', 'guia'] : rente ? [piso, piso, piso, piso, piso, piso] : [piso, 'terra', 'terra', 'terra', 'terra', 'terra'];
    // o metro de cada ponto ao longo do pé da guia: as juntas e a sujeira seguem a curva
    const metros = curvas[1]!.reduce<number[]>((s, p, k, l) => [...s, k ? s[k - 1]! + Math.hypot(p[0] - l[k - 1]![0], p[2] - l[k - 1]![2]) : i * 37], []);
    nomes.forEach((n, k) => {
      if (comGuia) t.fita(n, curvas[k]!, curvas[k + 1]!, undefined, undefined, (q, m) => [metros[m]!, DOBRADO[k + q + 1]!]);
      else t.fita(n, curvas[k]!, curvas[k + 1]!, undefined, n === 'terra' ? [ACOSTAMENTO_DE_TERRA[k + 1]!, ACOSTAMENTO_DE_TERRA[k + 2]!] : n === 'asfalto' ? cor : undefined);
    });
    // entre as duas pistas de uma avenida (duas mãos únicas, cada uma com a beirada estreita do canteiro) a ponta é
    // canteiro: grama até a guia, não cimento
    const beirada = (b: Chegada, esquerdaDeFora: boolean) => b.braco.calcada[(esquerdaDeFora === b.braco.sai ? 1 : -1) > 0 ? 0 : 1];
    const canteiro = comGuia && bi !== bj && bi.braco.maoUnica && bj.braco.maoUnica && bi.braco.sai !== bj.braco.sai && beirada(bi, true) <= 1.2 && beirada(bj, false) <= 1.2;
    if (canteiro) {
      t.fita('canteiro', curvas[4]!, curvas[5]!);
      t.fita('canteiro', curvas[5]!, curvas[6]!);
    } else if (comGuia) {
      // o piso da esquina é de um dono só, assentado no rumo da rua principal
      const chao = pisoDo(dono.tipo, dono.nome, c.x, c.z, Math.imul(c.no + 1, 4099) + i, dono.trecho * 2);
      const de = bs.find((b) => b.braco === dono)!;
      const calcada = Math.max(...dono.calcada);
      const fora = foraDe(dono.g, calcada);
      const fileira = (k: number) => curvas[k]!.map((p) => t.ponto('calcada', p, [(p[0] - c.x) * de.dx + (p[2] - c.z) * de.dz, (p[0] - c.x) * de.dz - (p[2] - c.z) * de.dx], [marcaDoPiso(chao), chao.semente, fora[7]! - fora[k + 1]!]));
      for (const k of [4, 5]) {
        const [a, b] = [fileira(k), fileira(k + 1)];
        const ordem = a.map((_, q) => q);
        t.costurar('calcada', a, ordem, b, ordem);
      }
    }
    const m = curvas[6]![curvas[6]!.length >> 1]!;
    t.fita('saia', curvas[6]!, curvas[7]!, [m[0] - c.x, 0, m[2] - c.z], undefined, (q, k) => [metros[k]!, NA_SAIA * (comGuia ? 1 : 2) + q]);
    if (redondo) setas.push(contorno.length + (curvas[0]!.length >> 1) - 1);
    contorno.push(...curvas[0]!.slice(1, -1));
    for (let k = 2; k < curvas[0]!.length; k++) rampas.push(null);
  });

  // um forro só de desenho, plano e abaixo do ponto mais baixo do cruzamento, do meio ao contorno de fora: onde duas
  // esquinas se atropelam e sobra uma fresta entre as faixas, vê-se o forro escuro e não o vazio
  {
    const fora = cantos.flatMap((q) => q.curvas[6]!);
    const baixo = Math.min(meio[1], ...fora.map((p) => p[1])) - 0.5;
    const fundo = t.ponto('saia', [c.x, baixo, c.z], [0, NA_SAIA]);
    const ids = fora.map((p) => t.ponto('saia', [p[0], baixo, p[2]], [0, NA_SAIA]));
    for (let k = 0; k < ids.length; k++) t.tri('saia', fundo, ids[k]!, ids[(k + 1) % ids.length]!);
  }

  // do meio para a beira em voltas: sai do meio na inclinação do plano e chega em cada braço na inclinação da rua.
  // Sem isso o asfalto teria bicos, e quem atravessa em frente levaria um tranco.
  const centro = t.ponto(piso, meio, undefined, cor);
  const voltas = Array.from({ length: VOLTAS }, (_, v) => contorno.map((p, k) => {
    if (v === VOLTAS - 1) return t.ponto(piso, p, undefined, cor);
    return t.ponto(piso, noRaio(meio, plano, p, rampas[k]!, (v + 1) / VOLTAS), undefined, cor);
  }));
  const n = contorno.length;
  if (redonda && c.ilha !== undefined) {
    // a ilha: guia em volta e grama abaulada por cima, assentada no asfalto da praça
    const ilha = c.ilha;
    const roda = (raio: number, alto: number): P3[] => [...contorno, contorno[0]!].map((p, k) => {
      const longe = Math.hypot(p[0] - c.x, p[2] - c.z) || 1;
      const q = noRaio(meio, plano, p, rampas[k % n]!, Math.min(1, raio / longe));
      return [q[0], q[1] + alto, q[2]];
    });
    const [pe, face, topo, dentro] = [roda(ilha, -0.03), roda(ilha - 0.02, 0.15), roda(ilha - 0.16, 0.16), roda(ilha * 0.55, 0.34)];
    const volta = (d0: number, d1: number) => (q: 0 | 1, k: number): [number, number] => [(k / n) * Math.PI * 2 * ilha, q ? d1 : d0];
    t.fita('guia', pe, face, [0, 1, 0], undefined, volta(0, 0.15));
    t.fita('guia', face, topo, undefined, undefined, volta(0.15, 0.29));
    t.fita('canteiro', topo, dentro);
    const cume = t.ponto('canteiro', [c.x, meio[1] + 0.42, c.z]);
    const ids = dentro.map((p) => t.ponto('canteiro', p));
    for (let k = 0; k + 1 < ids.length; k++) t.tri('canteiro', cume, ids[k]!, ids[k + 1]!);
    // a ilha de cidade do interior: grama, e em parte delas uma roda de pedras pintadas de branco junto à guia. Nada de
    // arbusto de plástico: a árvore, quando há, vem dos dados (uma no meio da ilha que a comporta). Qual ilha ganha
    // pedra sai do número do nó, então é sempre a mesma.
    const sorte = (k: number, n: number) => ((Math.imul(c.no * 7919 + k * 104729 + n * 31 + 17, 2654435761) >>> 0) % 1000) / 1000;
    if (ilha >= 2.2 && sorte(0, 0) < 0.55) {
      const quantas = Math.max(5, Math.round(ilha * 2.2));
      for (let k = 0; k < quantas; k++) {
        const ang = ((k + (sorte(k, 1) - 0.5) * 0.35) / quantas) * Math.PI * 2;
        const longe = ilha - 0.55 - sorte(k, 2) * 0.15;
        const [px, pz] = [c.x + Math.sin(ang) * longe, c.z + Math.cos(ang) * longe];
        // pedra baixa de cinco lados tortos, de 25 a 40 cm, um palmo e meio de altura
        const [raio, alto, giro0] = [0.13 + sorte(k, 3) * 0.08, 0.16 + sorte(k, 4) * 0.1, sorte(k, 5) * 6.28];
        const chao = meio[1] + 0.17;
        const base: number[] = [];
        const cima: number[] = [];
        for (let i = 0; i <= 5; i++) {
          const a = giro0 + (i / 5) * Math.PI * 2;
          const r = raio * (0.8 + sorte(k, 6 + (i % 5)) * 0.4);
          base.push(t.ponto('guia', [px + Math.sin(a) * r, chao, pz + Math.cos(a) * r], [k + i / 12, 0.06]));
          cima.push(t.ponto('guia', [px + Math.sin(a) * r * 0.65, chao + alto, pz + Math.cos(a) * r * 0.65], [k + i / 12, 0.2]));
        }
        const cimo = t.ponto('guia', [px, chao + alto * 1.08, pz], [k + 0.2, 0.24]);
        for (let i = 0; i < 5; i++) {
          const a = giro0 + ((i + 0.5) / 5) * Math.PI * 2;
          const fora: P3 = [Math.sin(a), 0.3, Math.cos(a)];
          t.tri('guia', base[i]!, base[i + 1]!, cima[i]!, fora);
          t.tri('guia', base[i + 1]!, cima[i + 1]!, cima[i]!, fora);
          t.tri('guia', cima[i]!, cima[i + 1]!, cimo, [0, 1, 0]);
        }
      }
    }
    // seta branca de sentido no meio da pista, entre cada duas ruas: roda-se com a ilha à esquerda
    const pista = (ilha + c.raio!) / 2;
    for (const k of setas) {
      const p = contorno[k]!;
      const longe = Math.hypot(p[0] - c.x, p[2] - c.z) || 1;
      const y = noRaio(meio, plano, p, rampas[k]!, Math.min(1, pista / longe))[1] + 0.02;
      const a0 = Math.atan2(p[0] - c.x, p[2] - c.z);
      const em = (ang: number, r: number): P3 => [c.x + Math.sin(a0 + ang) * r, y, c.z + Math.cos(a0 + ang) * r];
      const passo = 0.55 / pista;
      for (let n = -2; n < 1; n++) t.fita('tintaBranca', [em(n * passo, pista - 0.075), em((n + 1) * passo, pista - 0.075)], [em(n * passo, pista + 0.075), em((n + 1) * passo, pista + 0.075)]);
      const ids2 = [em(passo, pista - 0.38), em(passo, pista + 0.38), em(passo + 1.2 / pista, pista)].map((q) => t.ponto('tintaBranca', q));
      t.tri('tintaBranca', ids2[0]!, ids2[1]!, ids2[2]!);
    }
  }
  for (let k = 0; k < n; k++) {
    const q = (k + 1) % n;
    t.tri(piso, centro, voltas[0]![k]!, voltas[0]![q]!);
    for (let v = 0; v + 1 < voltas.length; v++) {
      t.tri(piso, voltas[v]![k]!, voltas[v + 1]![k]!, voltas[v]![q]!);
      t.tri(piso, voltas[v]![q]!, voltas[v + 1]![k]!, voltas[v + 1]![q]!);
    }
  }
}
