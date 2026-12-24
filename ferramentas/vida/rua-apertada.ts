/*
 * A rua de 6 m com carro parado dos dois lados, vista de cima, uma foto por segundo, sem navegador: uma folha em SVG.
 * `node --import ./ferramentas/vida/ts.mjs ferramentas/vida/rua-apertada.ts [semente] [desde] [segundos] [do metro] [ao metro] > folha.svg`
 */
import { PASSO_RUA } from '../../src/transito/transito';
import type { Caixa } from '../../testes/apoio-apertada';
import { ruaCheia } from '../../testes/apoio-apertada';
import { caixa } from '../../testes/apoio-transito';

const [semente = 1, desde = 200, segundos = 24, de = 45, ate = 125] = process.argv.slice(2).map(Number);
const [M, COLUNAS, TITULO] = [11, 2, 18];
const { t, parados, passo, pista } = ruaCheia(semente);
const [largura, altura] = [(ate - de) * M, (pista + 2.4) * M];

/** Um retângulo na rua, que vai da esquerda para a direita: +Z para a direita, +X para cima. */
const bloco = (f: Caixa, cor: string, dentro = '') =>
  `<g transform="translate(${((f.z - de) * M).toFixed(1)} ${(altura / 2 - f.x * M).toFixed(1)}) rotate(${((-f.rumo * 180) / Math.PI).toFixed(1)})"><rect x="${-f.hz * M}" y="${-f.hx * M}" width="${2 * f.hz * M}" height="${2 * f.hx * M}" rx="5" fill="${cor}"/>${dentro}</g>`;

function foto(): string {
  const carros = t.motoristas.filter((m) => t.naRua(m) && m.pose.z > de - 3 && m.pose.z < ate + 3).map((m) => {
    const f = caixa(m) as Caixa;
    const [x, y] = [f.hz * M, f.hx * M];
    const pisca = (lado: 1 | -1) => (m.seta === lado || m.aguarda || m.alerta ? [-x + 2, x - 4].map((a) => `<circle cx="${a}" cy="${-lado * (y - 1)}" r="3.6" fill="#ffb000"/>`).join('') : '');
    const vira = Math.cos(f.rumo) < 0 ? ' transform="rotate(180)"' : '';
    const farol = t.tempo < m.lampejo ? `<path d="M${x} ${-y + 3}l26 -7v${2 * y + 8}l-26 -7z" fill="#fff6b0" opacity=".9"/>` : '';
    const freio = m.v < 0.1 ? [1, -1].map((l) => `<rect x="${-x}" y="${l * (y - 5) - 2.5}" width="4" height="5" fill="#ff2020"/>`).join('') : '';
    return bloco(f, m.rota[0]!.via.id === 'r:ida' ? '#2f7fd0' : '#d0632f', `${farol}<rect x="${x * 0.3}" y="${-y + 3}" width="7" height="${2 * y - 6}" rx="2" fill="#10202c"/>${freio}${pisca(1)}${pisca(-1)}<text${vira} text-anchor="middle" y="4" font-size="12" fill="#fff">${m.id}</text>`);
  });
  const meio = `<rect y="${1.2 * M}" width="${largura}" height="${pista * M}" fill="#55585c"/>`;
  return `<rect width="${largura}" height="${altura}" fill="#b9b2a4"/>${meio}${parados.filter((p) => p.z > de - 3 && p.z < ate + 3).map((p) => bloco(p, '#8d9299')).join('')}${carros.join('')}`;
}

const fotos: string[] = [];
while (t.tempo < desde) passo();
for (let n = 0; n < segundos; n++) {
  fotos.push(`<text y="13" font-size="13" fill="#222">${t.tempo.toFixed(0)} s</text><svg y="${TITULO}" width="${largura}" height="${altura}">${foto()}</svg>`);
  for (const fim = desde + n + 1; t.tempo < fim - PASSO_RUA / 2; ) passo();
}
const linhas = Math.ceil(segundos / COLUNAS);
const [w, h] = [COLUNAS * (largura + 12) + 12, linhas * (altura + TITULO + 6) + 12];
console.log(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Helvetica"><rect width="100%" height="100%" fill="#f4f2ec"/>${fotos.map((f, i) => `<g transform="translate(${12 + Math.floor(i / linhas) * (largura + 12)} ${8 + (i % linhas) * (altura + TITULO + 6)})">${f}</g>`).join('')}</svg>`);
