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

## Mundo único (em construção)

O jogo vai abrir direto na cidade, sem escolha de fase. A chave está em `src/mundo-unico.ts`, desligada; `?mundo` no endereço liga para olhar.

- `src/unico.ts` põe o menu, a garagem, os ajustes e as teclas por cima da cidade, por um ponto só (`JogoReal.porCima`).
- `src/jogo/gaveta.ts` guarda tudo que o jogo lembra numa chave só do navegador, em partes. Quem já lê e escreve texto usa `gaveta.comoArmazenamento`.
  Nada disso pode ir para registro, relatório ou foto: diz onde o jogador está e onde escolheu morar.
- `JogoReal.dia` recebe o dia, a hora e o dinheiro; a tela mostra em cima do mapa pequeno e no menu.
- `src/tela/lugares.css` diz onde fica cada coisa por cima da rua e quanto pode crescer.
- Para conferir: `IMONT_CONSULTA='?mundo' node ferramentas/foto-jogo.mjs mundoUnico` e `lugares`.

## Cenário que quebra

Tudo que o carro pode derrubar é declarado em `src/quebra/reacoes.ts`: massa, base, energia para soltar e jeito de quebrar.

- Parado, o objeto é um corpo estático e um trecho da malha do cenário. Só vira corpo solto quando a batida passa do limite, e a energia gasta sai do carro.
- `partida.quebra.ouvir((i) => …)` avisa de cada batida: ponto, força, energia e material. `i.noCarro` traz o ponto e o lado do golpe nas medidas do carro, para marcar a lataria.
- Mapa que carrega aos pedaços: `Mundo.por` e `Mundo.tirarObjeto` na física, `quebra.esquecer` no que caiu e `quebrados.registrar` e `largar` no desenho.
- `Montador.peca(nome, x, z, desenhar)` diz de que objeto é o que se desenha; o nome e o lugar têm de ser os mesmos do objeto do mapa.
- Fotos em sequência: `CENA=nova,placa node ferramentas/foto-jogo.mjs quebra`. Custo por quadro: `node ferramentas/foto-jogo.mjs custoQuebra`.
