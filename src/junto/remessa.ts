/**
 * Os carros e a gente da rua, como quem os simula os conta a quem está perto. Cada remessa se lê sozinha: nada depende
 * de uma anterior ter chegado. E, como em `mensagens.ts`, nada do que chega é aceito sem conferir tipo, tamanho e faixa.
 */
import { type Quat, limitar } from '../fisica/matematica';
import { FROTA_DA_RUA } from '../real/parados';
import { gesto, type NomeGesto } from '../pessoas/anim/gestos';
import { MAIOR } from './transporte';

/** O que está aceso ou acontecendo num carro da rua, um bit para cada. */
export const NO_CARRO = { freando: 1, re: 2, setaE: 4, setaD: 8, alerta: 16, vazio: 32, naVaga: 64, aguarda: 128, lampejo: 256, solto: 512, deitado: 1024, onibus: 2048 } as const;
/** O mesmo de uma pessoa. */
export const NA_PESSOA = { sacolaE: 1, sacolaD: 2, sentada: 4, caida: 8, naPista: 16, marcado: 32 } as const;

/** Um carro da rua num instante. O ponto é o do eixo de trás, no chão. */
export interface CarroContado {
  id: number;
  modelo: string;
  cor: string;
  /** Quem vai ao volante. */
  cara: number;
  x: number;
  z: number;
  rumo: number;
  /** m/s; negativa de ré. */
  v: number;
  a: number;
  /** Quanto vira por metro andado, em 1/m; positiva para a esquerda. */
  curva: number;
  bits: number;
  /** Quanto as portas do ônibus estão abertas, de 0 a 1. */
  portas: number;
  /** Só de quem uma batida tirou do prumo: a altura e o giro inteiro. */
  deitado: { y: number; rot: Quat } | null;
}

/** Quem desce de um carro que estacionou vem depois dos que passam, na lista de quem anda na rua. */
export const DONOS = 100;

/** Uma pessoa da rua num instante. Sentada, o ponto é o do meio do assento. */
export interface PessoaContada {
  id: number;
  /** Quem é, na lista dos que andam na rua: a mesma nos dois jogos. */
  cara: number;
  x: number;
  z: number;
  rumo: number;
  vx: number;
  vz: number;
  gesto: NomeGesto | null;
  bits: number;
  /** O chão dali, quando não é o visto de cima, e a altura do assento acima dele. */
  marcado: { piso: number; assento: number } | null;
}

interface Cabeca {
  /** O relógio de quem mandou, em segundos. */
  t: number;
  /** De onde se contam os pontos, em metros inteiros: onde está quem recebe. */
  x: number;
  z: number;
  /** Os que quem recebe já tinha e não estão mais na rua, ou ficaram longe dele. */
  foram: number[];
}
export type Remessa =
  | (Cabeca & { tipo: 'carros'; itens: CarroContado[] })
  | (Cabeca & { tipo: 'gente'; itens: PessoaContada[] })
  /** As vagas que o mapa deixou com carro e hoje estão sem. */
  | { tipo: 'vagas'; vagas: number[] };

const [CARROS, GENTE, VAGAS] = [0xd1, 0xd2, 0xd3];
const CABECA = 11;
export const PESA = { carro: 21, deitado: 12, pessoa: 13, marcado: 5 } as const;
/** Mais que isto não é a rua de ninguém. */
export const CABE_NA_RUA = { carros: 48, gente: 60, vagas: 120 } as const;
/** Até onde cada número faz sentido: m/s dos carros e de quem anda, e a cidade em metros. */
const FAIXA = { carro: 26, pessoa: 13, chao: 30_000, alto: 2000 } as const;
/** Os modelos por número: a ordem é a mesma em todo jogo da mesma versão. */
const MODELOS: readonly string[] = FROTA_DA_RUA.map((m) => m.id).sort();
const GESTOS: readonly NomeGesto[] = [
  'conversar', 'ouvir', 'celular', 'acenar', 'chamar', 'reclamar', 'xingar', 'limpar', 'susto', 'relogio', 'bracos', 'cintura', 'apontar', 'parar', 'entregar', 'receber',
  'guardar', 'agradecer', 'porta', 'volante', 'cocar', 'olharCarro', 'foto',
];
const NENHUM = 255;
// um gesto que não existe pararia a animação de quem recebe
if (GESTOS.some((g) => !gesto(g))) throw new Error('gesto sem número');

const buffer = new ArrayBuffer(MAIOR.estado);
const saida = new DataView(buffer);

/** Escreve número por número, e sabe onde está. */
class Caneta {
  o = 0;
  u8(v: number): void {
    saida.setUint8(this.o, limitar(Math.round(v), 0, 255));
    this.o += 1;
  }
  i8(v: number): void {
    saida.setInt8(this.o, limitar(Math.round(v), -127, 127));
    this.o += 1;
  }
  u16(v: number): void {
    saida.setUint16(this.o, v & 0xffff);
    this.o += 2;
  }
  i16(v: number): void {
    saida.setInt16(this.o, limitar(Math.round(v), -32767, 32767));
    this.o += 2;
  }
  u32(v: number): void {
    saida.setUint32(this.o, v >>> 0);
    this.o += 4;
  }
  f32(v: number): void {
    saida.setFloat32(this.o, v);
    this.o += 4;
  }
}

const VOLTA = 32767 / Math.PI;
const menor = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Começa uma remessa. A conta dos itens se escreve no fim. */
function abrir(tipo: number, { t, x, z, foram }: Cabeca): Caneta {
  const c = new Caneta();
  c.u8(tipo);
  c.u32(Math.round(t * 1000));
  c.i16(x);
  c.i16(z);
  c.u8(0);
  c.u8(foram.length);
  for (const id of foram) c.u16(id);
  return c;
}
const fechar = (c: Caneta, itens: number): Uint8Array => {
  saida.setUint8(CABECA - 2, itens);
  return new Uint8Array(buffer, 0, c.o);
};

/** Vão os primeiros itens que couberem: quem manda os põe em ordem de importância. O pedaço devolvido só vale até a próxima chamada. */
export function escreverCarros(cabeca: Cabeca, itens: readonly CarroContado[]): Uint8Array {
  const c = abrir(CARROS, cabeca);
  let n = 0;
  for (const i of itens) {
    const modelo = MODELOS.indexOf(i.modelo);
    const onibus = (i.bits & NO_CARRO.onibus) !== 0;
    if (modelo < 0 && !onibus) continue;
    if (n >= CABE_NA_RUA.carros || c.o + PESA.carro + (i.deitado ? PESA.deitado : 0) > MAIOR.estado) break;
    n++;
    c.u16(i.id);
    c.u8(onibus ? NENHUM : modelo);
    const cor = parseInt(i.cor.slice(1), 16) || 0;
    c.u8(cor >> 16);
    c.u8((cor >> 8) & 255);
    c.u8(cor & 255);
    c.i16((i.x - cabeca.x) * 100);
    c.i16((i.z - cabeca.z) * 100);
    c.i16(menor(i.rumo) * VOLTA);
    c.i16(limitar(i.v, -FAIXA.carro + 0.1, FAIXA.carro - 0.1) * 1000);
    c.i8(i.a * 12);
    c.i8(i.curva * 500);
    c.u16((i.bits & ~NO_CARRO.deitado) | (i.deitado ? NO_CARRO.deitado : 0));
    c.u8(i.cara);
    c.u8(i.portas * 255);
    // para o próximo que a rua inventar
    c.u8(0);
    if (!i.deitado) continue;
    c.f32(i.deitado.y);
    for (const q of i.deitado.rot) c.i16(q * 32767);
  }
  return fechar(c, n);
}

export function escreverGente(cabeca: Cabeca, itens: readonly PessoaContada[]): Uint8Array {
  const c = abrir(GENTE, cabeca);
  let n = 0;
  for (const i of itens) {
    if (n >= CABE_NA_RUA.gente || c.o + PESA.pessoa + (i.marcado ? PESA.marcado : 0) > MAIOR.estado) break;
    n++;
    c.u16(i.id);
    c.u8(i.cara);
    c.i16((i.x - cabeca.x) * 100);
    c.i16((i.z - cabeca.z) * 100);
    c.i8((menor(i.rumo) / Math.PI) * 127);
    c.i8(i.vx * 14);
    c.i8(i.vz * 14);
    c.u8(i.gesto ? GESTOS.indexOf(i.gesto) : NENHUM);
    c.u8((i.bits & ~NA_PESSOA.marcado) | (i.marcado ? NA_PESSOA.marcado : 0));
    c.u8(0);
    if (!i.marcado) continue;
    c.f32(i.marcado.piso);
    c.u8(i.marcado.assento * 100);
  }
  return fechar(c, n);
}

export function escreverVagas(vagas: readonly number[]): Uint8Array {
  const c = new Caneta();
  c.u8(VAGAS);
  const cabem = vagas.slice(0, CABE_NA_RUA.vagas);
  c.u8(cabem.length);
  for (const v of cabem) c.u32(v);
  return new Uint8Array(buffer, 0, c.o);
}

/** Lê uma remessa que chegou. Nulo para qualquer coisa que não seja uma inteira e possível. */
export function lerRemessa(bruto: ArrayBuffer): Remessa | null {
  const v = new DataView(bruto);
  const fim = bruto.byteLength;
  if (fim < 2) return null;
  let o = 0;
  const u8 = () => v.getUint8(o++);
  const i8 = () => v.getInt8(o++);
  const u16 = () => v.getUint16((o += 2) - 2);
  const i16 = () => v.getInt16((o += 2) - 2);
  const u32 = () => v.getUint32((o += 4) - 4);
  const f32 = () => v.getFloat32((o += 4) - 4);
  const tipo = u8();
  if (tipo === VAGAS) {
    const n = u8();
    if (n > CABE_NA_RUA.vagas || fim !== 2 + n * 4) return null;
    return { tipo: 'vagas', vagas: Array.from({ length: n }, u32) };
  }
  if ((tipo !== CARROS && tipo !== GENTE) || fim < CABECA) return null;
  const t = u32() / 1000;
  const [x, z] = [i16(), i16()];
  const [n, idos] = [u8(), u8()];
  if (Math.abs(x) > FAIXA.chao || Math.abs(z) > FAIXA.chao) return null;
  if (n > (tipo === CARROS ? CABE_NA_RUA.carros : CABE_NA_RUA.gente) || fim < o + idos * 2) return null;
  const foram = Array.from({ length: idos }, u16);
  const carros: CarroContado[] = [];
  const gente: PessoaContada[] = [];
  for (let k = 0; k < n; k++) {
    if (fim < o + (tipo === CARROS ? PESA.carro : PESA.pessoa)) return null;
    if (tipo === CARROS) {
      const id = u16();
      const modelo = u8();
      const cor = `#${((u8() << 16) | (u8() << 8) | u8()).toString(16).padStart(6, '0')}`;
      const [px, pz, rumo] = [x + i16() / 100, z + i16() / 100, i16() / VOLTA];
      const [vel, a, curva] = [i16() / 1000, i8() / 12, i8() / 500];
      const bits = u16();
      const [cara, portas] = [u8(), u8() / 255];
      o++;
      const onibus = modelo === NENHUM;
      if (Math.abs(vel) > FAIXA.carro || (!onibus && !MODELOS[modelo])) return null;
      let deitado: CarroContado['deitado'] = null;
      if (bits & NO_CARRO.deitado) {
        if (fim < o + PESA.deitado) return null;
        const y = f32();
        const q = [i16() / 32767, i16() / 32767, i16() / 32767, i16() / 32767] as const;
        const l = Math.hypot(...q);
        // um número que não é número falha em toda comparação
        if (!(Math.abs(y) <= FAIXA.alto) || Math.abs(l - 1) > 0.02) return null;
        deitado = { y, rot: [q[0] / l, q[1] / l, q[2] / l, q[3] / l] };
      }
      carros.push({ id, modelo: onibus ? 'onibus' : MODELOS[modelo]!, cor, cara: cara % 10, x: px, z: pz, rumo, v: vel, a, curva, bits: onibus ? bits | NO_CARRO.onibus : bits & ~NO_CARRO.onibus, portas, deitado });
    } else {
      const id = u16();
      const n = u8();
      // passante ou dono de carro: cada um destes ganha um corpo, e um número inventado não pode pedir corpos sem fim
      const cara = n < DONOS ? n : DONOS + ((n - DONOS) % 10);
      const [px, pz] = [x + i16() / 100, z + i16() / 100];
      const rumo = (i8() / 127) * Math.PI;
      const [vx, vz] = [i8() / 14, i8() / 14];
      const g = u8();
      const bits = u8();
      o++;
      if (Math.hypot(vx, vz) > FAIXA.pessoa || (g !== NENHUM && !GESTOS[g])) return null;
      let marcado: PessoaContada['marcado'] = null;
      if (bits & NA_PESSOA.marcado) {
        if (fim < o + PESA.marcado) return null;
        const piso = f32();
        if (!(Math.abs(piso) <= FAIXA.alto)) return null;
        marcado = { piso, assento: u8() / 100 };
      }
      gente.push({ id, cara, x: px, z: pz, rumo, vx, vz, gesto: g === NENHUM ? null : GESTOS[g]!, bits, marcado });
    }
  }
  if (o !== fim) return null;
  const cabeca = { t, x, z, foram };
  return tipo === CARROS ? { ...cabeca, tipo: 'carros', itens: carros } : { ...cabeca, tipo: 'gente', itens: gente };
}
