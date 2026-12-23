// Lê os dados do corpo base (malha, variações de forma, esqueleto e pesos), que ficam fora do repositório.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** `v` em decímetros, Y para cima, +Z a frente e +X a esquerda da pessoa. `faces` são quadriláteros por grupo. */
export function lerCorpo(pasta) {
  const v = [];
  const faces = [];
  let grupo = '';
  for (const linha of readFileSync(join(pasta, 'base.obj'), 'utf8').split('\n')) {
    const p = linha.trim().split(/\s+/);
    if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'g') grupo = p[1];
    else if (p[0] === 'f') faces.push([grupo, p.slice(1).map((x) => parseInt(x, 10) - 1)]);
  }
  /** Quanto cada ponto anda nesta variação. */
  const variacao = (nome) => {
    const d = new Float64Array(v.length);
    for (const linha of readFileSync(join(pasta, 'variacoes', `${nome}.target`), 'utf8').split('\n')) {
      if (!linha || linha[0] === '#') continue;
      const [i, x, y, z] = linha.trim().split(/\s+/).map(Number);
      d.set([x, y, z], i * 3);
    }
    return d;
  };
  const esqueleto = JSON.parse(readFileSync(join(pasta, 'default.mhskel'), 'utf8'));
  const { weights } = JSON.parse(readFileSync(join(pasta, 'default_weights.mhw'), 'utf8'));
  return { v: Float64Array.from(v), faces, variacao, juntas: esqueleto.joints, ossos: esqueleto.bones, pesos: weights };
}

export const PONTOS_DA_PELE = 13380;

/** Médias ponderadas das variações: a forma de um homem e a de uma mulher, e o que muda com idade, traços, peso e músculo. */
export function formas(corpo) {
  const { v, variacao } = corpo;
  const junta = (lista) => {
    const d = new Float64Array(v.length);
    for (const [nome, w] of lista) {
      const t = variacao(nome);
      for (let i = 0; i < d.length; i++) d[i] += t[i] * w;
    }
    return d;
  };
  const RACAS = ['african', 'asian', 'caucasian'];
  const tercos = (sexo, idade, w = 1) => RACAS.map((r) => [`${r}-${sexo}-${idade}`, w / 3]);
  const campos = {};
  for (const [s, sexo] of [['h', 'male'], ['m', 'female']]) {
    const u = (musculo, peso) => `universal-${sexo}-young-${musculo}muscle-${peso}weight`;
    const media = junta(tercos(sexo, 'young'));
    campos[`${s}Base`] = media.map((x, i) => x + v[i]);
    for (const [r, nome] of [['african', 'Afro'], ['asian', 'Asia']]) campos[s + nome] = junta([[`${r}-${sexo}-young`, 1], ...tercos(sexo, 'young', -1)]);
    campos[`${s}Velho`] = junta([...tercos(sexo, 'old'), ...tercos(sexo, 'young', -1)]);
    // gordo e magro de gente comum: com menos músculo que a média
    campos[`${s}Gordo`] = junta([[u('average', 'max'), 0.5], [u('min', 'max'), 0.5]]);
    campos[`${s}Magro`] = junta([[u('average', 'min'), 0.6], [u('min', 'min'), 0.4]]);
    campos[`${s}Forte`] = junta([[u('max', 'average'), 1]]);
    campos[`${s}Mole`] = junta([[u('min', 'average'), 1]]);
  }
  // a mulher é guardada pela diferença do homem: os números ficam menores
  campos.mBase = campos.mBase.map((x, i) => x - campos.hBase[i]);
  return campos;
}

/** Forma de uma pessoa: `sexo` 'h' ou 'm' e quanto vale cada variação. */
export function moldar(campos, sexo, w) {
  const p = Float64Array.from(campos.hBase);
  const soma = (c, x) => { if (x) for (let i = 0; i < p.length; i++) p[i] += c[i] * x; };
  if (sexo === 'm') soma(campos.mBase, 1);
  for (const [nome, x] of Object.entries(w)) soma(campos[sexo + nome], x);
  return p;
}
