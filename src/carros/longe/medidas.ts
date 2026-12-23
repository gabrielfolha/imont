/** Roda, aro e retrovisor de cada carro, para as versões de longe. Gerado por ferramentas/gerar-longe.mjs: não edite à mão. */
export interface Medidas {
  /** Raio, largura do pneu, meio entre-eixos e raio do aro. */
  roda: readonly number[];
  /** Na frente e atrás: meia bitola, raio do escuro em volta da roda e meia largura da lataria ali. No fim, meia largura do carro. */
  eixos: readonly number[];
  /** Cor média do aro. */
  aro: readonly number[];
  /** Retrovisor esquerdo: centro, largura e altura do vidro e material da casca. */
  espelho: readonly number[];
}

export const MEDIDAS: Readonly<Record<string, Medidas>> = {
  'lumiar4': { roda: [0.316, 0.205, 1.304, 0.21], eixos: [0.752, 0.371, 0.888, 0.755, 0.361, 0.886, 0.886], aro: [167, 169, 172], espelho: [0.888, 1.045, 0.5, 0.17, 0.114, 0] },
  'hatch91': { roda: [0.288, 0.175, 1.18, 0.172], eixos: [0.675, 0.338, 0.782, 0.685, 0.338, 0.781, 0.8], aro: [169, 173, 177], espelho: [0.876, 0.952, 0.4, 0.158, 0.098, 2] },
  'carreto': { roda: [0.314, 0.205, 1.376, 0.203], eixos: [0.716, 0.464, 0.862, 0.747, 0.464, 0.865, 0.864], aro: [148, 149, 150], espelho: [0.9, 1.05, 0.7, 0.17, 0.114, 2] },
  'cerrado': { roda: [0.362, 0.225, 1.335, 0.223], eixos: [0.805, 0.512, 0.939, 0.797, 0.512, 0.943, 0.944], aro: [212, 213, 209], espelho: [0.962, 1.222, 0.44, 0.17, 0.13, 2] },
  'lumiar-s5': { roda: [0.334, 0.235, 1.363, 0.235], eixos: [0.791, 0.384, 0.936, 0.805, 0.379, 0.935, 0.935], aro: [144, 146, 148], espelho: [0.975, 1.112, 0.555, 0.168, 0.12, 0] },
  'major': { roda: [0.359, 0.235, 1.397, 0.248], eixos: [0.788, 0.464, 0.916, 0.794, 0.449, 0.924, 0.929], aro: [157, 160, 162], espelho: [0.93, 1.225, 0.6, 0.19, 0.135, 2] },
  'norte': { roda: [0.347, 0.235, 1.318, 0.247], eixos: [0.775, 0.497, 0.908, 0.772, 0.492, 0.911, 0.909], aro: [180, 182, 184], espelho: [0.918, 1.212, 0.535, 0.18, 0.124, 2] },
  'onibus': { roda: [0.515, 0.29, 3.25, 0.298], eixos: [1.05, 0.655, 1.283, 0.9, 0.655, 1.283, 1.275], aro: [171, 174, 178], espelho: [1.47, 2.06, 5.74, 0.21, 0.42, 2] },
  'picolo': { roda: [0.302, 0.185, 1.272, 0.197], eixos: [0.718, 0.382, 0.825, 0.718, 0.382, 0.807, 0.842], aro: [160, 163, 166], espelho: [0.872, 1.072, 0.5, 0.17, 0.114, 2] },
  'quadradinho': { roda: [0.281, 0.145, 1.181, 0.172], eixos: [0.668, 0.366, 0.768, 0.678, 0.366, 0.775, 0.774], aro: [163, 167, 171], espelho: [0.838, 1.035, 0.452, 0.152, 0.098, 2] },
  'sterna': { roda: [0.331, 0.225, 1.42, 0.235], eixos: [0.781, 0.371, 0.906, 0.773, 0.366, 0.902, 0.905], aro: [169, 171, 172], espelho: [0.905, 1.03, 0.36, 0.17, 0.115, 2] },
  'tufao': { roda: [0.388, 0.265, 1.565, 0.223], eixos: [0.785, 0.538, 0.955, 0.782, 0.538, 0.951, 0.965], aro: [72, 71, 69], espelho: [0.965, 1.34, 0.655, 0.17, 0.145, 2] },
  'vertice': { roda: [0.323, 0.215, 1.324, 0.223], eixos: [0.77, 0.368, 0.904, 0.768, 0.373, 0.912, 0.911], aro: [152, 153, 154], espelho: [0.93, 1.02, 0.62, 0.17, 0.114, 0] },
};
