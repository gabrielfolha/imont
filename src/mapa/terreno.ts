import { GUIAS_REBAIXADAS, RUA, alturaRua } from './rua';

export type NomeFaixa = 'asfalto' | 'sarjeta' | 'guia' | 'calcada' | 'piso';

interface PontoPerfil {
  /** Distância do eixo da rua. */
  x: number;
  /** Altura normal e altura onde a guia é rebaixada. */
  y: number;
  yRebaixada: number;
}

const g = RUA.meiaLargura;
/** Meio corte transversal da rua, do eixo até o fundo dos lotes. */
const PERFIL: PontoPerfil[] = [
  { x: 0, y: 0.065, yRebaixada: 0.065 },
  { x: g - RUA.sarjeta, y: 0.018, yRebaixada: 0.018 },
  { x: g, y: 0, yRebaixada: 0 },
  { x: g + 0.012, y: RUA.alturaGuia - 0.012, yRebaixada: 0.018 },
  { x: g + 0.024, y: RUA.alturaGuia, yRebaixada: 0.026 },
  { x: g + RUA.larguraGuia, y: RUA.alturaGuia + 0.002, yRebaixada: 0.036 },
  { x: g + 1.5, y: 0.147, yRebaixada: 0.155 },
  { x: RUA.linhaMuro, y: 0.165, yRebaixada: 0.165 },
  { x: RUA.fundo, y: 0.165, yRebaixada: 0.165 },
];
const FAIXAS: NomeFaixa[] = ['asfalto', 'sarjeta', 'guia', 'guia', 'guia', 'calcada', 'calcada', 'piso'];

const TRANSICAO = 0.6;

/** 0 = guia normal, 1 = guia rebaixada. */
function rebaixo(lado: 'esquerdo' | 'direito', z: number): number {
  let r = 0;
  for (const c of GUIAS_REBAIXADAS) {
    if (c.lado !== lado) continue;
    const fora = Math.abs(z - c.z) - c.largura / 2;
    r = Math.max(r, 1 - Math.min(1, Math.max(0, fora / TRANSICAO)));
  }
  return r;
}

function alturaPonto(p: PontoPerfil, r: number): number {
  return p.y + (p.yRebaixada - p.y) * r;
}

/** Altura do chão em qualquer ponto do mapa. */
export function alturaChao(x: number, z: number): number {
  const d = Math.min(Math.abs(x), RUA.fundo);
  const r = rebaixo(x >= 0 ? 'esquerdo' : 'direito', z);
  for (let i = 1; i < PERFIL.length; i++) {
    const a = PERFIL[i - 1]!;
    const b = PERFIL[i]!;
    if (d <= b.x) {
      const t = (d - a.x) / (b.x - a.x);
      return alturaRua(z) + alturaPonto(a, r) * (1 - t) + alturaPonto(b, r) * t;
    }
  }
  return alturaRua(z);
}

export interface MalhaFaixa {
  nome: NomeFaixa;
  posicoes: number[];
  uvs: number[];
  indices: number[];
}

/** Cortes ao longo de Z: poucos no plano, muitos nas curvas da ladeira e nas guias rebaixadas. */
function cortesZ(): number[] {
  const zs = new Set<number>();
  const por = (z: number) => zs.add(Math.round(z * 1000) / 1000);
  for (let z = RUA.zInicio; z <= RUA.zFim; z += 4) por(z);
  const { inicio, fim, curva } = RUA.ladeira;
  for (let d = 0; d <= curva; d += 0.35) {
    por(inicio + d);
    por(fim - curva + d);
  }
  for (const c of GUIAS_REBAIXADAS) {
    for (const s of [-1, 1]) {
      por(c.z + (s * c.largura) / 2);
      por(c.z + s * (c.largura / 2 + TRANSICAO));
    }
  }
  return [...zs].sort((a, b) => a - b);
}

/** Triângulos do chão separados por material. A mesma malha serve à física e ao desenho. */
export function gerarTerreno(): MalhaFaixa[] {
  const zs = cortesZ();
  const saida = new Map<NomeFaixa, MalhaFaixa>();
  const faixa = (nome: NomeFaixa) => {
    let f = saida.get(nome);
    if (!f) saida.set(nome, (f = { nome, posicoes: [], uvs: [], indices: [] }));
    return f;
  };
  for (const lado of ['esquerdo', 'direito'] as const) {
    const sinal = lado === 'esquerdo' ? 1 : -1;
    for (let i = 1; i < PERFIL.length; i++) {
      const a = PERFIL[i - 1]!;
      const b = PERFIL[i]!;
      const f = faixa(FAIXAS[i - 1]!);
      const base = f.posicoes.length / 3;
      // comprimento ao longo do corte, para a textura não esticar na face da guia
      const v0 = a.x;
      const v1 = a.x + Math.hypot(b.x - a.x, b.y - a.y);
      for (const z of zs) {
        const r = rebaixo(lado, z);
        const y = alturaRua(z);
        f.posicoes.push(sinal * a.x, y + alturaPonto(a, r), z, sinal * b.x, y + alturaPonto(b, r), z);
        f.uvs.push(sinal * v0, z, sinal * v1, z);
      }
      for (let k = 0; k + 1 < zs.length; k++) {
        const p = base + k * 2;
        // sentido anti-horário visto de cima
        if (sinal > 0) f.indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
        else f.indices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
      }
    }
  }
  return [...saida.values()];
}
