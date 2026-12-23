/** Quem atende: posto, borracharia, lavagem, vizinhança e o amigo que socorre. */
export const SERVICOS: Record<string, readonly string[]> = {
  'posto.oi': ['Opa! Completa ou só molha?', 'Boa! Etanol, gasolina ou conversa?', 'Encosta mais, que a mangueira não é elástica.'],
  'posto.seco': ['Olha, esse tanque aí tava pedindo socorro.', 'Chegou no cheiro. No cheiro do cheiro.', 'Mais uma quadra e você vinha a pé com o galão.'],
  'posto.cheio': ['Cheio! Agora é só não olhar o preço.', 'Tá até a boca. Passa devagar no quebra-molas pra não derramar.'],
  'posto.pouco': ['Vinte reais? Vou pôr com conta-gotas.', 'Pronto. Dá pra ir até ali e quase voltar.'],

  'pneu.oi': ['Esse pneu aí tá mais murcho que festa sem gaita.', 'Dá pra ver daqui que ele tá puxando. Carro ou carroça?', 'Encosta. O compressor é velho mas tem fôlego.'],
  'pneu.certo': ['Agora sim. Vai rodar que nem sabonete em tábua.', 'Na medida. Nem pipoca, nem polenta.'],
  'pneu.cheio': ['Quarenta e cinco? Vai quicar que nem bola de bingo.', 'Tá duro que é uma pedra. Você que pediu, hein.'],
  'pneu.murcho': ['Assim mole? Vai afundar até em rua de asfalto.'],

  'lavagem.oi': ['Bah, de que estrada saiu isso? Tem planta nascendo no para-lama.', 'Encosta aí. Fecha o vidro. Sério, fecha o vidro.', 'Lavo por fora, por dentro e a consciência é por sua conta.'],
  'lavagem.pronto': ['Pronto. Dá pra pentear o cabelo na porta.', 'Tá brilhando que até o vizinho fechou a cortina.', 'Limpo. Agora evita valeta, pomba e conversa fiada.'],

  'vizinho.garagem': ['Ô do carro! Essa garagem tem dono, e o dono quer sair!', 'Tá bonito aí na frente da minha garagem. Quer que eu traga um café também?', 'Eu tinha consulta às três. Agora tenho às quatro, por tua causa.', 'Vou contar até dez. Começo do sete.'],
  'vizinho.calcada': ['Agora a calçada é estacionamento? Vou estacionar a vó na rua, então.', 'Passa o carrinho de bebê por cima do capô ou por baixo?', 'Calçada é de quem anda, piá. Desce daí.'],
  'vizinho.faixa': ['A faixa é pra gente atravessar, não é tapete.', 'Que zebra bonita. Pena que tem um carro em cima.'],
  'vizinho.meio': ['Quer que eu asfalte em volta pra você ficar aí?', 'A rua é pública, mas não precisa ficar no meio dela.'],
  'vizinho.contramao': ['Tá na contramão, querido. Ou o resto do mundo tá.', 'Esse aí estacionou pelo espelho.'],

  'bira.seco': ['Ficou sem gasolina? No CENTRO? Tô levando um galão e uma piada.', 'Não acredito. Fica aí que eu vou. Vou devagar, pra te ensinar.', 'Tanque vazio de novo? Isso aí tem um ponteirinho no painel, sabia?'],
  'bira.chegou': ['Pronto, dez litros e a minha dignidade. A tua eu não achei.', 'Taí. São quarenta pilas: vinte da gasolina e vinte do vexame.'],
  'bira.oi': ['Fala, artista. O que quebrou hoje?', 'Lá vem você. Já separei a chave de fenda e a paciência.'],
  'bira.batida': ['Me contaram que encostou num carro. Foi de amor?', 'Bateu? Traz aqui. Serviço de ouro, preço de lata.'],

  'ivo.oi': ['Tá livre? Tô com um pepino aqui, e não é da salada.', 'Ô, preciso de você. Rapidinho. Rapidinho de restaurante, umas duas horas.'],
  'ivo.bom': ['É por isso que eu te contratei. Isso e porque ninguém mais veio.', 'Serviço limpo. Hoje tem marmita com ovo em cima.', 'Trabalhou bem. Não espalha que eu elogiei.'],
  'ivo.ruim': ['Rapaz do céu. O cliente viu. O cliente VIU.', 'Eu sou calmo. Pergunta pra qualquer um. Eles tão mentindo.', 'Isso aí vai sair da tua gorjeta e do meu sono.'],

  'espera.longa': ['Tô criando raiz aqui na calçada.', 'Você vem hoje ou eu já posso votar aqui?', 'Um moço me perguntou se eu era estátua.', 'Esfriou, escureceu na minha alma e nada de você.'],
  'espera.oi': ['Tô aqui na frente. De casaco. Todo mundo tá de casaco, mas eu tô acenando.', 'Já desci. Já tô na calçada. Já tô com frio.', 'Tô pronto. Isso nunca acontece, aproveita.'],
};
