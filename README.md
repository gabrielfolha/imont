# iMont

Protótipo de jogo de estacionar carro, com física em baixa velocidade e cenário brasileiro.
Roda no navegador com Three.js e Jolt Physics.

    pnpm install
    pnpm dev      # http://localhost:5199
    pnpm test

Os carros do jogo são criações próprias e não têm relação com nenhuma montadora.

## Enxergar

- Câmera de ré: `src/jogo/guias-re.ts` tira as guias dos ângulos das rodas da frente, `src/tela/lente-re.ts` é a grande-angular e
  `src/tela/olho-da-re.ts` acha na tampa de trás de cada carro o lugar de onde o para-choque aparece embaixo. Carro novo não precisa de nada.
- Espelhos: o do motorista mostra 21 graus e o do passageiro 30, com a lateral do carro na beirada. O rodízio entre eles e a câmera está em `src/tela/rodizio.ts`.
- Mouse: um clique na rua prende o ponteiro, a pé e ao volante, e Esc solta (`src/jogo/entrada.ts`).
- Para conferir: `node ferramentas/foto-jogo.mjs cameraRe`, `espelhosDistancia`, `medirRe` e `mouse`, ou `conferirRe` para tudo numa ida só.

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

- As coisas da calçada estão em `src/mapa/coisas.ts` e as árvores em `src/mapa/arvores.ts`: a espécie e o porte dizem a grossura do tronco, e a grossura e a dureza da madeira dizem quanto ele aguenta.
- Parado, o objeto é um corpo estático e um trecho da malha do cenário. Só vira corpo solto quando a batida passa do limite, e a energia gasta sai de quem bateu, seja o carro do jogador ou outro da rua.
- Quem se soltou fica na camada `arrancado`: o carro sente. A camada `solto` é de gente caída, que ele não sente.
- `partida.quebra.ouvir((i) => …)` avisa de cada batida no cenário: `i.objeto`, ponto, força, energia, material e `i.quem`, o carro que bateu. As mesmas batidas entram em `mundo.impactos`, de onde a frota tira as marcas da lataria.
- `quebra.resta(objeto)` diz o que ainda é obstáculo dele: inteiro, o toco e o que ficou caído, ou nada.
- `Quebra` só depende de `Mundo`, e cada objeto é a própria referência dele no mapa, sem índice. Mapa que carrega aos pedaços: `Mundo.por` e `Mundo.tirarObjeto` na física, `quebra.esquecer` no que caiu e `quebrados.registrar` e `largar` no desenho.
- `Malha.peca(nome, x, z, desenhar)` diz de que objeto é o que se desenha; o nome e o lugar têm de ser os mesmos do objeto do mapa.
- Fotos em sequência: `CENA=nova,placa node ferramentas/foto-jogo.mjs quebra`. Custo por quadro: `node ferramentas/foto-jogo.mjs custoQuebra`.
