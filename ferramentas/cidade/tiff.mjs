// Leitor mínimo de GeoTIFF de altitude (um canal, em ladrilhos, Deflate ou LZW não: só Deflate e sem compressão).
// Serve para o Copernicus GLO-30 em COG: float32, previsor de ponto flutuante.
import { inflateSync } from 'node:zlib';

const TAMANHO = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8 };

/** Devolve { largura, altura, dados: Float32Array, origem: [lon, lat] do canto de cima à esquerda, passo: [dlon, dlat] }. */
export function lerGeoTiff(buf) {
  if (buf.toString('latin1', 0, 2) !== 'II' || buf.readUInt16LE(2) !== 42) throw new Error('só TIFF clássico de bytes invertidos');
  const etiquetas = new Map();
  let dir = buf.readUInt32LE(4);
  const n = buf.readUInt16LE(dir);
  for (let i = 0; i < n; i++) {
    const p = dir + 2 + i * 12;
    const [id, tipo, qtd] = [buf.readUInt16LE(p), buf.readUInt16LE(p + 2), buf.readUInt32LE(p + 4)];
    const t = TAMANHO[tipo] ?? 1;
    const onde = t * qtd <= 4 ? p + 8 : buf.readUInt32LE(p + 8);
    const ler = (k) => {
      const o = onde + k * t;
      if (tipo === 3) return buf.readUInt16LE(o);
      if (tipo === 4) return buf.readUInt32LE(o);
      if (tipo === 12) return buf.readDoubleLE(o);
      if (tipo === 11) return buf.readFloatLE(o);
      return buf.readUInt8(o);
    };
    etiquetas.set(id, Array.from({ length: Math.min(qtd, 200000) }, (_, k) => ler(k)));
  }
  const um = (id, padrao) => etiquetas.get(id)?.[0] ?? padrao;
  const [largura, altura] = [um(256), um(257)];
  const [bits, compressao, previsor, formato] = [um(258), um(259, 1), um(317, 1), um(339, 1)];
  const [lt, at] = [um(322), um(323)];
  if (bits !== 32 || formato !== 3 || !lt) throw new Error(`formato não previsto: ${bits} bits, formato ${formato}, ladrilho ${lt}`);
  const [inicios, tamanhos] = [etiquetas.get(324), etiquetas.get(325)];
  const dados = new Float32Array(largura * altura);
  const porLinha = Math.ceil(largura / lt);
  for (let k = 0; k < inicios.length; k++) {
    let bruto = buf.subarray(inicios[k], inicios[k] + tamanhos[k]);
    if (compressao === 8 || compressao === 32946) bruto = inflateSync(bruto);
    else if (compressao !== 1) throw new Error(`compressão ${compressao} não prevista`);
    const bloco = Buffer.from(bruto);
    if (previsor === 3) {
      // soma byte a byte ao longo da linha e depois desfaz a separação dos bytes de cada número
      const linha = lt * 4;
      const tmp = Buffer.alloc(linha);
      for (let y = 0; y < at; y++) {
        const o = y * linha;
        for (let i = 1; i < linha; i++) bloco[o + i] = (bloco[o + i] + bloco[o + i - 1]) & 255;
        for (let x = 0; x < lt; x++) for (let b = 0; b < 4; b++) tmp[x * 4 + b] = bloco[o + (3 - b) * lt + x];
        tmp.copy(bloco, o);
      }
    } else if (previsor !== 1) throw new Error(`previsor ${previsor} não previsto`);
    const [bx, by] = [(k % porLinha) * lt, Math.floor(k / porLinha) * at];
    for (let y = 0; y < at && by + y < altura; y++) {
      for (let x = 0; x < lt && bx + x < largura; x++) dados[(by + y) * largura + bx + x] = bloco.readFloatLE((y * lt + x) * 4);
    }
  }
  const escala = etiquetas.get(33550);
  const amarra = etiquetas.get(33922);
  return { largura, altura, dados, origem: [amarra[3], amarra[4]], passo: [escala[0], -escala[1]] };
}
