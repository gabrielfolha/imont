/*
 * Baixa o que medido.mjs e telhados.mjs leem, para uma pasta FORA do repositório (uns 300 MB no fim, 1,5 GB de memória no meio):
 *   node ferramentas/cidade/baixar-medido.mjs <pasta> [contornos] [alturas] [cenas]
 * Depois: IMONT_MEDIDO=<pasta> node ferramentas/cidade/preparar.mjs ... e IMONT_MEDIDO=<pasta> node ferramentas/cidade/telhados.mjs
 *
 *   contornos-google.csv   Google Open Buildings v3, CC BY 4.0 ou ODbL (aqui, ODbL);
 *   alturas.u8 e .json     Google Open Buildings 2.5D Temporal, 30/6/2023, CC BY 4.0: altura e presença de prédio de metro em metro;
 *   cbers/                 CBERS-4A, câmera WPM, INPE, CC BY-SA 3.0: três cenas, a 2 m em preto e branco e a 8 m em cores.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { abrir } from './tif.mjs';

const [, , PASTA, ...pedidos] = process.argv;
if (!PASTA) throw new Error('diga em que pasta guardar');
const quer = (o) => !pedidos.length || pedidos.includes(o);
mkdirSync(join(PASTA, 'cbers'), { recursive: true });

if (quer('contornos')) {
  // as duas células S2 que tocam a cidade
  const dentro = [];
  for (const celula of ['94e5', '94fb']) {
    const r = await fetch(`https://storage.googleapis.com/open-buildings-data/v3/polygons_s2_level_6_gzip_no_header/${celula}_buildings.csv.gz`);
    if (!r.ok) throw new Error(`contornos ${celula}: ${r.status}`);
    for await (const l of createInterface({ input: Readable.fromWeb(r.body).pipe(createGunzip()) })) {
      const [lat, lon] = l.split(',', 2).map(Number);
      if (lat > -26.275 && lat < -26.18 && lon > -52.715 && lon < -52.63) dentro.push(l);
    }
  }
  writeFileSync(join(PASTA, 'contornos-google.csv'), `${dentro.join('\n')}\n`);
  console.log(`contornos: ${dentro.length}`);
}

if (quer('alturas')) {
  // UTM 22 sul. A malha vem de meio em meio metro: cada ponto daqui é a média de quatro
  const [X, Y] = [[328704, 337300], [7092500, 7103900]];
  const [w, h, passo] = [X[1] - X[0], Y[1] - Y[0], 0.4];
  const malha = Buffer.alloc(w * h * 2);
  for (const nome of ['2cFIut1H5ys', 'SvRY3R749gI']) {
    const t = await abrir(`https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/94e54_2023_06_30/tile_${nome}.tif`);
    const j = await t.janela(X[0], Y[0], X[1], Y[1]);
    for (const [canal, escala, antes] of [[1, 1 / passo, 0], [2, 255, w * h]]) for (let l = 0; l + 1 < j.h; l += 2) for (let c = 0; c + 1 < j.w; c += 2) {
      const [d, i] = [j.canais[canal], l * j.w + c];
      const v = (d[i] + d[i + 1] + d[i + j.w] + d[i + j.w + 1]) / 4;
      const [x, y] = [Math.round(j.x0 - X[0] + c / 2), Math.round(Y[1] - j.y0 + l / 2)];
      if (Number.isFinite(v) && x >= 0 && x < w && y >= 0 && y < h) malha[antes + y * w + x] = Math.max(0, Math.min(255, Math.round(v * escala)));
    }
    console.log(`alturas: ${nome}, ${j.w} x ${j.h}`);
  }
  writeFileSync(join(PASTA, 'alturas.u8'), malha);
  writeFileSync(join(PASTA, 'alturas.json'), JSON.stringify({ x0: X[0], y0: Y[1], w, h, passo, acerto: [3.18, -1.62] }));
}

if (quer('cenas')) for (const dia of ['20250223', '20250326', '20260603']) {
  const cena = `CBERS_4A_WPM_${dia}_210_146_L4`;
  for (const k of [0, 1, 2, 3]) {
    const t = await abrir(`https://brazil-eosats.s3.amazonaws.com/CBERS4A/WPM/210/146/${cena}/${cena}_BAND${k}.tif`);
    const { canais, ...j } = await t.janela(328600, 7092400, 337400, 7104000);
    writeFileSync(join(PASTA, 'cbers', `${dia}_b${k}.f32`), Buffer.from(canais[0].buffer));
    writeFileSync(join(PASTA, 'cbers', `${dia}_b${k}.json`), JSON.stringify(j));
  }
  console.log(`cena de ${dia}`);
}
