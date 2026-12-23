// Lê uma gravação de movimento em ASF (esqueleto) e AMC (quadros) e devolve onde está e como está virado cada osso.
import { readFileSync } from 'node:fs';

/** Matriz por linhas. */
export const vezes = (a, b) => [0, 3, 6].flatMap((i) => [0, 1, 2].map((k) => a[i] * b[k] + a[i + 1] * b[3 + k] + a[i + 2] * b[6 + k]));
export const levar = (m, v) => [0, 3, 6].map((i) => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2]);
export const virada = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
/** Giro em X, depois em Y, depois em Z, em radianos. */
export function euler(x, y, z) {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(x), Math.cos(x), Math.sin(y), Math.cos(y), Math.sin(z), Math.cos(z)];
  return vezes(vezes([cz, -sz, 0, sz, cz, 0, 0, 0, 1], [cy, 0, sy, 0, 1, 0, -sy, 0, cy]), [1, 0, 0, 0, cx, -sx, 0, sx, cx]);
}

const GRAU = Math.PI / 180;

export function lerEsqueleto(arquivo, escala) {
  const texto = readFileSync(arquivo, 'utf8');
  const ossos = new Map([['root', { nome: 'root', pai: null, dir: [0, 0, 0], comprido: 0, eixo: euler(0, 0, 0), solto: [] }]]);
  for (const [, corpo] of texto.split(':hierarchy')[0].split(':bonedata')[1].matchAll(/begin([\s\S]*?)\n\s*end/g)) {
    const pega = (chave) => corpo.match(new RegExp(`\\n\\s*${chave}\\s+([^\\n]+)`))?.[1].trim().split(/\s+/) ?? [];
    const nome = pega('name')[0];
    ossos.set(nome, { nome, pai: null, dir: pega('direction').map(Number), comprido: Number(pega('length')[0]) * escala, eixo: euler(...pega('axis').slice(0, 3).map((x) => Number(x) * GRAU)), solto: pega('dof') });
  }
  for (const linha of texto.split(':hierarchy')[1].split('\n')) {
    const [pai, ...filhos] = linha.trim().split(/\s+/);
    if (ossos.has(pai)) for (const f of filhos) if (ossos.has(f)) ossos.get(f).pai = pai;
  }
  // os pais antes dos filhos
  const ordem = ['root'];
  for (const n of ordem) for (const o of ossos.values()) if (o.pai === n) ordem.push(o.nome);
  return { ossos, ordem, escala };
}

/** Quadros da gravação: para cada osso, `giro` (do repouso, com os eixos do mundo) e `ponta` (onde ele acaba). O fim do pai é o começo do filho. */
export function lerQuadros(arquivo, esqueleto) {
  const { ossos, ordem, escala } = esqueleto;
  const quadros = [];
  let atual = null;
  for (const linha of readFileSync(arquivo, 'utf8').split('\n')) {
    const p = linha.trim().split(/\s+/);
    if (/^\d+$/.test(p[0])) quadros.push((atual = new Map()));
    else if (atual && ossos.has(p[0])) atual.set(p[0], p.slice(1).map(Number));
  }
  return quadros.map((q) => {
    const r = {};
    for (const nome of ordem) {
      const o = ossos.get(nome);
      const v = q.get(nome) ?? [];
      if (nome === 'root') {
        r.root = { giro: euler(v[3] * GRAU, v[4] * GRAU, v[5] * GRAU), ponta: v.slice(0, 3).map((x) => x * escala) };
        continue;
      }
      const de = (eixo) => (o.solto.includes(eixo) ? v[o.solto.indexOf(eixo)] * GRAU : 0);
      const local = vezes(vezes(o.eixo, euler(de('rx'), de('ry'), de('rz'))), virada(o.eixo));
      const giro = vezes(r[o.pai].giro, local);
      const d = levar(giro, o.dir);
      r[nome] = { giro, ponta: r[o.pai].ponta.map((x, k) => x + d[k] * o.comprido) };
    }
    return r;
  });
}
