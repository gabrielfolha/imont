/** Passageiros: o que dizem ao entrar, no caminho e na chegada, por temperamento. */
export const PASSAGEIROS: Record<string, readonly string[]> = {
  // vale para todo mundo
  'corrida.susto': ['Opa! Segura aí, piá.', 'Devagar com o andor.', 'Meu pescoço ficou lá na esquina.', 'Isso foi freio ou foi muro?', 'Eita. Já engoli o chiclete.'],
  'corrida.batida': ['Isso aí fez barulho de dinheiro.', 'Encostou. Encostou, sim, eu senti.', 'Foi só um carinho, né? Diz que foi só um carinho.', 'Bah. Agora ficou com cara de carro usado.'],
  'corrida.rapido': ['Vamos chegar antes de ter saído, desse jeito.', 'A pressa é tua ou é minha?', 'Esse trecho é de quarenta, hein.'],
  'corrida.devagar': ['Uma senhora com carrinho de feira acabou de passar a gente.', 'Vamos indo, vamos indo.', 'Dá pra acelerar, a rua não morde.'],
  'corrida.desvio': ['Ué, não era pra lá?', 'Esse caminho é novo pra mim.', 'Tá me levando pra conhecer a cidade?'],
  'corrida.enjoo': ['Abre um pouquinho o vidro.', 'Tô olhando pro horizonte. Tá tudo bem.', 'Fala comigo de coisa que não seja comida.'],
  'corrida.acordou': ['Hã? Quem? Já chegou?', 'Eu não tava dormindo. Tava descansando o olho.'],
  'corrida.conversa': ['Será que chove?', 'Esse centro mudou bastante, né?', 'Tá fazendo um frio que só por Deus.', 'O sinaleiro daqui demora mais que consulta.'],
  'corrida.celular': ['Larga esse celular, criatura!', 'Olha a rua. A rua, piá!', 'A mensagem espera. O poste não.', 'Dirige ou digita, os dois não dá.'],
  'corrida.oi': ['Boa! É você mesmo? A foto do aplicativo te favorece.', 'Oi, oi. Posso ir na frente?', 'Opa, tudo certo? Toca pra lá.', 'Bom dia. Ou boa tarde. Hoje eu já me perdi.'],
  'corrida.fim.5': ['Cinco estrelas, e olha que eu não dou nem pra minha sogra.', 'Bah, corrida boa. Dava até pra tomar chimarrão no caminho.', 'Chegamos inteiros e cedo. Assim eu acostumo.', 'Tá de parabéns. Fica com o troco, daí.'],
  'corrida.fim.4': ['Foi bem, foi bem. Só faltou a balinha.', 'Quase perfeito. Quase.', 'Quatro estrelas. A quinta eu guardo pra quem acerta todas as esquinas.'],
  'corrida.fim.3': ['Chegamos. É o que dá pra dizer.', 'Já andei com pior. Com meu cunhado, por exemplo.', 'Três estrelas, uma pra cada susto.'],
  'corrida.fim.2': ['Vou contar essa corrida na janta. Não vai ser elogio.', 'Olha, eu volto a pé, tá? Preciso pisar no chão.', 'Duas estrelas: uma por sair e outra por parar.'],
  'corrida.fim.1': ['Uma estrela, e é porque o aplicativo não aceita zero.', 'Vou acender uma vela pra quem entrar aqui depois.', 'Nunca mais reclamo de ônibus.'],

  'corrida.apressado.oi': ['Vai, vai, vai! Eu explico no caminho.', 'Tô atrasado desde terça. Toca!', 'Se der pra chegar ontem, melhor.'],
  'corrida.apressado.devagar': ['Meu amigo, até a minha vó tá buzinando pra nós.', 'Eu tô vendo a grama crescer ali na praça.', 'Tem alguém empurrando ou o carro tá indo sozinho?', 'O relógio anda. Nós é que não.'],
  'corrida.apressado.conversa': ['Quanto falta? E agora?', 'Eu falei que chegava às duas. Não falei de que dia.', 'Se perguntarem, o pneu furou, tá? Combinado?', 'Já mandei mensagem dizendo que tô chegando. Faz uma hora.'],
  'corrida.apressado.susto': ['Isso! Assim que eu gosto!', 'Aí sim! Agora repete na próxima.', 'Senti o banco. Bom sinal.'],
  'corrida.apressado.celular': ['Tá mandando mensagem? Manda dizer que eu tô chegando!', 'Celular é na chegada, homem! Digo, pessoa! Vai!'],

  'corrida.medroso.oi': ['Vai com calma que eu tenho carnê pra pagar.', 'O cinto tá bom? E o de trás? E o teu?', 'Pode ir pela sombra e pela direita. E devagar.'],
  'corrida.medroso.susto': ['Ai, minha Nossa Senhora da Terceira Marcha!', 'Eu desço aqui! Mentira, não desço. Mas quase.', 'Meu coração subiu pro porta-luvas.', 'Ui! Eu vi a vida passar. Tava meio parada.'],
  'corrida.medroso.rapido': ['Quarenta tá ótimo. Trinta tá melhor. Vinte é um sonho.', 'Tá correndo de quem?', 'Eu tô freando daqui e não tá adiantando.'],
  'corrida.medroso.conversa': ['Olha o cachorro. Lá longe, mas olha.', 'Aquele ali vai abrir a porta. Todo mundo abre a porta.', 'Eu só ando de carro porque o cavalo morreu.', 'Tá verde, mas confere.'],
  'corrida.medroso.batida': ['Eu sabia! Eu sonhei com isso!', 'Bateu! Ninguém se mexe! Tá todo mundo vivo?'],

  'corrida.falante.oi': ['Oi! Deixa eu te contar uma coisa que aconteceu agorinha.', 'Que bom que é você. O último motorista não falava nada, um horror.'],
  'corrida.falante.conversa': [
    'Aí eu falei pra ela: se é cuca de uva, não pode ter banana. Pode?', 'Minha prima casou com o ex da outra prima. O Natal é um evento.', 'Eu sei de uma história dessa casa aí, mas não posso contar. Era uma vez...',
    'Meu vizinho comprou uma gaita. Eu comprei um tampão de ouvido.', 'Sabe quanto tá o quilo da costela? Senta. Ah, já tá sentado.', 'Fiz pinhão ontem. Três panelas. Somos em dois.', 'Meu guapeca tem mais consulta marcada que eu.',
    'Eu não sou de falar da vida dos outros. Mas a da frente ali...', 'Já te contei do bingo? Então, eu tava por uma. Por uma!',
  ],
  'corrida.falante.susto': ['Ui, perdi o fio da meada. Onde é que eu tava? Ah, na prima.', 'Calma, que essa história tem dois finais!'],

  'corrida.sonolento.oi': ['Dobrei o plantão. Me acorda quando chegar, daí.', 'Se eu roncar, finge que é o motor.', 'Boa... noite. Dia. Isso.'],
  'corrida.sonolento.acordou': ['O paciente fugiu?! Ah. É o carro.', 'Quem morreu? Ninguém? Então por que freou?', 'Tava sonhando que eu dormia. Obrigado, viu.', 'Hã? Eu levo sem açúcar.'],
  'corrida.sonolento.susto': ['Agora não durmo mais. Parabéns.', 'Me empresta um travesseiro ou uma rua reta.'],
  'corrida.sonolento.batida': ['Que foi isso? O despertador?', 'Eu pago a corrida pra dormir e ganho um terremoto.'],

  'corrida.desconfiado.oi': ['Placa confere. Rosto... mais ou menos. Vamos.', 'Já compartilhei a corrida com sete pessoas. Só avisando.'],
  'corrida.desconfiado.desvio': ['Por aqui, é? Interessante. Muito interessante.', 'Tô vendo no mapa que a gente tá passeando.', 'Anotei a rua. E a hora. E a tua cara.', 'Quarteirão bonito. É a segunda vez que eu vejo.'],
  'corrida.desconfiado.conversa': ['Esse aplicativo te paga por metro ou por volta?', 'Você sempre foi motorista? Não precisa responder. Mas eu reparei que não respondeu.', 'Por que o rádio tá desligado? O que você não quer que eu ouça?'],

  'corrida.enjoado.oi': ['Aviso logo: comi três pastéis. Curva, só com carinho.', 'Tô bem. Se eu ficar verde, me avisa.'],
  'corrida.enjoado.enjoo': ['Os pastéis tão conversando entre si.', 'Vira devagar, que eu viro junto.', 'Tem saquinho? Pergunta de curiosidade.', 'Pensa em coisa parada. Um poste. Uma montanha.', 'Se eu ficar quieto, para o carro.'],
  'corrida.enjoado.susto': ['Ô! O de queijo quase saiu pra ver a rua.', 'Freia igual quem fecha geladeira, por favor.'],
  'corrida.enjoado.conversa': ['Que cheirinho é esse? Não fala. Não quero saber.', 'Vim de ônibus semana passada. Peço desculpas ao ônibus.'],

  'corrida.entendido.oi': ['Bonito carro. A embreagem tá alta, né? Eu senti daqui.', 'Trabalhei vinte anos com câmbio. Finge que eu não tô aqui.'],
  'corrida.entendido.conversa': ['Essa marcha aí tá pedindo a de cima.', 'Escuta esse barulhinho. Ou é a bieleta ou é o meu joelho.', 'No meu tempo não tinha direção mole. Tinha braço.', 'Troca o óleo com cinco mil. Não confia no manual, confia em mim.', 'Na subida, ouve o motor. Ele fala. O meu xingava.'],
  'corrida.entendido.susto': ['Isso aí come pastilha, viu.', 'Coitado do coxim.', 'Freio se faz com o pé, não com a perna inteira.'],
  'corrida.entendido.rapido': ['Motor frio, pé frio. Regra de ouro.', 'O pneu tá cantando, e ele é desafinado.'],
  'corrida.entendido.batida': ['Isso sai com polimento. E com oração.', 'Pelo som foi para-choque. Mi bemol.'],

  'corrida.calado.oi': ['Oi.', 'Boa.'],
  'corrida.calado.susto': ['Hm.', 'Opa.', '(suspiro)'],
  'corrida.calado.batida': ['Bateu.', 'Hm. Bateu.'],
  'corrida.calado.fim': ['Valeu.', 'Falou.', 'Foi bom conversar com você.'],

  'corrida.gente-boa.oi': ['E aí, campeão! Tá frio, né? Trouxe bergamota, pega uma.', 'Bora lá. Sem pressa, que a vida é curta mas a rua é comprida.'],
  'corrida.gente-boa.conversa': ['Quer uma bergamota? Só não dá pra comer e trocar marcha.', 'Você tá trabalhando muito? Come direito? Dorme?', 'Fim de semana tem costelão. Leva a família, sempre sobra.', 'Dirigir na cidade é igual jogar truco: metade é cara de pau.'],
  'corrida.gente-boa.susto': ['Acontece! Acontece com todo mundo. Menos com esse tanto.', 'Relaxa, eu tava precisando acordar mesmo.'],
  'corrida.gente-boa.batida': ['Foi nada. Quem viu, viu, quem não viu não precisa saber.', 'Lata a gente desamassa. Vamos embora.'],

  'embarque.fugiu': ['Ô! Eu tava com a mão na porta!', 'Ei, ei, ei! Esqueceu de mim!', 'É pra correr atrás? É academia agora?', 'Volta aqui, piá!'],
  'embarque.andar': ['Tá, eu vou até aí. Caminhar faz bem, dizem.', 'Precisava parar em outro município?', 'Já vou, já vou. Leva um tempinho, tô de chinelo.'],
  'embarque.longe': ['Tô te vendo aí longe. Chega mais, que eu não tenho binóculo.', 'É aqui na frente. Aqui, ó. Tô abanando a mão.', 'Vai ficar aí parado? Eu tô aqui!'],
  'embarque.torto': ['Parou no meio da rua, é? Tá bom, entro correndo.', 'Entrei. Foi emocionante.', 'Tem gente buzinando. É pra nós.'],
  'desembarque.longe': ['Deixa, eu desço aqui e termino a pé.', 'Vou descer. Daqui eu já vejo o lugar, com boa vontade.', 'Tá bom aqui. Não tá, mas tá.'],
  'desembarque.meio': ['Desço no meio da rua, então. Que nem galinha.', 'Segura o trânsito aí que eu vou atravessar com dignidade.'],
};
