# iMont

Protótipo de jogo de estacionar carro, com física em baixa velocidade e cenário brasileiro.
Roda no navegador com Three.js e Jolt Physics.

    pnpm install
    pnpm dev      # http://localhost:5199
    pnpm test

Os carros do jogo são criações próprias e não têm relação com nenhuma montadora.

## Cidade (experimental)

O botão "Cidade (experimental)" do menu abre um pedaço do centro de Pato Branco (PR) feito só de dados abertos:
ruas, mão única e semáforos do OpenStreetMap, contornos de prédios do OpenStreetMap e da Microsoft e relevo do Copernicus.
Os créditos e as licenças estão em `public/CREDITOS.txt`.

- Convenção: metros, Y para cima, leste = +X, norte = -Z. A origem é o meio do centro.
- `public/cidade/` guarda os blocos de 200 m (`b_<i>_<j>.json`), o relevo e o índice. O jogo não chama nenhum serviço de fora.
- `src/real/formato.ts` descreve os blocos; `src/real/consulta.ts` responde altura, piso, rua mais perto, sentido e prédios num ponto.
- Para refazer os blocos: `node ferramentas/cidade/baixar.mjs <pasta>` (uma vez) e
  `node ferramentas/cidade/preparar.mjs <pasta> <i0> <j0> <i1> <j1>`. A pasta das fontes fica fora do repositório.
