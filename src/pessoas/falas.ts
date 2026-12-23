/** Frases curtas e bem-humoradas de quem está na rua. Ninguém ofende de verdade. */
const FALAS = {
  susto: ['Ô, barbeiro!', 'Tá com pressa?!', 'Olha por onde anda, meu!', 'Quer me matar do coração?', 'Calma aí, piloto!', 'Eita, quase!'],
  faixa: ['Ô, a faixa é nossa!', 'Bonito lugar pra parar, hein?', 'Vou ter que pular o carro?', 'Dá uma rezinha aí, vai!'],
  sentada: ['Ai, meu cóccix!', 'Ô, meu! Tô aqui, ó!', 'Que é isso, minha gente?', 'Sentei sem querer!', 'Era só ter buzinado!'],
  atropelada: ['Comprou a carta onde?', 'Eu tava aqui o tempo todo!', 'Meu café, rapaz!', 'Vou contar pra sua mãe!', 'Tô inteiro. Você que se cuide!', 'Isso aí é volante, não é enfeite!', 'Na próxima eu vou de ônibus!'],
  descalca: ['Cadê meu chinelo?!', 'Meu chinelo novo, pô!', 'E o meu outro chinelo?'],
  sacola: ['Meus ovos, rapaz!', 'Minha feira foi toda pro chão!', 'O tomate tava caro, viu?'],
  // quem deixa o carro com o manobrista
  chegou: ['Boa noite! A chave tá na mão.', 'Opa! Cuida bem dele, hein?', 'Boa! Reservei no nome da minha sogra.', 'Cheguei! O cheiro tá bom daqui.'],
  chave: ['Ô, meu consagrado! A chave tá aqui!', 'Alguém quer essa chave?', 'Vou estacionar eu mesmo, hein? Mentira, não vou.', 'A comida tá esfriando lá dentro!'],
  jaEntrou: ['Já foi entrando? Gostei da atitude.', 'A chave tava na ignição mesmo.', 'Eita, que pressa! Vai com calma.'],
  espera: ['Sem pressa. Eu falei, mas não é verdade.', 'Noite boa pra esperar. Um pouquinho.', 'Ele vem com o ar já ligado?', 'Comi demais. Vou esperar de pé.'],
  demora: ['Foi fabricar o carro?', 'Meu pastel já tá na digestão.', 'Tô vendo as horas. Várias.', 'Será que ele levou o carro pra passear?'],
  esgotou: ['Vou pedir o cardápio do café da manhã.', 'Já dá pra renovar a CNH aqui fora.', 'Meu neto ia mais rápido. E ele não dirige.', 'Se eu fosse a pé, já tava dormindo!'],
  dentro: ['Vai ficar aí dentro? Quem dirige sou eu, viu?', 'Pode descer, campeão. O carro é meu.', 'Quer carona? Porque o carro é esse.'],
  contente: ['Rapaz, que serviço!', 'Nem deu tempo de reclamar!', 'Voltou mais cheiroso do que foi!', 'Esse aí merece aumento!'],
  demorou: ['Achei que você tinha vendido o carro.', 'Obrigado. Já ia criar raiz.', 'Chegou! Eu já tava dando nome pros pombos.'],
  raspou: ['Esse risco é novo ou é decoração?', 'Meu carro voltou com mais enfeite, é isso?', 'Ele foi sozinho? Porque parece que foi sozinho.', 'Isso aí não sai com cuspe, não.'],
  semGorjeta: ['A gorjeta? Ficou no polimento.', 'Vou te pagar em conselho: olhe o retrovisor.', 'Hoje é por conta da casa. Da minha.'],
  // o carro parado atrapalhando a vizinhança
  olhando: ['Vai ficar aí mesmo?', 'Esse aí parou na fé.', 'Eu não parava aí, não…', 'Nota quatro. E fui bonzinho.', 'Parou olhando pro outro lado?'],
  portao: ['Ô de casa! Quer dizer, ô do carro!', 'Alguém conhece esse carro?', 'De quem é essa beleza aí?', 'Ô, moço! Ô, do carro!'],
  garagem: ['Isso aqui é uma garagem. Eu juro.', 'Tô com o bolo no forno e o carro preso!', 'Meu portão abre pra fora, viu? Abria.', 'Eu só queria ir comprar pão.'],
  prende: ['Meu carro virou recheio de sanduíche!', 'Entrei de carro. Queria sair com ele.', 'Eu saio por onde, pelo teto?'],
  rua: ['A rua é de todo mundo. Até minha.', 'Vou dar a volta no quarteirão por sua causa?', 'Fechou a rua pra festa e nem convidou?'],
  calcada: ['Calçada é pra pé, amigão!', 'Meu carrinho de feira não voa, não!', 'Quer entrar com ele na sala também?'],
  bravo: ['Vou começar a cobrar aluguel!', 'Vou pintar uma vaga em cima do seu capô!', 'Se eu perder o casamento, você vai no meu lugar!', 'Vou chamar minha mãe. Aí você vai ver!', 'Já dei três bom-dias pra esse carro!'],
  sossegou: ['Agora sim! Boa noite.', 'Viu? Cabe todo mundo.', 'Obrigado! Nem doeu.', 'Vou voltar pra novela.', 'Tá perdoado. Dessa vez.'],
} as const;

export type Ocasiao = keyof typeof FALAS;

export const frase = (o: Ocasiao, sorte: () => number): string => FALAS[o][Math.floor(sorte() * FALAS[o].length) % FALAS[o].length]!;
