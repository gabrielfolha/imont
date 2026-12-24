import type { Forma2 } from '../pessoas/mente/plano';
import { type Aperto, Folgas, PARA } from './folgas';
import type { Frente, Motorista, Trecho } from './motorista';
import type { Via } from './rede';
import type { Estorvo, EventoTransito } from './transito';

/*
 * Os macetes da rua em que não cabem dois: olhar adiante, encostar no vão e esperar, piscar o farol para dar a vez, ir
 * um de cada lado quando há fila, não entrar sem ter por onde sair. Quem tem o carro parado do seu lado espera.
 */

/** Até onde se olha quem vem, em metros. */
const VE = 45;
/** O que segura quem vai entrar vale desta distância para cá, em metros. */
const PENSA = 13;
/** Parado no canto há mais que isto, em segundos: liga o alerta. */
const ALERTA = 1.2;
/** Dura a piscada de farol de quem dá a vez, em segundos, e quanto demora até outra. */
const [PISCA, OUTRA_PISCADA] = [0.9, 6];
/** Devagar assim, em m/s, se passa no aperto: para saber quanto demora. */
const PASSANDO = 4.6;
/** Segundos de frente um para o outro até alguém dar ré. */
const TEIMA = 3;
/** Metros que um vão tem a mais que o carro para ele caber ali inteiro, sem a traseira no aperto de que saiu. */
const SOBRA = 0.8;
/** Sem a vez no próximo aperto, vai para o canto tantos metros antes dele. */
const CEDO = 26;
/** Quem espera parado há mais que isto, em segundos, guarda a vez também nos apertos que toma junto. */
const GUARDA = 4;
/** Quantos apertos colados um no outro se tomam de uma vez. */
const SEGUIDOS = 5;
/** Mais que isto à esquerda do meio da faixa, em metros, numa rua larga: está na mão dos outros. */
const FORA_DA_MAO = 0.6;
/** Quem joga, mais perto disto da nossa beirada, em metros, faz a gente chegar para o canto. */
const PERTO_DEMAIS = 0.6;

/** O que a rua responde a quem está num aperto. */
export interface RuaDeTodos {
  readonly motoristas: readonly Motorista[];
  readonly estorvos: readonly Estorvo[];
  readonly tempo: number;
  dirige(m: Motorista): boolean;
  avisar(e: EventoTransito): void;
  /** Dá ré `metros`, se há como. */
  darRe(m: Motorista, metros: number): number;
}

/** Metade da largura de uma caixa, vista por quem anda no rumo `rumo`. */
const meiaLargura = (f: Forma2, rumo: number): number => (f.tipo === 'circulo' ? f.r : Math.abs(Math.cos(f.rumo - rumo)) * f.hx + Math.abs(Math.sin(f.rumo - rumo)) * f.hz);

/** As quatro quinas do carro e o meio de cada lado dele. */
function quinas(m: Motorista): { x: number; z: number }[] {
  const { x, z, rumo } = m.pose;
  const [s, c, hx, hz] = [Math.sin(rumo), Math.cos(rumo), m.veiculo.largura / 2, m.veiculo.comprimento / 2];
  return [-1, 0, 1].flatMap((q) => [-1, 1].map((l) => ({ x: x + s * hz * q + c * hx * l, z: z + c * hz * q - s * hx * l })));
}

export class RuaApertada {
  readonly folgas: Folgas;

  constructor(private readonly rua: RuaDeTodos, folgas: Folgas) {
    this.folgas = folgas;
  }

  /** Os apertos desta faixa, na ordem em que se passa por eles. */
  private de(via: Via): { a: Aperto; de: number; ate: number }[] {
    const l = this.folgas.apertos(via);
    return l.length ? l.map((a) => ({ a, de: a.em.get(via.id)![0], ate: a.em.get(via.id)![1] })).sort((x, y) => x.de - y.de) : [];
  }

  /** O que segura este carro por causa de quem vem: a vez no aperto, um lugar em que não cabe, alguém já na frente dele. */
  passo(m: Motorista, lider: number, dt: number): Frente[] {
    this.largar(m);
    const saida: Frente[] = [];
    const espera = this.vez(m, lider);
    if (espera !== null) saida.push({ metros: Math.max(0.05, espera), v: 0, sobra: 0.3 });
    // vai parar para o outro passar: já chega para o canto
    const jaCedia = m.encosta;
    m.encosta = ((espera !== null && espera < PENSA) || this.vemAlguem(m) || this.recolhe(m)) && m.vaiParaOCanto();
    // e avisa de longe, enquanto o outro ainda decide
    if (!jaCedia && m.encosta && espera !== null && this.rua.tempo > m.lampejo + OUTRA_PISCADA) m.lampejo = this.rua.tempo + PISCA;
    this.contar(m, espera, dt);
    m.aguarda = espera !== null && m.naGuia > ALERTA;
    const naoCabe = this.naoCabe(m);
    if (naoCabe !== null) saida.push({ metros: Math.max(0.05, naoCabe), v: 0, sobra: 1 });
    const deFrente = this.deFrente(m, dt);
    if (deFrente) saida.push(deFrente);
    return saida;
  }

  /** Há quanto tempo espera a vez, parado na boca do aperto. */
  private contar(m: Motorista, espera: number | null, dt: number): void {
    m.naGuia = espera !== null && espera < 3 && m.v < 0.3 ? m.naGuia + dt : m.v > 0.6 ? 0 : m.naGuia;
  }

  /** Devolve os apertos de que já saiu. Quem ficou esperando ganha um toquinho de agradecimento. */
  private largar(m: Motorista): void {
    for (const a of m.apertos) {
      const t = m.rota.find((q) => a.em.has(q.via.id));
      const ate = t && this.folgas.apertos(t.via).includes(a) ? t.ini + a.em.get(t.via.id)![1] : -Infinity;
      if (m.s - m.veiculo.comprimento < ate) continue;
      m.apertos.delete(a);
      if (!t || ate === -Infinity) continue;
      const outra = this.folgas.outra(t.via);
      const esperou = this.rua.motoristas.some((o) => o !== m && o.naGuia > ALERTA && this.rua.dirige(o) && o.rota.some((w) => w.via === outra));
      if (esperou && (m.id + Math.floor(this.rua.tempo)) % 2) this.rua.avisar({ tipo: 'obrigado', quem: m });
    }
  }

  /** Metros até onde precisa parar para o outro passar, ou nulo se pode ir. */
  private vez(m: Motorista, lider: number): number | null {
    for (const [i, t] of m.rota.entries()) {
      if (t.ini > m.s + PENSA + m.paraEm + 12) return null;
      for (const { a, de, ate } of this.de(t.via)) {
        if (m.s - m.veiculo.comprimento > t.ini + ate || m.apertos.has(a)) continue;
        const falta = t.ini + de - PARA - m.s;
        // já está dentro dele: saiu de uma vaga, ou o carro parado chegou agora
        if (falta < -PARA) {
          m.apertos.add(a);
          continue;
        }
        if (falta > m.paraEm + PENSA) return null;
        // sem lugar para esperar na boca da rua, a vez se pede antes da esquina
        const antes = m.rota[i - 1];
        if (antes?.via.passa && m.s < antes.ini && this.semBoca(m, de)) return null;
        const leva = lider < falta ? null : this.podeEntrar(m, a, t, falta);
        if (!leva) return falta;
        this.entrar(m, leva, t.via);
      }
    }
    return null;
  }

  /** Metros até onde para quem cansou das regras: ele ainda respeita quem está no aperto, e quem espera por ele há mais tempo. */
  vezNoOlho(m: Motorista, dt: number): number | null {
    this.largar(m);
    m.encosta = (this.vemAlguem(m) || this.recolhe(m)) && m.vaiParaOCanto();
    const espera = this.boca(m);
    this.contar(m, espera, dt);
    return espera;
  }

  private boca(m: Motorista): number | null {
    for (const t of m.rota) {
      if (t.ini > m.s + PENSA) return null;
      for (const { a, de, ate } of this.de(t.via)) {
        if (m.s - m.veiculo.comprimento > t.ini + ate || m.apertos.has(a)) continue;
        const falta = t.ini + de - PARA - m.s;
        if (falta > PENSA) return null;
        const leva = falta > -PARA ? this.podeEntrar(m, a, t, falta) : [a];
        if (!leva) return falta;
        this.entrar(m, leva, t.via);
      }
    }
    return null;
  }

  private entrar(m: Motorista, leva: readonly Aperto[], via: Via): void {
    for (const a of leva) {
      m.apertos.add(a);
      [a.seguidos, a.ultimo] = [a.ultimo === via.id ? a.seguidos + 1 : 1, via.id];
    }
  }

  /** Ainda não tem a vez no próximo aperto: já vai pelo canto, que perto dele não sobra rua para isso. */
  private recolhe(m: Motorista): boolean {
    const t = m.trecho(m.s);
    return this.de(t.via).some((q) => t.ini + q.de > m.s && t.ini + q.de < m.s + CEDO && !m.apertos.has(q.a));
  }

  private semBoca(m: Motorista, de: number): boolean {
    return de - PARA < m.veiculo.comprimento + 0.5;
  }

  /** Este pedaço da faixa cai num aperto? Com `deOutro`, só conta o que é agora de quem vem de lá. */
  dentro(via: Via, de: number, ate: number, deOutro = false): boolean {
    return this.folgas.apertos(via).some((a) => {
      const [x, y] = a.em.get(via.id)!;
      if (x > ate || y < de) return false;
      return !deOutro || this.rua.motoristas.some((o) => o.apertos.has(a) && this.rua.dirige(o) && !o.rota.some((t) => t.via === via));
    });
  }

  /** Vai virar para uma rua que aperta logo na boca: só entra no cruzamento já com a vez nela. */
  daEsquina(m: Motorista, saida: Trecho): boolean {
    const [primeiro] = this.de(saida.via);
    if (!primeiro || m.apertos.has(primeiro.a) || !this.semBoca(m, primeiro.de)) return true;
    const leva = this.podeEntrar(m, primeiro.a, saida, saida.ini + primeiro.de - PARA - m.s);
    if (leva) this.entrar(m, leva, saida.via);
    return !!leva;
  }

  /**
   * Os apertos que ele toma se entrar neste agora: só o deste, ou também os seguintes, se o vão entre eles não serve para
   * parar. Nulo se tem de esperar. `minha` é a vez dele, contada no primeiro de todos.
   */
  private podeEntrar(m: Motorista, a: Aperto, t: Trecho, falta: number, seguidos = 0, minha = this.pressa(m, a, t.via, falta)): readonly Aperto[] | null {
    const outra = this.folgas.outra(t.via);
    if (!outra) return [a];
    const depois = this.saida(m, a, t, seguidos, minha);
    if (!depois) return null;
    const [de, ate] = a.em.get(t.via.id)!;
    const [de2, ate2] = a.em.get(outra.id)!;
    const leva = (falta + PARA + ate - de + m.veiculo.comprimento) / PASSANDO;
    if (this.esperaJogador(t, de, ate, leva)) return null;
    let rival: { o: Motorista; w: Trecho; falta: number } | null = null;
    for (const o of this.rua.motoristas) {
      if (o === m || !this.rua.dirige(o)) continue;
      const w = o.rota.find((q) => q.via === outra);
      if (!w || o.s - o.veiculo.comprimento > w.ini + ate2) continue;
      const f = w.ini + de2 - PARA - o.s;
      if (o.apertos.has(a) || f < -PARA) return null;
      // já espera há um tempo, e precisa deste junto com o que tem à frente
      if (o.naGuia > GUARDA && this.guarda(o, w, a, minha, m)) return null;
      if (f < (rival?.falta ?? VE)) rival = { o, w, falta: f };
    }
    if (rival) {
      const { o, w, falta: f } = rival;
      // quem está longe não disputa, nem quem parou por outra coisa
      const disputa = f / Math.max(2.5, o.v) < leva + 0.5 && (f < 3 || o.v > 1);
      const dele = this.pressa(o, a, outra, f);
      if (disputa && dele < minha && this.saida(o, a, w, seguidos ? SEGUIDOS : 1, dele, m)) return null;
    }
    return [a, ...depois];
  }

  /** Quem espera por mais de um aperto de uma vez guarda a vez em todos eles, contra `m`, se esperou mais e tem onde parar depois. */
  private guarda(o: Motorista, w: Trecho, a: Aperto, minha: number, m: Motorista): boolean {
    const [primeiro, ...outros] = this.de(w.via).filter((q) => q.de > o.s - w.ini);
    if (!primeiro?.a.emenda.has(w.via.id)) return false;
    let [ultimo, junto] = [primeiro, primeiro.a === a];
    for (const q of outros) {
      if (!ultimo.a.emenda.has(w.via.id)) break;
      junto ||= q.a === a;
      ultimo = q;
    }
    return junto && this.pressa(o, primeiro.a, w.via, w.ini + primeiro.de - PARA - o.s) < minha && this.lugar(o, ultimo.a, w, m) !== 'cheia';
  }

  /** Quem tem o número menor passa antes: o que chega primeiro, sem o carro parado do seu lado; quem já esperou muito passa na frente de uma fila. */
  private pressa(m: Motorista, a: Aperto, via: Via, falta: number): number {
    return Math.max(0, falta) / Math.max(2.5, m.v) - Math.min(40, m.naGuia) * 0.6 + (a.tapa.size === 1 && a.tapa.has(via.id) ? 1.5 : 0) + (a.ultimo === via.id ? a.seguidos * 2.5 : 0) + m.id * 1e-4;
  }

  /** Há onde parar depois deste aperto? Os outros que precisa tomar junto, ou nulo se a saída está cheia. */
  private saida(m: Motorista, a: Aperto, t: Trecho, seguidos: number, minha: number, passando?: Motorista): readonly Aperto[] | null {
    const cabe = this.lugar(m, a, t, passando);
    if (cabe !== 'emenda') return cabe === 'cabe' ? [] : null;
    const prox = this.de(t.via).find((q) => q.de > a.em.get(t.via.id)![1])!;
    return seguidos < SEGUIDOS ? this.podeEntrar(m, prox.a, t, t.ini + prox.de - PARA - m.s, seguidos + 1, minha) : null;
  }

  /**
   * O que há depois deste aperto: lugar para parar, outros carros, ou outro aperto logo em seguida. Quem está ali só à
   * espera de `passando`, que já sai do caminho dele, não enche o lugar: dali a pouco segue.
   */
  private lugar(m: Motorista, a: Aperto, t: Trecho, passando?: Motorista): 'cabe' | 'cheia' | 'emenda' {
    const { via } = t;
    const [, ate] = a.em.get(via.id)!;
    const prox = this.de(via).find((q) => q.de > ate);
    const fim = prox ? prox.de - PARA + 0.3 : via.linha.total;
    let usado = 0;
    for (const o of this.rua.motoristas) {
      if (o === m || !this.rua.dirige(o)) continue;
      const w = o.rota.findIndex((q) => q.via === via);
      if (w < 0) continue;
      const frente = o.s - o.rota[w]!.ini;
      if (frente <= m.s - t.ini || frente - o.veiculo.comprimento > fim) continue;
      // o que já tem por onde seguir desocupa o lugar
      const segue = prox ? o.apertos.has(prox.a) || (passando && this.soDele(prox.a, passando)) : o.rota[w + 1] && o.passes.has(o.rota[w + 1]!);
      if (!segue) usado += o.veiculo.comprimento + 2;
    }
    if (!(prox && a.emenda.has(via.id)) && fim - ate - usado >= m.veiculo.comprimento + SOBRA) return 'cabe';
    return usado > 0 ? 'cheia' : prox ? 'emenda' : 'cabe';
  }

  /** Neste aperto só há este carro. */
  private soDele(a: Aperto, m: Motorista): boolean {
    return m.apertos.has(a) && !this.rua.motoristas.some((o) => o !== m && o.apertos.has(a) && this.rua.dirige(o));
  }

  /** Quem joga está neste aperto vindo de lá, ou chega a ele antes de este carro sair? Parado do outro lado, está dando a vez. */
  private esperaJogador(t: Trecho, de: number, ate: number, leva: number): boolean {
    const { linha } = t.via;
    return this.rua.estorvos.some(({ forma, vx, vz, jogador }) => {
      if (!jogador || forma.tipo !== 'caixa') return false;
      const q = linha.achar(forma.x, forma.z);
      if (q.longe > 9 || Math.abs(Math.abs(q.lado) - q.longe) > 0.5) return false;
      const { rumo } = linha.em(q.s);
      const v = vx * Math.sin(rumo) + vz * Math.cos(rumo);
      const meio = Math.abs(Math.cos(forma.rumo - rumo)) * forma.hz + Math.abs(Math.sin(forma.rumo - rumo)) * forma.hx;
      const vem = Math.cos(forma.rumo - rumo) < 0.3;
      if (q.s + meio > de && q.s - meio < ate) return vem || v < -0.4;
      return q.s > ate && v < -0.7 && (q.s - meio - ate) / -v < leva + 1;
    });
  }

  /** Vem alguém de lá, e é preciso ir pelo canto? */
  private vemAlguem(m: Motorista): boolean {
    for (const t of m.rota) {
      if (t.ini > m.s + VE) break;
      if (t.via.passa || t.ini + t.via.linha.total < m.s) continue;
      const outra = this.folgas.outra(t.via);
      if (!outra) continue;
      const aperta = this.folgas.apertos(t.via).length > 0;
      for (const { forma, jogador } of this.rua.estorvos) {
        if (!jogador || forma.tipo !== 'caixa') continue;
        const q = t.via.linha.achar(forma.x, forma.z);
        const adiante = t.ini + q.s - m.s;
        if (adiante < -m.veiculo.comprimento || adiante > VE || Math.abs(Math.abs(q.lado) - q.longe) > 0.5 || q.lado < -1 || q.longe > 9) continue;
        const { rumo } = t.via.linha.em(q.s);
        if (Math.cos(forma.rumo - rumo) < 0.3 && (aperta || q.lado - meiaLargura(forma, rumo) < m.veiculo.largura / 2 + PERTO_DEMAIS)) return true;
      }
      if (!aperta) continue;
      for (const o of this.rua.motoristas) {
        if (o === m || !this.rua.dirige(o)) continue;
        const w = o.rota.find((q) => q.via === outra);
        if (!w || o.s - o.veiculo.comprimento > w.ini + outra.linha.total || w.ini - o.s > 12) continue;
        const p = outra.linha.em(Math.max(0, o.s - o.veiculo.comprimento - w.ini));
        const adiante = t.ini + t.via.linha.achar(p.x, p.z).s - m.s;
        if (adiante > -m.veiculo.comprimento - 1 && adiante < VE) return true;
      }
    }
    return false;
  }

  /** Metros até um lugar estreito demais para este carro. */
  private naoCabe(m: Motorista): number | null {
    for (const t of m.rota) {
      if (t.ini > m.s + m.paraEm + PENSA) return null;
      const k = this.folgas.trilha(t.via, m.veiculo.largura)?.naoCabe(m.s - t.ini, m.s - t.ini + m.paraEm + PENSA);
      if (k !== null && k !== undefined) return t.ini + k - 1.5 - m.s;
    }
    return null;
  }

  /** Alguém da outra mão está no caminho dele: param os dois, e depois de teimar um pouco dá ré quem tem o vão mais perto. */
  private deFrente(m: Motorista, dt: number): Frente | null {
    let melhor: { metros: number; o: Motorista; estreita: boolean } | null = null;
    for (const t of m.rota) {
      if (t.ini > m.s + 22) break;
      const outra = t.ini + t.via.linha.total > m.s ? this.folgas.outra(t.via) : null;
      if (!outra) continue;
      const estreita = this.folgas.apertos(t.via).length > 0;
      // quem acabou de dar a volta em alguém e parou ali ainda está na mão dos outros
      const fora = (q: Motorista) => q.contorna > 0 || (!estreita && q.lado > FORA_DA_MAO);
      const aperta = estreita || fora(m);
      for (const o of this.rua.motoristas) {
        if (o === m || !this.rua.dirige(o) || !(aperta || fora(o) || o.peloOlho > 0 || o.recua)) continue;
        const w = o.rota.find((q) => q.via === outra);
        if (!w || o.s < w.ini || o.s - o.veiculo.comprimento > w.ini + outra.linha.total) continue;
        const eixos = o.eixos();
        const q = t.via.linha.achar(eixos[0].x, eixos[0].z);
        const metros = t.ini + q.s - o.veiculo.balanco - m.s;
        // quem dá a volta em alguém não vai pela faixa dele: só passou quando a traseira passou
        const passou = fora(o) || o.peloOlho > 0 ? -o.veiculo.comprimento : -0.5;
        if (metros < passou || metros > Math.min(22, melhor?.metros ?? 22)) continue;
        // parado, conta onde ele está, com as quinas se está torto; andando, por onde os dois vão estar quando se cruzarem
        const torto = o.v < 0.3 && fora(o);
        const onde = torto ? quinas(o) : o.v < 0.3 ? eixos : [-2.5, 0, 2.5].map((d) => o.em(o.s + (metros * o.v) / (m.v + o.v) + d));
        const cabe = torto ? m.veiculo.largura / 2 + 0.2 : (m.veiculo.largura + o.veiculo.largura) / 2 + 0.08;
        const bate = onde.some((p) => {
          const { s, lado } = t.via.linha.achar(p.x, p.z);
          return Math.abs(m.ladoEm(t.ini + s) - lado) < cabe;
        });
        if (bate) melhor = { metros, o, estreita };
      }
    }
    m.teima = melhor && melhor.metros < 6 && m.v < 0.1 ? m.teima + dt : 0;
    if (!melhor) return null;
    if (m.teima > TEIMA) {
      const { o } = melhor;
      const [eu, ele] = [this.ateOVao(m), this.ateOVao(o)];
      // quem está na mão dos outros volta; senão, o que tem menos para voltar
      const [euFora, eleFora] = [m, o].map((q) => q.contorna > 0 || (!melhor!.estreita && q.lado > FORA_DA_MAO));
      const minha = euFora !== eleFora ? euFora : eu < ele || (eu === ele && m.id < o.id);
      if (minha || m.teima > TEIMA * 3) {
        m.teima = minha ? 0 : TEIMA * 2;
        this.rua.darRe(m, Math.min(40, eu === Infinity ? 7 : Math.max(3, eu)));
      }
    }
    return { metros: Math.max(0.05, melhor.metros), v: 0, sobra: 1.8 };
  }

  /** Metros de ré até caber inteiro num vão, encostado; infinito se não há nenhum nesta rua. */
  ateOVao(m: Motorista): number {
    const t = m.trecho(m.s);
    const l = this.de(t.via);
    const s = m.s - t.ini;
    if (!l.some(({ de }) => de - 0.6 < s)) return 0;
    for (let i = l.length - 1; i >= 0; i--) {
      const frente = l[i]!.de - 0.8;
      if (frente > s || l[i - 1]?.a.emenda.has(t.via.id)) continue;
      const fundo = i > 0 ? l[i - 1]!.ate + 0.3 : -m.veiculo.comprimento * 0.4;
      if (frente - m.veiculo.comprimento >= fundo) return s - frente;
    }
    return Infinity;
  }
}
