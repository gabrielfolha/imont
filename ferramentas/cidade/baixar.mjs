// Baixa as fontes abertas da cidade para uma pasta de trabalho fora do repositório.
// Uso: node ferramentas/cidade/baixar.mjs <pasta>
// Fontes e licenças: ver public/CREDITOS.txt. Nada de Street View, Google Earth ou Google Maps.
// O Overpass é um serviço comunitário: poucas consultas, com intervalo, e o resultado fica guardado.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { CAIXA } from './lugar.mjs';

const pasta = process.argv[2];
if (!pasta) throw new Error('diga a pasta de trabalho');
await mkdir(join(pasta, 'dem'), { recursive: true });

const AGENTE = { 'user-agent': 'cliente-de-mapas/1.0' };
const caixa = `${CAIXA.sul},${CAIXA.oeste},${CAIXA.norte},${CAIXA.leste}`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(arquivo, consulta) {
  const destino = join(pasta, arquivo);
  if (existsSync(destino)) return console.log('já existe:', arquivo);
  const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: AGENTE, body: new URLSearchParams({ data: `[out:json][timeout:120];(${consulta});out geom;` }) });
  if (!r.ok) throw new Error(`${arquivo}: ${r.status}`);
  await writeFile(destino, Buffer.from(await r.arrayBuffer()));
  console.log('baixado:', arquivo);
  await espera(20_000);
}

await overpass('ruas.json', `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$"](${caixa});`);
await overpass('extras.json', [
  `node["highway"~"^(traffic_signals|crossing|stop|give_way|mini_roundabout|bus_stop)$"](${caixa});`,
  `node["traffic_calming"](${caixa});`,
  `way["highway"~"^(service|pedestrian|track)$"](${caixa});`,
  `way["leisure"~"^(park|garden|pitch)$"](${caixa});`,
  `way["natural"~"^(water|wood)$"](${caixa});`,
  `way["landuse"~"^(forest|grass|cemetery|meadow)$"](${caixa});`,
  `way["waterway"](${caixa});`,
].join(''));
await overpass('poi.json', `nwr["amenity"](${caixa});nwr["shop"](${caixa});nwr["leisure"](${caixa});nwr["tourism"](${caixa});nwr["office"](${caixa});node["natural"="tree"](${caixa});`);

// altitude: Copernicus GLO-30, ladrilho de 1 grau, no balde público
const demNome = `Copernicus_DSM_COG_10_S${String(Math.ceil(-CAIXA.sul)).padStart(2, '0')}_00_W${String(Math.ceil(-CAIXA.oeste)).padStart(3, '0')}_00_DEM`;
const dem = join(pasta, 'dem', 'glo30.tif');
if (!existsSync(dem)) {
  const r = await fetch(`https://copernicus-dem-30m.s3.amazonaws.com/${demNome}/${demNome}.tif`, { headers: AGENTE });
  if (!r.ok) throw new Error(`relevo: ${r.status}`);
  await writeFile(dem, Buffer.from(await r.arrayBuffer()));
  console.log('baixado: relevo');
}

// contornos de prédios: Microsoft Global ML Building Footprints, um arquivo por quadrado de nível 9
const predios = join(pasta, 'predios_ms.geojsonl');
if (!existsSync(predios)) {
  const chave = (lat, lon, z) => {
    const s = Math.sin((lat * Math.PI) / 180);
    const x = Math.floor(((lon + 180) / 360) * 2 ** z);
    const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z);
    let q = '';
    for (let i = z - 1; i >= 0; i--) q += ((x >> i) & 1) | (((y >> i) & 1) << 1);
    return q;
  };
  const q = chave((CAIXA.sul + CAIXA.norte) / 2, (CAIXA.oeste + CAIXA.leste) / 2, 9).replace(/^0+/, '');
  const lista = await (await fetch('https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv', { headers: AGENTE })).text();
  const linhas = [];
  for (const l of lista.split('\n')) {
    const c = l.split(',');
    if (c[1]?.replace(/^0+/, '') !== q) continue;
    const bruto = gunzipSync(Buffer.from(await (await fetch(c[2], { headers: AGENTE })).arrayBuffer())).toString('utf8');
    for (const p of bruto.split('\n')) {
      if (!p) continue;
      const [lon, lat] = JSON.parse(p).geometry.coordinates[0][0];
      if (lon > CAIXA.oeste && lon < CAIXA.leste && lat > CAIXA.sul && lat < CAIXA.norte) linhas.push(p);
    }
  }
  await writeFile(predios, linhas.join('\n') + '\n');
  console.log('prédios na área:', linhas.length);
}
