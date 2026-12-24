import type { Estilo } from './estilo';
import { MOVEIS } from './moveis';
import type { Feitio, Interno, Pavimento } from './planta';
import { type Lado, type R, LADOS, areaDe, fundura, largura } from './regiao';
import type { Papel, Quarto, Sorte } from './tracado';

/*
 * Os móveis de cada cômodo, encostados na parede como em casa de verdade. Nada tapa porta nem janela, e depois de cada peça se
 * confere que ainda dá para ir de qualquer porta a qualquer outra.
 */

interface Peca {
  tipo: string;
  l?: number;
  f?: number;
  a?: number;
  y?: number;
  tinta?: string;
  /** O que vai em cima ou acima dela, no mesmo lugar. */
  sobre?: Peca[];
}
interface Encosto { lado: Lado; de: number; ate: number; janelas: { de: number; ate: number; base: number; topo: number }[]; portas: { de: number; ate: number }[] }
interface Lugar { p: Pavimento; q: Quarto; r: R; lados: Encosto[] }
interface Pedido {
  onde?: 'canto' | 'meio' | 'longe';
  /** Distância da parede. */
  folga?: number;
  /** Encostos em que não vai. */
  menos?: Lado[];
  so?: Lado[];
  /** Pode ficar debaixo ou na frente da janela. */
  janela?: boolean;
  /** Perto deste ponto. */
  perto?: readonly [number, number];
  solto?: boolean;
}

const GIRO: Record<Lado, 0 | 1 | 2 | 3> = { v0: 0, v1: 2, u0: 1, u1: 3 };
const OPOSTO: Record<Lado, Lado> = { u0: 'u1', u1: 'u0', v0: 'v1', v1: 'v0' };
const medida = (p: Peca) => { const m = MOVEIS[p.tipo]!; return { l: p.l ?? m.l, f: p.f ?? m.f, a: p.a ?? m.a, y: p.y ?? m.y ?? 0, corpo: m.corpo }; };
const cruza = (a: R, b: R, d = 0): boolean => a[0] < b[2] + d && a[2] > b[0] - d && a[1] < b[3] + d && a[3] > b[1] - d;
/** O que a folha da porta varre e o passo de quem entra. */
const DA_PORTA = 0.8;

export interface Posto { u: number; v: number; giro: 0 | 1 | 2 | 3; l: number; f: number; lado: Lado }

class Arrumador {
  constructor(readonly sorte: Sorte, readonly estilo: Estilo) {}

  um<T>(l: readonly T[]): T {
    return l[Math.floor(this.sorte() * l.length)]!;
  }
  chance(x: number): boolean {
    return this.sorte() < x;
  }

  lugares(p: Pavimento): Lugar[] {
    return p.quartos.map((q, i) => {
      const r = p.livres[i]!;
      const lados = LADOS.flatMap((lado): Encosto[] => {
        const eixo = lado[0] as 'u' | 'v';
        const k = LADOS.indexOf(lado);
        const [a, b] = eixo === 'u' ? [r[1], r[3]] : [r[0], r[2]];
        return p.paredes.filter((w) => w.eixo === eixo && Math.abs(w.em - q.r[k]!) < 1e-3 && w.ate > a + 0.1 && w.de < b - 0.1).map((w) => ({
          lado, de: Math.max(a, w.de), ate: Math.min(b, w.ate),
          janelas: w.vaos.filter((v) => (v.base ?? 0) > 0).map((v) => ({ de: v.de, ate: v.ate, base: v.base!, topo: v.topo })),
          portas: w.vaos.filter((v) => !((v.base ?? 0) > 0)).map(({ de, ate }) => ({ de, ate })),
        }));
      });
      return { p, q, r, lados };
    });
  }

  /** O chão que as portas deste andar pedem livre. */
  private varridos(p: Pavimento): R[] {
    return p.paredes.flatMap((w) => w.vaos.filter((v) => !((v.base ?? 0) > 0)).map((v): R => (w.eixo === 'v' ? [v.de - 0.04, w.em - w.g / 2 - DA_PORTA, v.ate + 0.04, w.em + w.g / 2 + DA_PORTA] : [w.em - w.g / 2 - DA_PORTA, v.de - 0.04, w.em + w.g / 2 + DA_PORTA, v.ate + 0.04])));
  }

  /** Cabe aqui sem encostar em nada, e sem fechar caminho? Se couber, já fica. */
  private assentar({ p, r }: Lugar, ret: R, y0: number, y1: number, corpo: string): boolean {
    if (ret[0] < r[0] - 1e-3 || ret[1] < r[1] - 1e-3 || ret[2] > r[2] + 1e-3 || ret[3] > r[3] + 1e-3) return false;
    if (p.ocupado.some((o) => o.y0 < y1 - 0.01 && o.y1 > y0 + 0.01 && cruza(ret, o.r, -0.005))) return false;
    if (corpo !== 'nada' && y0 < 1.9) {
      if (this.varridos(p).some((o) => cruza(ret, o))) return false;
      p.grade.tapar(ret);
      if (p.grade.alcanca(p.pontos).some((sim) => !sim)) {
        p.grade.tapar(ret, -1);
        return false;
      }
    }
    p.ocupado.push({ r: ret, y0, y1 });
    return true;
  }

  private por(s: Lugar, peca: Peca, u: number, v: number, giro: 0 | 1 | 2 | 3): void {
    const { l, f, a, y, corpo } = medida(peca);
    void corpo;
    s.p.moveis.push({ tipo: peca.tipo, x: u, z: -v, giro, l, f, a, y, ...(peca.tinta && { tinta: peca.tinta }) });
  }

  /** Encosta peças lado a lado numa parede. Devolve onde ficou cada uma, ou nulo. */
  encostar(s: Lugar, pecas: readonly Peca[], o: Pedido = {}): Posto[] | null {
    const ms = pecas.map(medida);
    const [L, F] = [ms.reduce((t, m) => t + m.l, 0), Math.max(...ms.map((m) => m.f))];
    const { folga = 0.012 } = o;
    const candidatos: { e: Encosto; s: number; nota: number }[] = [];
    for (const e of s.lados) {
      if (o.menos?.includes(e.lado) || (o.so && !o.so.includes(e.lado))) continue;
      const [a, b] = [e.de + L / 2 + 0.01, e.ate - L / 2 - 0.01];
      if (b < a) continue;
      const passos = Math.max(1, Math.ceil((b - a) / 0.3));
      for (let k = 0; k <= passos; k++) {
        const x = a + ((b - a) * k) / passos;
        const t = passos ? k / passos : 0.5;
        const livre = e.portas.length ? Math.min(...e.portas.map((d) => Math.abs((d.de + d.ate) / 2 - x))) : 3;
        let nota = o.onde === 'canto' ? Math.min(t, 1 - t) * 4 : o.onde === 'meio' ? Math.abs(t - 0.5) * 4 : -Math.min(livre, 3);
        if (o.perto) { const [u, v] = this.centro(s.r, e.lado, x, F, folga); nota += Math.hypot(u - o.perto[0], v - o.perto[1]) * 3; }
        candidatos.push({ e, s: x, nota: nota + this.sorte() * 1.2 });
      }
    }
    candidatos.sort((p, q) => p.nota - q.nota);
    let tentativas = 0;
    for (const { e, s: x } of candidatos) {
      const invertida = this.sorte() < 0.5;
      const ordem = invertida ? [...pecas].reverse() : pecas;
      let em = x - L / 2;
      const postos: (Posto & { peca: Peca })[] = [];
      let barrado = false;
      for (const peca of ordem) {
        const m = medida(peca);
        const [de, ate] = [em, em + m.l];
        em = ate;
        const janela = folga < 0.3 && e.janelas.some((w) => w.de < ate - 0.05 && w.ate > de + 0.05 && w.base < m.y + m.a + 0.03 && w.topo > m.y);
        if (janela && !o.janela) barrado = true;
        if (m.y > 0.05 && e.portas.some((d) => d.de < ate + 0.02 && d.ate > de - 0.02)) barrado = true;
        const [u, v] = this.centro(s.r, e.lado, (de + ate) / 2, m.f, folga);
        postos.push({ u, v, giro: GIRO[e.lado], l: m.l, f: m.f, lado: e.lado, peca });
      }
      if (barrado) continue;
      if (++tentativas > 14) return null;
      const [u, v] = this.centro(s.r, e.lado, x, F, folga);
      const deitado = e.lado[0] === 'v';
      const ret: R = deitado ? [u - L / 2, v - F / 2, u + L / 2, v + F / 2] : [u - F / 2, v - L / 2, u + F / 2, v + L / 2];
      const [y0, y1] = [Math.min(...ms.map((m) => m.y)), Math.max(...ms.map((m) => m.y + m.a))];
      if (!this.assentar(s, ret, y0, y1, ms.some((m) => m.corpo !== 'nada') ? 'baixo' : 'nada')) continue;
      for (const { peca, u: a, v: b, giro, l } of postos) {
        this.por(s, peca, a, b, giro);
        const s0 = deitado ? a : b;
        for (const c of peca.sobre ?? []) {
          const m = medida(c);
          if (m.y > 0.95 && e.janelas.some((w) => w.de < s0 + m.l / 2 && w.ate > s0 - m.l / 2 && w.topo > m.y)) continue;
          const [x1, x2] = this.centro(s.r, e.lado, s0, m.f, folga);
          this.por(s, { ...c, l: Math.min(m.l, Math.max(l, 0.3)) }, m.y < 1 ? a : x1, m.y < 1 ? b : x2, giro);
          if (m.y >= 1) p_ocupar(s, e.lado, s0, m);
        }
      }
      return postos;
    }
    return null;
  }

  private centro(r: R, lado: Lado, s: number, f: number, folga: number): [number, number] {
    const d = f / 2 + folga;
    return lado === 'v0' ? [s, r[1] + d] : lado === 'v1' ? [s, r[3] - d] : lado === 'u0' ? [r[0] + d, s] : [r[2] - d, s];
  }

  /** Uma peça solta no cômodo, com o meio aqui. */
  soltar(s: Lugar, peca: Peca, u: number, v: number, giro: 0 | 1 | 2 | 3): boolean {
    const { l, f, a, y, corpo } = medida(peca);
    const [hu, hv] = giro % 2 ? [f / 2, l / 2] : [l / 2, f / 2];
    const ret: R = [u - hu, v - hv, u + hu, v + hv];
    if (!this.assentar(s, ret, corpo === 'nada' && y < 0.1 ? -0.02 : y, y + a, corpo)) return false;
    this.por(s, peca, u, v, giro);
    return true;
  }

  /** Mesa com cadeiras em volta, onde couber. */
  mesa(s: Lugar, tipo: string, l: number, f: number, tinta: string): boolean {
    const { r } = s;
    const [cu, cv] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
    const lugares = [[cu, cv], [cu, cv + 0.6], [cu, cv - 0.6], [cu + 0.7, cv], [cu - 0.7, cv], [r[0] + 1.1, r[1] + 1.3], [r[2] - 1.1, r[3] - 1.3], [r[0] + 1.1, r[3] - 1.3], [r[2] - 1.1, r[1] + 1.3]] as const;
    for (const [u, v] of lugares) for (const giro of this.chance(0.5) ? [0, 1] as const : [1, 0] as const) {
      if (!this.soltar(s, { tipo, l, f, tinta }, u, v, giro)) continue;
      // a de jantar já vem com as cadeiras dela
      if (tipo === 'mesaJantar') return true;
      const [d, k] = [f / 2 + 0.23, Math.max(0.23, l / 4)];
      // onde não couber cadeira, a mesa fica sem ela
      for (const [a, b, g] of giro ? [[-d, k, 1], [-d, -k, 1], [d, k, 3], [d, -k, 3]] as const : [[k, -d, 0], [-k, -d, 0], [k, d, 2], [-k, d, 2]] as const) this.soltar(s, { tipo: 'cadeira', tinta }, u + a, v + b, g);
      return true;
    }
    return false;
  }

  cortinas(s: Lugar, tinta: string): void {
    for (const e of s.lados) for (const w of e.janelas) {
      if (w.ate - w.de < 0.7 || w.base > 1.4) continue;
      const m = (w.de + w.ate) / 2;
      const l = Math.min(w.ate - w.de + 0.5, 2 * Math.min(m - e.de, e.ate - m) - 0.04);
      const alto = Math.min(s.p.pe - 0.1, w.topo + 0.2);
      const [u, v] = this.centro(s.r, e.lado, m, 0.1, 0.02);
      const deitado = e.lado[0] === 'v';
      const ret: R = deitado ? [u - l / 2, v - 0.05, u + l / 2, v + 0.05] : [u - 0.05, v - l / 2, u + 0.05, v + l / 2];
      if (l < 0.6 || !this.assentar(s, ret, 0.3, alto, 'nada')) continue;
      s.p.moveis.push({ tipo: 'cortina', x: u, z: -v, giro: GIRO[e.lado], l, a: alto, tinta });
    }
  }

  luz(s: Lugar): void {
    const [u, v] = [(s.r[0] + s.r[2]) / 2, (s.r[1] + s.r[3]) / 2];
    if (this.estilo.classe < 2 && s.p.pe > 2.5 && Math.min(largura(s.r), fundura(s.r)) > 2.3 && this.chance(0.45)) this.soltar(s, { tipo: 'ventilador', y: s.p.pe - 0.36 }, u, v, 0);
    else if (this.estilo.classe === 0 && this.chance(0.7)) this.soltar(s, { tipo: 'lampadaNua', y: s.p.pe - 0.5 }, u, v, 0);
  }
}

function p_ocupar(s: Lugar, lado: Lado, em: number, m: ReturnType<typeof medida>): void {
  const { r } = s;
  const d = m.f + 0.012;
  const ret: R = lado === 'v0' ? [em - m.l / 2, r[1], em + m.l / 2, r[1] + d] : lado === 'v1' ? [em - m.l / 2, r[3] - d, em + m.l / 2, r[3]] : lado === 'u0' ? [r[0], em - m.l / 2, r[0] + d, em + m.l / 2] : [r[2] - d, em - m.l / 2, r[2], em + m.l / 2];
  s.p.ocupado.push({ r: ret, y0: m.y, y1: m.y + m.a });
}

type Receita = (a: Arrumador, s: Lugar, todos: readonly Lugar[]) => void;

const compridas = (s: Lugar) => Math.max(0, ...s.lados.map((e) => e.ate - e.de));

const sala: Receita = (a, s, todos) => {
  const { estilo: { classe, velha } } = a;
  const { r } = s;
  const area = areaDe(r);
  const apertado = Math.min(largura(r), fundura(r)) < 2.3;
  // a TV de um lado e o sofá do outro, de frente para ela
  const tv: Peca = classe === 0 && a.chance(0.6) ? { tipo: 'tvDeTubo', tinta: 'movel' } : classe === 2 && a.chance(0.6) ? { tipo: 'painelTv', l: 1.8 } : { tipo: 'rack', l: apertado ? 1.1 : 1.5, tinta: 'movel' };
  const posta = a.encostar(s, [tv], { onde: 'meio' });
  const olho = posta?.[0];
  if (olho) {
    const ate = OPOSTO[olho.lado];
    const vao = olho.lado[0] === 'u' ? largura(r) : fundura(r);
    const l = area > 12 ? 2 : 1.6;
    // de frente, na parede do outro lado; na sala comprida, solto a três metros da TV
    const frente = [olho.u, olho.v] as [number, number];
    frente[olho.lado[0] === 'u' ? 0 : 1] += (olho.lado.endsWith('0') ? 1 : -1) * Math.min(3, vao - 0.7);
    const solto = vao > 4.6 && a.soltar(s, { tipo: 'sofa', l, tinta: 'sofa' }, frente[0], frente[1], GIRO[ate]);
    const sofa = solto || a.encostar(s, [{ tipo: 'sofa', l, tinta: 'sofa' }], { so: [ate], janela: true, perto: frente }) || a.encostar(s, [{ tipo: 'sofa', l: 1.5, tinta: 'sofa' }], { janela: true, menos: [olho.lado], onde: 'canto' });
    if (sofa && vao > 3 && !apertado) {
      const d = Math.min(1.75, vao / 2);
      const meio = [olho.u, olho.v] as [number, number];
      meio[olho.lado[0] === 'u' ? 0 : 1] += (olho.lado.endsWith('0') ? 1 : -1) * d;
      if (a.chance(0.75)) a.soltar(s, { tipo: 'tapete', l: 1.8, f: 1.2, tinta: 'pano' }, meio[0], meio[1], GIRO[olho.lado]);
      if (a.chance(0.6)) a.soltar(s, { tipo: 'mesinha', tinta: 'movel' }, meio[0], meio[1], GIRO[olho.lado]);
    }
  } else a.encostar(s, [{ tipo: 'sofa', l: 1.5, tinta: 'sofa' }], { janela: true, onde: 'canto' });
  if (area > 11 && a.chance(0.5)) a.encostar(s, [{ tipo: 'poltrona', tinta: 'sofa' }], { onde: 'canto', janela: true });
  const cozinha = todos.find((o) => o.q.papel === 'cozinha');
  if (area > 13 && (!cozinha || areaDe(cozinha.r) < 9 || area > 24)) a.mesa(s, 'mesa', area > 24 ? 1.7 : 1.2, area > 24 ? 0.9 : 0.75, 'movel');
  // a sala grande demais para um sofá só
  if (area > 24) {
    a.encostar(s, [{ tipo: 'comoda', tinta: 'movel' }], { onde: 'meio' });
    a.encostar(s, [{ tipo: 'poltrona', tinta: 'sofa' }, { tipo: 'planta' }], { janela: true });
    a.encostar(s, [{ tipo: 'quadro', l: 0.9, a: 0.6 }], { onde: 'meio' });
  }
  if (area > 38) {
    a.encostar(s, [{ tipo: 'estante', tinta: 'movel' }, { tipo: 'estante', tinta: 'movel' }], { onde: 'meio' });
    a.encostar(s, [{ tipo: 'sofa', l: 2, tinta: 'sofa' }], { janela: true, onde: 'meio' });
    a.encostar(s, [{ tipo: 'escrivaninha', l: 1, tinta: 'movel' }], { janela: true, onde: 'canto' });
  }
  // sem cozinha separada, ela é aqui mesmo
  if (!cozinha) cozinhar(a, s);
  if (a.chance(classe === 2 ? 0.1 : 0.4)) a.encostar(s, [{ tipo: 'redeEsticada', l: Math.min(2.6, compridas(s) - 0.2), a: Math.min(1.7, s.p.pe - 0.5), tinta: 'pano' }], { folga: 0.25, janela: true });
  if (a.chance(0.5)) a.encostar(s, [{ tipo: 'estante', tinta: 'movel' }], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'quadro', l: 0.5 + a.sorte() * 0.5, a: 0.4 + a.sorte() * 0.2 }], { onde: 'meio' });
  if (velha || classe === 0) a.encostar(s, [{ tipo: 'oratorio' }]);
  if (a.chance(0.6)) a.encostar(s, [{ tipo: 'planta' }], { onde: 'canto', janela: true });
  if (classe === 2 && a.chance(0.6)) a.encostar(s, [{ tipo: 'arCondicionado' }], { onde: 'meio' });
  a.cortinas(s, 'pano');
  a.luz(s);
};

function cozinhar(a: Arrumador, s: Lugar): void {
  const { estilo: { classe, velha } } = a;
  const max = compridas(s);
  const l = Math.min(1.8, Math.max(1, max - 1.6));
  const pia: Peca = { tipo: 'balcao', l, tinta: 'armario', sobre: [{ tipo: 'cuba' }, { tipo: 'aereo', l: Math.max(0.6, l - 0.2), tinta: 'armario' }] };
  const fogao: Peca = classe === 2 ? { tipo: 'balcao', l: 0.8, tinta: 'armario', sobre: [{ tipo: 'cooktop' }, { tipo: 'coifa' }] } : { tipo: 'fogao' };
  const geladeira: Peca = { tipo: 'geladeira' };
  const junta = a.encostar(s, [geladeira, pia, fogao], { onde: 'canto', janela: false }) ?? a.encostar(s, [pia, fogao], { onde: 'canto', janela: true }) ?? a.encostar(s, [{ ...pia, l: 1 }, fogao], { janela: true });
  if (!junta) {
    a.encostar(s, [{ ...pia, l: 1 }], { janela: true });
    a.encostar(s, [fogao], { janela: true });
  }
  if (!junta || junta.length < 3) a.encostar(s, [geladeira], { onde: 'canto' }) ?? a.encostar(s, [{ tipo: 'geladeira', l: 0.6, f: 0.62 }], { janela: true });
  // o filtro de barro em cima da pia, ou numa mesinha só dele
  const balcao = junta?.find((p) => p.l === l);
  if (classe < 2 || velha) {
    if (balcao && l > 1.5) {
      const d = l / 2 - 0.18;
      const deitado = balcao.lado[0] === 'v';
      s.p.moveis.push({ tipo: 'filtro', x: balcao.u + (deitado ? d : 0), z: -(balcao.v + (deitado ? 0 : d)), giro: balcao.giro });
    } else a.encostar(s, [{ tipo: 'mesinhaDoFiltro', tinta: 'movel', sobre: [{ tipo: 'filtro', y: 0.9 }] }], { janela: true });
  }
  if (classe === 0) a.encostar(s, [{ tipo: 'botijao' }], { onde: 'canto', janela: true });
}

const cozinha: Receita = (a, s) => {
  cozinhar(a, s);
  if (areaDe(s.r) > 7.5) a.mesa(s, a.estilo.classe === 2 ? 'mesaJantar' : 'mesa', areaDe(s.r) > 11 ? 1.4 : 1.1, 0.75, 'movel');
  else if (areaDe(s.r) > 5) a.encostar(s, [{ tipo: 'mesa', l: 0.9, f: 0.6, tinta: 'movel' }], { janela: true });
  if (a.chance(0.6)) a.encostar(s, [{ tipo: 'armario', l: areaDe(s.r) > 9 ? 1.2 : 0.8, tinta: 'armario' }], { onde: 'canto' });
  if (a.chance(0.5)) a.encostar(s, [{ tipo: 'quadro', l: 0.35, a: 0.45 }]);
  if (a.estilo.classe === 0) a.luz(s);
};

const quarto: Receita = (a, s, todos) => {
  const { estilo: { classe } } = a;
  const primeiro = todos.filter((o) => o.q.papel === 'quarto').sort((p, q) => areaDe(q.r) - areaDe(p.r))[0] === s;
  const grande = Math.min(largura(s.r), fundura(s.r)) > 2.45 && areaDe(s.r) > 7.4;
  const casal = grande && (primeiro || a.chance(0.35));
  const criado: Peca = { tipo: 'criado', tinta: 'movel' };
  const cama: Peca = casal ? { tipo: classe === 2 && areaDe(s.r) > 10 ? 'camaCasal' : 'cama', tinta: 'movel' } : { tipo: 'camaSolteiro', tinta: 'movel' };
  const posta = (casal ? a.encostar(s, [criado, cama, criado], { onde: 'meio', janela: true }) ?? a.encostar(s, [cama, criado], { onde: 'canto', janela: true }) : null) ?? a.encostar(s, [cama], { onde: 'canto', janela: true }) ?? a.encostar(s, [{ tipo: 'camaSolteiro', l: 0.8, f: 1.88, tinta: 'movel' }], { onde: 'canto', janela: true });
  if (!casal && grande && a.chance(0.4)) a.encostar(s, [{ tipo: 'camaSolteiro', tinta: 'movel' }], { onde: 'canto', janela: true });
  for (const l of [2, 1.6, 1.2, 0.9]) if (l < compridas(s) && a.encostar(s, [{ tipo: 'guardaRoupa', l, a: Math.min(2.2, s.p.pe - 0.15), f: 0.55, tinta: 'movel' }], { onde: 'canto' })) break;
  if (a.chance(0.5)) a.encostar(s, [{ tipo: 'comoda', tinta: 'movel' }], { onde: 'canto' });
  if (!casal && a.chance(0.6)) a.encostar(s, [{ tipo: 'escrivaninha', l: 1, tinta: 'movel' }], { janela: true });
  if (posta && a.chance(0.6)) a.encostar(s, [{ tipo: 'quadro', l: 0.6, a: 0.4 }], { onde: 'meio' });
  a.cortinas(s, 'pano');
  a.luz(s);
};

const banheiro: Receita = (a, s, todos) => {
  const { estilo: { classe, velha } } = a;
  const { r } = s;
  const largo = Math.min(largura(r), fundura(r));
  // o chuveiro no canto mais fundo, com box ou só com o cano na parede
  const box = !velha && classe > 0;
  const emCasa = todos.some((o) => o.q.papel === 'quarto' || o.q.papel === 'sala');
  const chuva = emCasa ? a.encostar(s, [{ tipo: 'chuveiro' }], { onde: 'canto' }) : null;
  if (box && chuva) {
    const c = chuva[0]!;
    // o box fecha a ponta do banheiro inteira
    const emU = largura(r) > fundura(r);
    const ponta: Lado = emU ? (c.u > (r[0] + r[2]) / 2 ? 'u1' : 'u0') : c.v > (r[1] + r[3]) / 2 ? 'v1' : 'v0';
    a.encostar(s, [{ tipo: 'box', l: Math.min(largo - 0.03, 1.8), f: 0.85 }], { so: [ponta], janela: true });
  }
  a.encostar(s, [{ tipo: 'vasoSanitario' }], { janela: true });
  const espelho: Peca = { tipo: 'espelho', l: 0.5, a: 0.7 };
  a.encostar(s, [{ tipo: 'bancada', l: largo > 1.6 ? 0.8 : 0.6, f: 0.42, sobre: [espelho] }], { janela: false }) ?? a.encostar(s, [{ tipo: 'bancada', l: 0.5, f: 0.36, sobre: [espelho] }], { janela: true });
  a.encostar(s, [{ tipo: 'toalheiro' }]);
};

const lavanderia: Receita = (a, s) => {
  a.encostar(s, [{ tipo: 'tanque' }, { tipo: 'lavadora' }], { onde: 'canto', janela: true }) ?? a.encostar(s, [{ tipo: 'tanque' }], { janela: true });
  a.encostar(s, [{ tipo: 'varalDeChao' }], { janela: true });
  a.encostar(s, [{ tipo: 'vassoura' }], { onde: 'canto', janela: true });
  if (a.chance(0.6)) a.encostar(s, [{ tipo: 'aereo', l: 0.8, tinta: 'armario' }]);
};

const despensa: Receita = (a, s) => {
  a.encostar(s, [{ tipo: 'estante', tinta: 'movel' }], { onde: 'canto' });
  if (a.chance(0.7)) a.encostar(s, [{ tipo: 'caixas', l: 0.8, f: 0.5, a: 0.9 }], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'vassoura' }], { onde: 'canto', janela: true });
};

const escritorio: Receita = (a, s, todos) => {
  if (todos.some((o) => o.q.papel === 'quarto' || o.q.papel === 'sala')) {
    a.encostar(s, [{ tipo: 'escrivaninha', tinta: 'movel' }], { onde: 'meio', janela: true });
    for (let k = 0; k < 2; k++) a.encostar(s, [{ tipo: 'estante', tinta: 'movel' }], { onde: 'canto' });
    a.encostar(s, [{ tipo: 'poltrona', tinta: 'sofa' }], { onde: 'canto', janela: true });
    a.encostar(s, [{ tipo: 'quadro', l: 0.7, a: 0.5 }], { onde: 'meio' });
    a.cortinas(s, 'pano');
    return a.luz(s);
  }
  const n = Math.min(5, Math.max(1, Math.floor(areaDe(s.r) / 7)));
  for (let k = 0; k < n; k++) {
    // de costas para a parede, com a cadeira no meio
    const m = a.encostar(s, [{ tipo: 'mesaDeEscritorio', tinta: 'movel' }], { folga: 0.72, janela: true }) ?? a.encostar(s, [{ tipo: 'mesaDeEscritorio', l: 1.1, f: 0.6, tinta: 'movel' }], { janela: true });
    if (!m) break;
    const { u, v, lado } = m[0]!;
    const d = 0.55;
    a.soltar(s, { tipo: 'cadeira', tinta: 'ferro' }, u + (lado === 'u0' ? -d : lado === 'u1' ? d : 0), v + (lado === 'v0' ? -d : lado === 'v1' ? d : 0), GIRO[lado]);
  }
  a.encostar(s, [{ tipo: 'arquivo' }, { tipo: 'arquivo' }], { onde: 'canto' }) ?? a.encostar(s, [{ tipo: 'arquivo' }], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'estante', tinta: 'movel' }], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'quadro', l: 0.8, a: 0.5 }], { onde: 'meio' });
  a.encostar(s, [{ tipo: 'planta' }], { onde: 'canto', janela: true });
};

const estoque: Receita = (a, s) => {
  const n = Math.min(6, Math.floor(areaDe(s.r) / 2.4));
  for (let k = 0; k < n; k++) a.encostar(s, [k % 2 ? { tipo: 'gondola', l: 1.2, a: 1.9, tinta: 'movel' } : { tipo: 'caixas', a: 0.8 + a.sorte() * 0.7 }], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'vassoura' }], { onde: 'canto', janela: true });
};

const passagem: Receita = (a, s) => {
  if (a.chance(0.7)) a.encostar(s, [{ tipo: 'quadro', l: 0.45, a: 0.55 }]);
  if (Math.min(largura(s.r), fundura(s.r)) > 1.5 && a.chance(0.7)) a.encostar(s, [{ tipo: 'planta' }], { onde: 'canto', janela: true });
};

/** O que há no salão da frente, por ramo. */
interface Loja { parede: Peca[]; /** Quantas voltas a lista de parede dá. */ voltas?: number; ilhas?: boolean; /** Uma a cada tantos metros quadrados. */ mesas?: number; mais?: Peca[]; espera?: boolean; atras?: Peca; /** O que fica à mostra no meio do salão. */ meio?: Peca[]; /** O da parede pode ficar na frente do vidro. */ vidro?: boolean }
const gondola: Peca = { tipo: 'gondola' };
const bebidas: Peca = { tipo: 'geladeiraDeBebida' };
const LOJAS: Record<string, Loja> = {
  mercado: { parede: [gondola, gondola, bebidas], ilhas: true },
  mercearia: { parede: [gondola, bebidas, gondola], ilhas: true },
  conveniencia: { parede: [bebidas, gondola, gondola], ilhas: true },
  farmacia: { parede: [gondola], ilhas: true, atras: { tipo: 'gondola', a: 2.1 } },
  papelaria: { parede: [gondola], ilhas: true },
  petshop: { parede: [gondola], ilhas: true, mais: [{ tipo: 'cimento', l: 0.9 }] },
  agropecuaria: { parede: [gondola], ilhas: true, mais: [{ tipo: 'cimento' }, { tipo: 'cimento' }] },
  materiais: { parede: [gondola], ilhas: true, mais: [{ tipo: 'cimento' }, { tipo: 'tijolos' }, { tipo: 'cimento' }] },
  padaria: { parede: [bebidas, gondola, gondola], voltas: 1, mesas: 14, atras: { tipo: 'gondola', a: 2 } },
  restaurante: { parede: [bebidas, { tipo: 'quadro', l: 0.9, a: 0.6 }], voltas: 1, mesas: 5.5 },
  lanchonete: { parede: [bebidas, bebidas, { tipo: 'quadro', l: 0.9, a: 0.6 }], voltas: 1, mesas: 6 },
  bar: { parede: [bebidas, bebidas, { tipo: 'quadro', l: 0.9, a: 0.6 }], voltas: 1, mesas: 7, atras: { tipo: 'gondola', a: 2 } },
  roupa: { parede: [{ tipo: 'arara' }, { tipo: 'arara', l: 1.1 }, { tipo: 'espelho', y: 0.3, a: 1.6, l: 0.7 }], mais: [{ tipo: 'poltrona', tinta: 'sofa' }], meio: [{ tipo: 'arara' }, { tipo: 'arara', l: 1.1 }] },
  moveis: { parede: [{ tipo: 'sofa', tinta: 'sofa' }, { tipo: 'guardaRoupa', l: 1.6, tinta: 'movel' }, { tipo: 'cama', tinta: 'movel' }, { tipo: 'comoda', tinta: 'movel' }, { tipo: 'rack', tinta: 'movel' }, { tipo: 'poltrona', tinta: 'sofa' }], vidro: true, meio: [{ tipo: 'sofa', tinta: 'sofa' }, { tipo: 'mesaJantar', tinta: 'movel' }, { tipo: 'cama', tinta: 'movel' }, { tipo: 'rack', tinta: 'movel' }] },
  celulares: { parede: [{ tipo: 'estante', tinta: 'movel' }], atras: { tipo: 'estante', tinta: 'movel' }, espera: true, meio: [{ tipo: 'balcaoDeLoja', l: 1.3, tinta: 'armario' }] },
  otica: { parede: [{ tipo: 'estante', tinta: 'movel' }, { tipo: 'espelho', l: 0.6 }], espera: true },
  salao: { parede: [{ tipo: 'espelho', l: 0.9, a: 1.1, y: 0.9 }], espera: true },
  loterica: { parede: [{ tipo: 'quadro', l: 1, a: 0.7 }], espera: true },
  banco: { parede: [{ tipo: 'quadro', l: 1.2, a: 0.7 }], espera: true },
  recepcao: { parede: [{ tipo: 'quadro', l: 1, a: 0.6 }], espera: true },
  escritorio: { parede: [], espera: true },
  clinica: { parede: [{ tipo: 'quadro', l: 0.6, a: 0.8 }], espera: true },
  hospital: { parede: [{ tipo: 'quadro', l: 0.6, a: 0.8 }], espera: true },
  hotel: { parede: [{ tipo: 'sofa', tinta: 'sofa' }, { tipo: 'poltrona', tinta: 'sofa' }], espera: true },
  concessionaria: { parede: [], espera: true },
  academia: { parede: [{ tipo: 'espelho', l: 1.6, a: 1.7, y: 0.4 }, { tipo: 'espelho', l: 1.6, a: 1.7, y: 0.4 }], espera: true },
  escola: { parede: [{ tipo: 'estante', tinta: 'movel' }, { tipo: 'quadro', l: 1.8, a: 1 }], mesas: 5 },
};

const loja = (ramo: string): Receita => (a, s) => {
  const o = LOJAS[ramo] ?? LOJAS.conveniencia!;
  const { r } = s;
  // o balcão no fundo, com quem atende atrás dele
  const l = Math.min(2.4, Math.max(1.3, largura(r) * 0.45));
  const balcao = a.encostar(s, [{ tipo: 'balcaoDeLoja', l, tinta: 'armario' }], { so: ['v1'], folga: 1.05, janela: true, onde: 'canto' }) ?? a.encostar(s, [{ tipo: 'balcaoDeLoja', l: 1.3, tinta: 'armario' }], { menos: ['v0'], folga: 0.95, janela: true, perto: [(r[0] + r[2]) / 2, r[3]] }) ?? a.encostar(s, [{ tipo: 'balcaoDeLoja', l: 1.2, f: 0.5, tinta: 'armario' }], { janela: true });
  if (o.atras && balcao) a.encostar(s, [{ ...o.atras, l: 1.1, f: 0.3 }], { so: [balcao[0]!.lado], perto: [balcao[0]!.u, balcao[0]!.v] });
  if (ramo === 'salao') {
    for (let k = 0; k < Math.min(4, Math.floor(compridas(s) / 1.5)); k++) {
      const m = a.encostar(s, [{ tipo: 'cadeiraDeSalao' }], { folga: 0.55, menos: ['v0'], janela: true });
      if (m) a.encostar(s, [{ tipo: 'espelho', l: 0.8, a: 1.1, y: 0.8 }], { so: [m[0]!.lado], perto: [m[0]!.u, m[0]!.v] });
    }
  }
  const n = Math.min(o.voltas ? o.voltas * o.parede.length : 10, Math.round(((largura(r) + fundura(r)) * 2) / 2.2));
  if (o.parede.length) for (let k = 0; k < n; k++) a.encostar(s, [o.parede[k % o.parede.length]!], { menos: ['v0'], janela: !!o.vidro });
  if (o.meio) {
    let k = 0;
    for (let v = r[1] + 2.1; v < r[3] - 2; v += 2.3) for (let u = r[0] + 1.9; u < r[2] - 1.7; u += 2.6) a.soltar(s, o.meio[k++ % o.meio.length]!, u, v, 0);
  }
  if (o.ilhas) {
    // as gôndolas do meio correm da porta para o fundo
    const [w, q] = [largura(r) - 1.2, fundura(r) - 2.6];
    const colunas = Math.floor((w - 0.9) / 1.9);
    const passo = (largura(r)) / (colunas + 1);
    for (let c = 0; c < colunas; c++) for (let v = r[1] + 1.9; v + 0.8 < r[1] + 0.8 + q; v += 1.62) a.soltar(s, { tipo: 'ilha' }, r[0] + passo * (c + 1), v, 1);
  }
  for (let k = 0; o.mesas && k < Math.min(14, areaDe(r) / o.mesas); k++) {
    const [u, v] = [r[0] + 1 + a.sorte() * Math.max(0, largura(r) - 2), r[1] + 1.2 + a.sorte() * Math.max(0, fundura(r) - 2.4)];
    for (const [du, dv] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.9], [0, -0.9]] as const) {
      if (!a.soltar(s, { tipo: ramo === 'escola' ? 'escrivaninha' : 'mesaJantar', l: 0.8, f: 0.7, tinta: 'movel' }, u + du, v + dv, 0)) continue;
      break;
    }
  }
  if (o.espera) {
    a.encostar(s, [{ tipo: 'espera' }], { janela: false }) ?? a.encostar(s, [{ tipo: 'espera' }], { janela: true });
    if (ramo === 'escritorio' || ramo === 'banco' || ramo === 'recepcao') escritorio(a, s, []);
  }
  for (const p of o.mais ?? []) a.encostar(s, [p], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'planta' }], { onde: 'canto', janela: true });
  a.encostar(s, [{ tipo: 'quadro', l: 0.7, a: 0.5 }]);
};

const galpao = (ramo: string): Receita => (a, s) => {
  const area = areaDe(s.r);
  if (ramo === 'oficina' || ramo === 'borracharia') {
    for (let k = 0; k < Math.min(3, area / 25 + 1); k++) a.encostar(s, [{ tipo: 'bancadaDeOficina' }], { menos: ['v0'] });
    for (let k = 0; k < (ramo === 'borracharia' ? 6 : 2); k++) a.encostar(s, [{ tipo: 'pneus' }], { onde: 'canto' });
    a.encostar(s, [{ tipo: 'geladeira' }], { onde: 'canto' });
  } else if (ramo === 'garagem' || ramo === 'estacionamento' || ramo === 'lavacar') {
    a.encostar(s, [{ tipo: 'caixas' }], { onde: 'canto' });
    a.encostar(s, [{ tipo: 'pneus' }], { onde: 'canto' });
  } else if (ramo !== 'vago') {
    for (let k = 0; k < Math.min(10, area / 14 + 2); k++) a.encostar(s, [k % 3 === 2 ? { tipo: 'gondola', a: 2, tinta: 'movel' } : { tipo: 'caixas', a: 0.8 + a.sorte() * 0.8 }], { menos: k < 6 ? ['v0'] : [], onde: k % 2 ? 'canto' : 'longe' });
    a.encostar(s, [{ tipo: 'bancadaDeOficina', l: 1.8 }]);
  } else a.encostar(s, [{ tipo: 'caixas' }], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'vassoura' }], { onde: 'canto', janela: true });
};

const nave: Receita = (a, s) => {
  const { r } = s;
  const [cu, w] = [(r[0] + r[2]) / 2, largura(r)];
  a.soltar(s, { tipo: 'altar', l: Math.min(2, w - 2) }, cu, r[3] - 1.5, 2);
  a.encostar(s, [{ tipo: 'cruz' }], { so: ['v1'], onde: 'meio' });
  // duas fileiras de bancos com o corredor no meio
  const l = Math.min(3.4, (w - 1.3) / 2 - 0.45);
  if (l < 0.9) return;
  for (let v = r[1] + 2.2; v < r[3] - 3.4; v += 1.05) for (const lado of [-1, 1]) a.soltar(s, { tipo: 'bancoDeIgreja', l, tinta: 'cedro' }, cu + lado * (0.65 + l / 2), v, 0);
};

/** Os bancos de um dos lados, quando a torre deixa a nave em três pedaços. */
function bancos(a: Arrumador, s: Lugar): void {
  const { r } = s;
  const l = Math.min(3.2, largura(r) - 0.6);
  if (l > 0.9) for (let v = r[1] + 1; v < r[3] - 3; v += 1.05) a.soltar(s, { tipo: 'bancoDeIgreja', l, tinta: 'cedro' }, (r[0] + r[2]) / 2, v, 0);
}

const canteiro: Receita = (a, s) => {
  const area = areaDe(s.r);
  const n = Math.min(5, 1 + Math.floor(area / 7));
  for (let k = 0; k < n; k++) a.encostar(s, [a.um<Peca>([{ tipo: 'cimento' }, { tipo: 'tijolos' }, { tipo: 'caixas', a: 0.8 }, { tipo: 'cavalete', l: 1.4 }])], { onde: 'canto' });
  a.encostar(s, [{ tipo: 'vassoura' }], { onde: 'canto', janela: true });
  if (area > 8) a.luz(s);
};

const hall: Receita = (a, s) => {
  a.encostar(s, [{ tipo: 'correioDoPredio' }], { menos: ['v1', 'v0'] });
  if (areaDe(s.r) > 9) a.encostar(s, [{ tipo: 'sofa', l: 1.6, tinta: 'sofa' }], { menos: ['v1'], janela: true });
  if (areaDe(s.r) > 14) a.encostar(s, [{ tipo: 'poltrona', tinta: 'sofa' }], { menos: ['v1'], janela: true });
  if (areaDe(s.r) > 16) a.encostar(s, [{ tipo: 'balcaoDeLoja', l: 1.5, tinta: 'armario' }], { menos: ['v0', 'v1'], folga: 0.9, janela: true });
  a.encostar(s, [{ tipo: 'planta' }], { onde: 'canto', janela: true });
  a.encostar(s, [{ tipo: 'planta', a: 0.8 }], { onde: 'canto', janela: true });
  a.encostar(s, [{ tipo: 'quadro', l: 0.9, a: 0.6 }], { menos: ['v1'] });
};

const RECEITAS: Partial<Record<Papel, Receita>> = { sala, cozinha, quarto, banheiro, lavanderia, despensa, escritorio, estoque, corredor: passagem, patamar: passagem, nave, obra: canteiro, hall };

/** Põe os móveis nos andares e devolve onde fica quem mora ou trabalha ali. */
export function mobiliar(pavimentos: readonly Pavimento[], o: { sorte: Sorte; estilo: Estilo; feitio: Feitio; ramo: string; porta: readonly [number, number] | null }): Interno['gente'] {
  const a = new Arrumador(o.sorte, o.estilo);
  let quem: Interno['gente'] = null;
  for (const p of pavimentos) {
    const lugares = a.lugares(p);
    // na parede do fundo do hall e do corredor vão o elevador e as portas dos vizinhos
    for (const s of lugares) if (s.q.papel === 'hall' || (o.feitio === 'apartamento' && s.q.papel === 'corredor')) p.ocupado.push({ r: [s.r[0], s.r[3] - 1.1, s.r[2], s.r[3]], y0: 0, y1: 2.5 });
    const feitos = new Set<number>();
    const ordem = [...lugares].sort((x, y) => areaDe(y.r) - areaDe(x.r));
    for (const s of ordem) {
      const papel = s.q.papel!;
      if (papel === 'sob' || papel === 'vazio') continue;
      // o que sobra em volta da escada não ganha outra sala
      const repetido = feitos.has(s.q.grupo) && papel !== 'cozinha';
      feitos.add(s.q.grupo);
      if (repetido) {
        if (papel === 'nave') bancos(a, s);
        else if (areaDe(s.r) > 3 && papel !== 'patamar') a.encostar(s, [{ tipo: 'planta' }], { onde: 'canto', janela: true });
        continue;
      }
      if (o.feitio === 'obra') canteiro(a, s, lugares);
      else if (papel === 'loja') loja(o.ramo)(a, s, lugares);
      else if (papel === 'galpao') galpao(o.ramo)(a, s, lugares);
      else RECEITAS[papel]?.(a, s, lugares);
    }
    quem ??= postarGente(a, p, lugares, o.porta !== null);
  }
  return quem;
}

/** Um canto livre à vista de quem entra, sem fechar o caminho dele. */
function postarGente(a: Arrumador, p: Pavimento, lugares: readonly Lugar[], naPorta: boolean): Interno['gente'] {
  const [pu, pv] = p.pontos[0]!;
  const bons = lugares.filter((s) => ['sala', 'cozinha', 'loja', 'galpao', 'nave', 'obra', 'hall', 'escritorio'].includes(s.q.papel!) && areaDe(s.r) > 3.5);
  const s = bons.sort((x, y) => areaDe(y.r) - areaDe(x.r))[0];
  if (!s) return null;
  p.grade.alcanca(p.pontos);
  let melhor: { u: number; v: number; nota: number } | null = null;
  for (let u = s.r[0] + 0.4; u < s.r[2] - 0.3; u += 0.3) for (let v = s.r[1] + 0.4; v < s.r[3] - 0.3; v += 0.3) {
    const d = Math.hypot(u - pu, v - pv);
    if (!p.grade.chegou(u, v) || d < 1.7) continue;
    const nota = Math.abs(d - (naPorta ? 2.8 : 4)) + a.sorte() * 0.8;
    if (!melhor || nota < melhor.nota) melhor = { u, v, nota };
  }
  if (!melhor) return null;
  const { u, v } = melhor;
  const corpo: R = [u - 0.22, v - 0.22, u + 0.22, v + 0.22];
  p.grade.tapar(corpo);
  const livre = p.grade.alcanca(p.pontos).every(Boolean);
  p.grade.tapar(corpo, -1);
  if (!livre) return null;
  return { x: u, y: p.y, z: -v, rumo: Math.atan2(pu - u, -(pv - v)), papel: s.q.papel! };
}
