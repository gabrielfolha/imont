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
- Espelhos: o do motorista mostra 21 graus e o do passageiro 30, com a lateral do carro na beirada. Na ré, o direito baixa um pouco só nos carros modernos (`BAIXAM`, em `src/tela/retrovisores.ts`). O rodízio entre eles e a câmera está em `src/tela/rodizio.ts`.
- Mouse: um clique na rua prende o ponteiro, a pé e ao volante, e Esc solta (`src/jogo/entrada.ts`).
- Para conferir: `node ferramentas/foto-jogo.mjs cameraRe`, `espelhosDistancia`, `medirRe` e `mouse`, ou `conferirRe` para tudo numa ida só.

## Mapa e destino

- M, um clique no mapa pequeno ou no do celular abre a cidade inteira (`src/tela/mapa-cheio/`), e o jogo espera. Clicar num lugar ou numa rua marca o destino.
- `src/historia/guia.ts` guarda o destino e o caminho, que se refaz quando ele sai dele: de carro na mão certa, a pé sem mão. `src/real/mapa-na-cidade.ts` liga tudo ao jogo.
- Para conferir: `IMONT_CONSULTA='?cidade' node ferramentas/foto-jogo.mjs mapaDestino`.

## Cidade

O jogo se passa em Pato Branco (PR), montada só com dados abertos:

- Ruas, mão única, semáforos e parte dos nomes de comércio: OpenStreetMap (ODbL).
- Contornos de prédios: OpenStreetMap, Google Open Buildings v3 e Microsoft Global ML Building Footprints (ODbL).
- Altura de cada prédio: medida no Google Open Buildings 2.5D Temporal, de 2023 (CC BY 4.0).
- Cor de cada telhado: calculada de cenas do CBERS-4A, do INPE (CC BY-SA 3.0).
- Andares, comércio, obras e números das ruas: IBGE (Cadastro Nacional de Endereços, Censo 2022). Os números entram só como faixas por trecho (`ferramentas/cidade/numeros.mjs`).
- Relevo: Copernicus DEM GLO-30.

Os nomes de comércio são os de verdade, em letra comum e sem logotipo, e passam antes por `ferramentas/cidade/letreiros.mjs`, que tira nome de gente e lugar sensível.
Os lugares da história (restaurante, posto e mercado das missões) são inventados. Fachada, muro e o que há dentro dos prédios são gerados por regra.
Os créditos e as licenças estão em `public/CREDITOS.txt`.

- Convenção: metros, Y para cima, leste = +X, norte = -Z. A origem é o meio do centro.
- `public/cidade/` guarda os blocos de 200 m (`b_<i>_<j>.json`), o relevo e o índice. O jogo não chama nenhum serviço de fora.
- `src/real/formato.ts` descreve os blocos; `src/real/consulta.ts` responde altura, piso, rua mais perto, sentido e prédios num ponto.
- Para refazer os blocos, com as fontes numa pasta fora do repositório: `baixar.mjs` e `baixar-medido.mjs` (uma vez), depois `preparar.mjs <pasta> <i0> <j0> <i1> <j1>`, `telhados.mjs` e `horizonte.mjs`, todos de `ferramentas/cidade/`. O começo de cada arquivo diz como usar.

## Tanque, pneus e posto

- `src/fisica/tanque.ts` diz quanto o motor gasta. `CHEIO` é o ritmo: quantos segundos dura um tanque de quem dirige sem pressa, uns três dias de jogo.
- `src/cuidado.ts` liga tanque, pneus e bolso à tela, igual em qualquer mapa: quem chama só entrega o que está em `Rua`.
- `src/jogo/posto.ts` tem preços, libras, vazamento e falas; `src/jogo/posses.ts` guarda o que sobrou na parte `posses` da gaveta.
- O posto e o mercado da história são inventados: `ferramentas/cidade/preparar.mjs` reserva o lote de cada um (`indice.lotes`) e põe o prédio nele.

## Mundo único

O jogo abre direto na cidade, sem escolha de fase (`src/mundo-unico.ts`). As fases antigas abrem com `?fases` no endereço.

- `src/unico.ts` põe o menu, a garagem, os ajustes e as teclas por cima da cidade, por um ponto só (`JogoReal.porCima`).
- `src/jogo/gaveta.ts` guarda tudo que o jogo lembra numa chave só do navegador, em partes. Quem já lê e escreve texto usa `gaveta.comoArmazenamento`.
  Nada disso pode ir para registro, relatório ou foto: diz onde o jogador está e onde escolheu morar.
- `src/historia/` é o dia do personagem: acordar, trabalhar, atender quem chama e dormir. `dia.ts` tem as regras, `rotina.ts` o que a tecla F faz a pé, `comeco.ts` de onde a vida continua. O restaurante entra por `trabalho.ts`.
- `JogoReal.dia` recebe o dia, a hora e o dinheiro; a tela mostra em cima do mapa pequeno e no menu.
- `src/tela/lugares.css` diz onde fica cada coisa por cima da rua e quanto pode crescer.
- Para conferir: `IMONT_CONSULTA='?mundo' node ferramentas/foto-jogo.mjs mundoUnico` e `lugares`. Com `IMONT_LIMITE=900`, `diaInteiro` joga do menu até dormir sem ninguém no teclado e diz em que etapa parou.

## Cenário que quebra

Tudo que o carro pode derrubar é declarado em `src/quebra/reacoes.ts`: massa, base, energia para soltar e jeito de quebrar.

- As coisas da calçada estão em `src/mapa/coisas.ts` e as árvores em `src/mapa/arvores.ts`: a espécie e o porte dizem a grossura do tronco, e a grossura e a dureza da madeira dizem quanto ele aguenta.
- Parado, o objeto é um corpo estático e um trecho da malha do cenário. Só vira corpo solto quando a batida passa do limite, e a energia gasta sai de quem bateu, seja o carro do jogador ou outro da rua.
- Quem se soltou fica na camada `arrancado`: o carro sente. A camada `solto` é de gente caída, que ele não sente.
- `partida.quebra.ouvir((i) => …)` avisa de cada batida no cenário: `i.objeto`, ponto, força, energia, material e `i.quem`, o carro que bateu. As mesmas batidas entram em `mundo.impactos`, de onde a frota tira as marcas da lataria.
- `quebra.resta(objeto)` diz o que ainda é obstáculo dele: inteiro, o toco e o que ficou caído, ou nada.
- `Quebra` só depende de `Mundo`, e cada objeto é a própria referência dele no mapa, sem índice. Mapa que carrega aos pedaços: `Mundo.por` e `Mundo.tirarObjeto` na física, `quebra.esquecer` no que caiu e `quebrados.registrar` e `largar` no desenho.
- `Malha.peca(nome, x, z, desenhar)` diz de que objeto é o que se desenha; o nome e o lugar têm de ser os mesmos do objeto do mapa.
- Na cidade, o obreiro desenha árvore, poste, placa e coisa de calçada dentro das malhas do bloco e manda junto a lista do que está solto (`src/real/soltas.ts`). `src/real/rua-que-quebra.ts` dá corpo ao que está a menos de 60 m de quem joga e desenha de novo, sozinha, só a que alguém acertou. O que caiu continua caído enquanto a página estiver aberta, mesmo que o bloco saia e volte. Semáforo, abrigo de ônibus, muro e grade dos lotes ainda não caem.
- Fotos em sequência: `CENA=nova,placa node ferramentas/foto-jogo.mjs quebra`. Custo por quadro: `node ferramentas/foto-jogo.mjs custoQuebra`. Nas ruas da cidade, com `IMONT_CONSULTA='?cidade'`: `quebraCidade` e `custoQuebraCidade`.
