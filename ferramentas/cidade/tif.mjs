/*
 * Leitor de GeoTIFF por pedaços: lê da rede só os ladrilhos que tocam a janela pedida, nas coordenadas do próprio arquivo.
 * Conhece o que as fontes da cidade usam: sem compressão, LZW ou deflate, com ou sem previsão, em ladrilhos ou em tiras.
 */
import { inflateSync } from 'node:zlib';

/** Bytes de cada tipo de número do TIFF. */
const TAMANHO = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 8: 2, 9: 4, 11: 4, 12: 8, 16: 8 };
const espera = (s) => new Promise((ok) => setTimeout(ok, s * 1000));

async function trecho(url, de, n) {
  for (let vez = 1; ; vez++) {
    try {
      const r = await fetch(url, { headers: { range: `bytes=${de}-${de + n - 1}` } });
      if (r.status === 206 || r.status === 200) return Buffer.from(await r.arrayBuffer());
      if (r.status === 429) await espera(Number(r.headers.get('retry-after')) || 20);
      throw new Error(`${url}: ${r.status}`);
    } catch (e) {
      if (vez > 8) throw e;
      await espera(1.5 * vez);
    }
  }
}

function lzw(b) {
  const saida = [];
  let [bit, largo, tabela, antes] = [0, 9, [], null];
  const zerar = () => { tabela = Array.from({ length: 258 }, (_, k) => (k < 256 ? Buffer.from([k]) : null)); largo = 9; antes = null; };
  zerar();
  while (bit + largo <= b.length * 8) {
    let c = 0;
    for (let k = 0; k < largo; k++, bit++) c = (c << 1) | ((b[bit >> 3] >> (7 - (bit & 7))) & 1);
    if (c === 257) break;
    if (c === 256) { zerar(); continue; }
    const e = tabela[c] ?? (c === tabela.length && antes ? Buffer.concat([antes, antes.subarray(0, 1)]) : null);
    if (!e) break;
    saida.push(e);
    if (antes) tabela.push(Buffer.concat([antes, e.subarray(0, 1)]));
    antes = e;
    const n = tabela.length + 1;
    largo = n > 2047 ? 12 : n > 1023 ? 11 : n > 511 ? 10 : 9;
  }
  return Buffer.concat(saida);
}

export async function abrir(url) {
  const comeco = await trecho(url, 0, 65536);
  const le = comeco.toString('latin1', 0, 2) === 'II';
  const n16 = (b, o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const n32 = (b, o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const n64 = (b, o) => Number(le ? b.readBigUInt64LE(o) : b.readBigUInt64BE(o));
  const real = (b, o) => (le ? b.readFloatLE(o) : b.readFloatBE(o));
  const grande = n16(comeco, 2) === 43;
  const ler = (de, n) => (de + n <= comeco.length ? comeco.subarray(de, de + n) : trecho(url, de, n));
  // só a primeira imagem do arquivo: as outras são reduções dela
  const inicio = grande ? n64(comeco, 8) : n32(comeco, 4);
  const cabeca = await ler(inicio, 8);
  const quantas = grande ? n64(cabeca, 0) : n16(cabeca, 0);
  const cada = grande ? 20 : 12;
  const lista = await ler(inicio + (grande ? 8 : 2), quantas * cada);
  const t = {};
  for (let k = 0; k < quantas; k++) {
    const p = k * cada;
    const [marca, tipo, n, v] = [n16(lista, p), n16(lista, p + 2), grande ? n64(lista, p + 4) : n32(lista, p + 4), p + (grande ? 12 : 8)];
    const bytes = (TAMANHO[tipo] ?? 1) * n;
    const d = bytes > (grande ? 8 : 4) ? await ler(grande ? n64(lista, v) : n32(lista, v), bytes) : lista.subarray(v, v + bytes);
    t[marca] = Array.from({ length: n }, (_, q) => (tipo === 3 ? n16(d, q * 2) : tipo === 4 ? n32(d, q * 4) : tipo === 16 ? n64(d, q * 8) : tipo === 12 ? (le ? d.readDoubleLE(q * 8) : d.readDoubleBE(q * 8)) : d[q]));
  }
  const [W, H, [px], x0, y0] = [t[256][0], t[257][0], t[33550], t[33922][3], t[33922][4]];
  const [canais, bytes, formato, aperto, previsao] = [t[277]?.[0] ?? 1, t[258][0] / 8, t[339]?.[0] ?? 1, t[259][0], t[317]?.[0] ?? 1];
  const separado = t[284]?.[0] === 2;
  const [tw, th, onde, quanto] = [t[322]?.[0] ?? W, t[323]?.[0] ?? t[278][0], t[324] ?? t[273], t[325] ?? t[279]];
  const [colunas, fileiras, juntos] = [Math.ceil(W / tw), Math.ceil(H / th), separado ? 1 : canais];
  const valor = (d, o) => (formato === 3 ? real(d, o) : bytes === 1 ? d[o] : bytes === 2 ? n16(d, o) : n32(d, o));

  async function ladrilho(id) {
    if (!quanto[id]) return null;
    let d = await trecho(url, onde[id], quanto[id]);
    if (aperto === 8 || aperto === 32946) d = inflateSync(d);
    else if (aperto === 5) d = lzw(d);
    else if (aperto !== 1) throw new Error(`compressão ${aperto} que este leitor não conhece`);
    d = Buffer.from(d);
    const linha = tw * juntos * bytes;
    for (let a = 0; a + linha <= d.length; a += linha) {
      if (previsao === 2 && bytes === 1) for (let x = juntos; x < linha; x++) d[a + x] = (d[a + x] + d[a + x - juntos]) & 255;
      else if (previsao === 2) for (let x = juntos; x < tw * juntos; x++) d.writeUInt16LE((d.readUInt16LE(a + x * 2) + d.readUInt16LE(a + (x - juntos) * 2)) & 65535, a + x * 2);
      else if (previsao === 3) {
        for (let x = juntos; x < linha; x++) d[a + x] = (d[a + x] + d[a + x - juntos]) & 255;
        const c = Buffer.from(d.subarray(a, a + linha));
        for (let x = 0; x < tw * juntos; x++) for (let z = 0; z < bytes; z++) d[a + x * bytes + (le ? bytes - 1 - z : z)] = c[z * tw * juntos + x];
      }
    }
    return { d, linha };
  }

  /** A janela entre dois cantos: { w, h, x0, y0, px, canais: [Float32Array] }, com o canto noroeste em x0 e y0. */
  async function janela(oeste, sul, leste, norte) {
    const [c0, c1] = [Math.max(0, Math.floor((oeste - x0) / px)), Math.min(W, Math.ceil((leste - x0) / px))];
    const [l0, l1] = [Math.max(0, Math.floor((y0 - norte) / px)), Math.min(H, Math.ceil((y0 - sul) / px))];
    const [w, h] = [Math.max(0, c1 - c0), Math.max(0, l1 - l0)];
    const saida = Array.from({ length: canais }, () => new Float32Array(w * h).fill(NaN));
    const fila = [];
    if (w && h) for (let j = Math.floor(l0 / th); j <= Math.floor((l1 - 1) / th); j++) for (let i = Math.floor(c0 / tw); i <= Math.floor((c1 - 1) / tw); i++) for (let k = 0; k < (separado ? canais : 1); k++) fila.push([i, j, k]);
    const trabalhar = async () => {
      for (let q; (q = fila.pop()); ) {
        const [i, j, canal] = q;
        const l = await ladrilho(j * colunas + i + canal * colunas * fileiras);
        if (!l) continue;
        for (let y = Math.max(l0, j * th); y < Math.min(l1, j * th + Math.floor(l.d.length / l.linha)); y++) for (let x = Math.max(c0, i * tw); x < Math.min(c1, (i + 1) * tw); x++) {
          const p = (y - j * th) * l.linha + (x - i * tw) * juntos * bytes;
          for (let k = 0; k < juntos; k++) saida[separado ? canal : k][(y - l0) * w + x - c0] = valor(l.d, p + k * bytes);
        }
      }
    };
    await Promise.all(Array.from({ length: 6 }, trabalhar));
    return { w, h, x0: x0 + c0 * px, y0: y0 - l0 * px, px, canais: saida };
  }
  return { janela };
}
