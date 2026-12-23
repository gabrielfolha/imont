import type { Sentido } from './sentidos';
import type { Leitura, Temperamento } from './tipos';

/** O que o passageiro percebeu agora. Vira fala do banco: `corrida.<temperamento>.<reparo>` ou, na falta, `corrida.<reparo>`. */
export type Reparo = 'susto' | 'batida' | 'rapido' | 'devagar' | 'desvio' | 'enjoo' | 'acordou' | 'conversa' | 'celular' | 'volta';

interface Jeito {
  nome: string;
  /** Tranco, em m/s², até onde ele não liga, e quanto o humor cai por segundo no dobro disso. */
  aguenta: number;
  susto: number;
  /** km/h de que ele não gosta de passar; e o de que não gosta de ficar abaixo na média. */
  teme?: number;
  quer?: number;
  /** Quanto cada batida tira do humor. */
  batida: number;
  /** Segundos entre uma conversa e outra; 0 é quem não puxa assunto. */
  assunto: number;
  /** Repara quando o carro se afasta do destino. */
  vigia?: true;
  enjoa?: true;
  dorme?: true;
}

export const JEITOS: Record<Temperamento, Jeito> = {
  apressado: { nome: 'com pressa', aguenta: 4.6, susto: 0.12, quer: 24, batida: 0.2, assunto: 24 },
  medroso: { nome: 'com medo', aguenta: 2.7, susto: 0.45, teme: 50, batida: 0.4, assunto: 26 },
  falante: { nome: 'conversador', aguenta: 3.6, susto: 0.25, batida: 0.22, assunto: 13 },
  sonolento: { nome: 'dormindo', aguenta: 3, susto: 0.3, batida: 0.4, assunto: 0, dorme: true },
  desconfiado: { nome: 'desconfiado', aguenta: 3.6, susto: 0.25, batida: 0.3, assunto: 24, vigia: true },
  enjoado: { nome: 'de estômago fraco', aguenta: 3, susto: 0.3, batida: 0.25, assunto: 26, enjoa: true },
  entendido: { nome: 'entendido de carro', aguenta: 3.3, susto: 0.3, teme: 62, batida: 0.35, assunto: 18 },
  calado: { nome: 'calado', aguenta: 3.8, susto: 0.22, batida: 0.25, assunto: 0 },
  'gente-boa': { nome: 'gente boa', aguenta: 4.2, susto: 0.15, batida: 0.12, assunto: 18 },
};

/** Estado de alguém dentro do carro. Vai inteiro para o progresso salvo. */
export interface Animo {
  humor: number;
  /** De 0 a 1: enjoo acumulado nas curvas. */
  enjoo: number;
  acordado: boolean;
  /** Segundos a bordo e metros andados, para a média. */
  tempo: number;
  metros: number;
  /** O mais perto que já chegou do destino. */
  maisPerto: number;
  /** Espera de cada reparo até poder repetir. */
  calado: Partial<Record<Reparo, number>>;
}

export const animoNovo = (humor = 0.8): Animo => ({ humor, enjoo: 0, acordado: false, tempo: 0, metros: 0, maisPerto: 1e9, calado: {} });

const ESPERA: Record<Reparo, number> = { susto: 9, batida: 4, rapido: 12, devagar: 22, desvio: 16, enjoo: 14, acordou: 20, conversa: 1, celular: 12, volta: 20 };

/** Um passo de viagem na pele do passageiro. Muda o ânimo e devolve o que ele reparou, se reparou. */
export function viajar(t: Temperamento, a: Animo, l: Leitura, s: Sentido, pancada: number, ateDestino: number | null, celular: boolean): Reparo[] {
  const j = JEITOS[t];
  const { dt } = l;
  const kmh = Math.abs(l.velocidade) * 3.6;
  const saida: Reparo[] = [];
  const perder = (quanto: number) => (a.humor = Math.max(0, a.humor - quanto));
  for (const k of Object.keys(a.calado) as Reparo[]) a.calado[k] = Math.max(0, a.calado[k]! - dt);
  const reparar = (r: Reparo) => {
    // quem já desistiu da corrida só abre a boca para batida
    if ((a.calado[r] ?? 0) > 0 || (a.humor < 0.04 && r !== 'batida')) return;
    a.calado[r] = ESPERA[r];
    // logo depois de reclamar ninguém puxa assunto
    a.calado.conversa = Math.max(a.calado.conversa ?? 0, 7);
    saida.push(r);
  };
  a.tempo += dt;
  a.metros += s.andou;
  if (pancada > 0) {
    perder(j.batida * Math.min(2, 0.6 + pancada * 0.4));
    reparar('batida');
  }
  const passou = s.tranco / j.aguenta - 1;
  if (passou > 0) {
    perder(j.susto * passou * dt);
    if (passou > 0.12) reparar(j.dorme && !a.acordado ? 'acordou' : 'susto');
    if (j.dorme && passou > 0.12) a.acordado = true;
  }
  if (j.dorme && a.acordado) perder(0.004 * dt);
  if (j.teme && kmh > j.teme) {
    perder(0.08 * (kmh / j.teme - 1) * dt);
    if (kmh > j.teme * 1.08) reparar('rapido');
  }
  if (j.quer && a.tempo > 25 && (a.metros / a.tempo) * 3.6 < j.quer * 0.6) {
    perder(0.006 * dt);
    reparar('devagar');
  }
  if (j.enjoa) {
    a.enjoo = Math.min(1, Math.max(0, a.enjoo + (Math.max(0, Math.abs(s.curva) - 1.9) * 0.09 + Math.max(0, Math.abs(s.freada) - 2.6) * 0.06 - 0.012) * dt));
    if (a.enjoo > 0.45) {
      perder(0.02 * a.enjoo * dt);
      reparar('enjoo');
    }
  }
  if (ateDestino !== null) {
    a.maisPerto = Math.min(a.maisPerto, ateDestino);
    if (j.vigia && ateDestino > a.maisPerto + 90) {
      perder(0.008 * dt);
      reparar('desvio');
    }
  }
  if (celular && kmh > 8) {
    perder(0.03 * dt);
    reparar('celular');
  }
  if (j.assunto && a.humor > 0.1 && kmh > 5 && (a.calado.conversa ?? 0) === 0) {
    a.calado.conversa = j.assunto;
    saida.push('conversa');
  }
  // tocada boa vai consertando o que dá
  if (passou < -0.2 && a.humor > 0.15) a.humor = Math.min(1, a.humor + 0.0025 * dt);
  return saida;
}

/** Estrelas do aplicativo, de 1 a 5. */
export const estrelas = (humor: number): number => Math.min(5, Math.max(1, Math.round(1 + humor * 4.6)));
