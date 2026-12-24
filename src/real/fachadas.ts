import type { BufferAttribute } from 'three';
import { Material } from 'three';
import { CLASSES, type Classe } from '../cenario/camadas';
import { type Terreno, type Uso, construir } from '../cenario/construcao';
import type { Ponto } from '../cenario/construcao/paredes';
import { Malha as MalhaCenario, type MateriaisMalha, type Peca } from '../cenario/malha';
import type { Predio, UsoPredio } from './formato';
import { type Vizinhanca, divisasDe, eMorada, obraDe } from './moradas';
import { type Porta, portaDaCasa, portaDaObra } from './portas';
import { type PecasCruas, recolher } from './soltas';
import type { Chao } from './terreno';

/*
 * Os prédios da cidade são desenhados pelas construções do cenário (src/cenario/construcao): cada contorno vira um
 * `Terreno` com a linha da frente, a altura do chão, o uso, os andares e a semente. De longe vai a versão simples
 * (mesmas cores e volumes, sem miudezas); de perto, a completa.
 */

/** Uma malha do cenário em vetores soltos, para atravessar do obreiro para a tela. */
export interface MalhaCrua {
  classe: Classe;
  atributos: { nome: string; vetor: Float32Array | Int8Array | Uint8Array; tamanho: number; normalizado: boolean }[];
  indices: Uint16Array | Uint32Array;
}

const USO: Record<UsoPredio, Uso> = {
  casa: 'casa', sobrado: 'casa', edicula: 'casa', comercio: 'loja', loja: 'loja', farmacia: 'loja', restaurante: 'loja', banco: 'loja', mercado: 'loja', posto: 'loja',
  predio: 'predio', hotel: 'predio', escritorio: 'predio', saude: 'predio', galpao: 'sobrado', esporte: 'sobrado', escola: 'sobrado', igreja: 'sobrado', publico: 'sobrado', terreno: 'muro', obra: 'obra',
};

/** Do contorno do mapa para o terreno que a construção entende. */
export function terrenoDe(p: Predio, chao: Chao, colados: readonly number[] = []): Terreno {
  const c = p.contorno;
  const [a, b] = [c[p.frente]!, c[(p.frente + 1) % c.length]!];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  // contorno anti-horário visto de cima: de `a` para `b` é da esquerda para a direita de quem olha da rua, e (-dz, dx) aponta para ela
  const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const [nx, nz] = [-uz, ux];
  let uso = USO[p.uso];
  // casa de madeira, comum no sul: uma em cada sete
  if (p.uso === 'casa' && p.semente % 7 === 0) uso = 'madeira';
  let frente: [[number, number], [number, number]] = [[a[0], a[1]], [b[0], b[1]]];
  let semFrente = true;
  let fundo: number | undefined;
  let muroAte: number | undefined;
  let noFundo: [number, number] | undefined;
  // casa recuada: o muro vai na linha da calçada e o quintal fica entre ele e a casa
  if (uso === 'casa' || uso === 'madeira') {
    const [ra, rb] = [chao.medir(a[0], a[1]).borda, chao.medir(b[0], b[1]).borda];
    if (ra > 1.2 && rb > 1.2 && ra < 10 && rb < 10) {
      // o lote é um pouco mais largo que a casa, menos na divisa: ali o muro fica todo do lado de cá
      const sobra = Math.min(1, l * 0.08);
      // quanto a linha da divisa, que vem de `q` e passa pela quina `k`, anda ao longo da rua até chegar no muro
      const anda = (k: Ponto, q: Ponto, ate: number): number => (((k[0] - q[0]) * ux + (k[1] - q[1]) * uz) / Math.max(0.1, (k[0] - q[0]) * nx + (k[1] - q[1]) * nz)) * ate;
      const [antes, depois] = [(p.frente + c.length - 1) % c.length, (p.frente + 1) % c.length];
      // o muro do lado é a prumo da rua e vai até passar a quina da casa: vale a ponta em que a divisa está mais para dentro
      const la = colados.includes(antes) ? Math.min(sobra, ...[ra - 0.2, -0.2].map((d) => -anda(a, c[antes]!, d) - 0.11)) : sobra;
      const lb = colados.includes(depois) ? Math.min(sobra, anda(b, c[(depois + 1) % c.length]!, rb - 0.2) - 0.11) : sobra;
      frente = [[a[0] + nx * (ra - 0.2) - ux * la, a[1] + nz * (ra - 0.2) - uz * la], [b[0] + nx * (rb - 0.2) + ux * lb, b[1] + nz * (rb - 0.2) + uz * lb]];
      semFrente = false;
      if (colados.includes(antes)) muroAte = ra;
      fundo = Math.max(...c.map((q) => -((q[0] - frente[0][0]) * nx + (q[1] - frente[0][1]) * nz))) + 1.5;
      if (colados.length) {
        // o muro do fundo também acaba antes das divisas, que nem sempre entram a prumo da rua
        const [[px, pz], [qx, qz]] = frente;
        const L = Math.hypot(qx - px, qz - pz);
        const [vx, vz] = [(qx - px) / L, (qz - pz) / L];
        const noMuro = (de: Ponto, ate: Ponto): number => {
          const [[x0, z0], [x1, z1]] = [de, ate].map(([x, z]): Ponto => [(x - px) * vx + (z - pz) * vz, (z - pz) * vx - (x - px) * vz]) as [Ponto, Ponto];
          // parede curta e quase paralela à rua não é divisa que se prolongue: levaria o muro a quadras dali
          const torto = Math.max(-1, Math.min(1, (x1 - x0) / Math.min(-0.1, z1 - z0)));
          return Math.max(0, Math.min(L, x0 + torto * (-fundo! - 0.14 - z0)));
        };
        const [e, d] = [colados.includes(antes) ? Math.max(0, noMuro(a, c[antes]!) + 0.02) : 0, colados.includes(depois) ? Math.min(L, noMuro(b, c[(depois + 1) % c.length]!) - 0.02) : L];
        noFundo = e < d ? [e, d] : [(e + d) / 2, (e + d) / 2];
      }
    }
  }
  // terreno murado: a frente é a do lote, o fundo é o dele e não há casa dentro
  if (p.uso === 'terreno') {
    semFrente = false;
    fundo = Math.max(...c.map((q) => -((q[0] - a[0]) * nx + (q[1] - a[1]) * nz)));
  }
  const [f0, f1] = frente;
  const comprimento = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1;
  return {
    frente,
    // um palmo para dentro do lote: ali o terreno está na altura da calçada
    chao: (d) => chao.altura(f0[0] + ((f1[0] - f0[0]) * d) / comprimento - nx * 0.25, f0[1] + ((f1[1] - f0[1]) * d) / comprimento - nz * 0.25) + 0.04,
    uso,
    semente: p.semente,
    // em rua inclinada o chão do prédio é um só: a fundação desce até o ponto mais baixo do terreno em volta
    ...(p.uso !== 'terreno' && { contorno: c, fundacao: Math.min(...c.map(([x, z]) => chao.altura(x, z))) }),
    andares: p.andares,
    ...(colados.length && { colados }),
    semFrente,
    rente: c.some(([x, z]) => chao.ateLote(x, z) < 0.6),
    ...(fundo !== undefined && { fundo }),
    ...(muroAte !== undefined && { muroAte }),
    ...(noFundo && { noFundo }),
  };
}

const eDoFecho = ({ nome }: Peca): boolean => nome === 'muro' || nome === 'portao';

/** Materiais de mentira, só para saber de que classe é cada malha montada. */
const ETIQUETAS = Object.fromEntries(CLASSES.map((c) => {
  const m = new Material();
  m.name = c;
  return [c, m];
})) as MateriaisMalha;

/**
 * Constrói todos os prédios de um bloco e devolve as malhas em vetores, com as posições relativas a (x0, z0), o canto do bloco de lado `lado`.
 * `simples` é a versão para ver de longe e `mais` desenha o resto do bloco nas mesmas malhas: `pecas` diz que trecho delas é de cada coisa que ele desenhou solta. Um contorno que a construção não aguenta fica sem prédio, e a conta diz quantos.
 */
export function construirPredios(predios: readonly Predio[], chao: Chao, x0: number, z0: number, lado: number, simples: boolean, viz: Vizinhanca, mais: (m: MalhaCenario) => void = () => undefined): { malhas: MalhaCrua[]; falhas: number; portas: Porta[]; pecas: PecasCruas } {
  const m = new MalhaCenario(false, lado);
  let falhas = 0;
  let construidas = 0;
  // os pedaços do fecho de cada casa, na ordem em que o plano os lista
  const muros: Pick<Peca, 'fatias'>[] = [];
  const portas: Porta[] = [];
  m.em({ x: -x0, z: -z0, dx: 1, dz: 0 }, () => {
    m.com({ simples }, () => {
      for (const p of predios) {
        try {
          const obra = obraDe(p, chao, viz);
          if (obra) {
            const [antes, quantos] = [m.derrubaveis.length, (obra.cercados ?? []).reduce((n, c) => n + c.trechos.length, 0)];
            try {
              obra.desenhar(m);
            } finally {
              const dele = m.derrubaveis.slice(antes).filter(eDoFecho);
              // de longe o fecho é uma faixa só, e não se solta; casa que falhou no meio não desencontra as outras
              if (!simples) for (let k = 0; k < quantos; k++) muros.push(dele[k] ?? { fatias: [] });
            }
            const porta = portaDaObra(p, obra.porta);
            if (porta) portas.push(porta);
            continue;
          }
          const t = terrenoDe(p, chao, eMorada(p) ? divisasDe(p, viz) : (p.divisas ?? []));
          // a construção trabalha em coordenadas da cidade; a base acima desconta o canto do bloco
          const porta = portaDaCasa(p, construir(m, t), t.frente);
          if (porta) portas.push(porta);
        } catch {
          falhas++;
        }
      }
      construidas = m.derrubaveis.length;
      mais(m);
    });
  });
  const malhas: MalhaCrua[] = [];
  const montadas: unknown[] = [];
  m.montar(ETIQUETAS).traverse((o) => {
    const malha = o as unknown as { isMesh?: boolean; geometry: { attributes: Record<string, BufferAttribute>; index: BufferAttribute }; material: Material };
    if (!malha.isMesh) return;
    montadas.push(o);
    malhas.push({
      classe: malha.material.name as Classe,
      atributos: Object.entries(malha.geometry.attributes).map(([nome, a]) => ({ nome, vetor: a.array as Float32Array, tamanho: a.itemSize, normalizado: a.normalized })),
      indices: malha.geometry.index.array as Uint16Array,
    });
  });
  const soltas = m.derrubaveis.slice(construidas);
  muros.push(...soltas.filter(eDoFecho));
  return { malhas, falhas, portas, pecas: { coisas: recolher(soltas.filter((p) => !eDoFecho(p)), montadas), muros: recolher(muros, montadas), vaos: recolher(m.vaos.map((v) => v.peca), montadas) } };
}
