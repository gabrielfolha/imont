import { joinRoom } from 'trystero';
import type { Chaves } from './codigo';
import { CABEM, MAIOR, type Ouvinte, type Transporte } from './transporte';

/** O nome sob o qual as salas deste jogo se encontram nos retransmissores. */
const JOGO = 'jogo-de-cidade-1';
/**
 * Os retransmissores públicos por onde um acha o outro. Basta um em comum de pé, e por isso são cinco, de donos diferentes.
 * Todos têm de usar a mesma lista. Conferidos em dezembro de 2026: abrem em menos de 1,5 s e devolvem 15 recados seguidos.
 */
const RETRANSMISSORES = ['wss://relay.ditto.pub', 'wss://relay.snort.social', 'wss://relay.primal.net', 'wss://relay.angor.io', 'wss://relay.nostr.net'];
/** O canal dos estados: os dois lados o abrem com o mesmo número, e nada se combina de novo. */
const CANAL = 77;
/** Com mais que isto por mandar, em bytes, a ligação está engasgada: o estado de agora é jogado fora, porque o próximo já vem. */
const ENTALADO = 16_384;

/**
 * Jogador ligado direto a jogador, sem servidor do jogo. Retransmissores públicos só servem para um achar o outro, e o
 * que passa por eles vai cifrado com a senha da sala. Este arquivo só é baixado quando alguém entra numa sala.
 */
export function abrirDireto({ sala, senha }: Chaves, ouvinte: Ouvinte): Transporte {
  const sujeito = joinRoom({ appId: JOGO, password: senha, identity: 'none', maxUsers: CABEM, relayConfig: { urls: RETRANSMISSORES } }, sala);
  const canais = new Map<string, RTCDataChannel>();
  const eventos = sujeito.makeAction<string>('ev');
  const estados = sujeito.makeAction<ArrayBuffer>('es');
  eventos.onReceive(({ byteLength }) => byteLength <= MAIOR.evento * 3);
  estados.onReceive(({ byteLength }) => byteLength <= MAIOR.estado);
  eventos.onMessage((texto, { peerId }) => ouvinte.evento(peerId, texto));
  estados.onMessage((dados, { peerId }) => ouvinte.estado(peerId, dados));

  sujeito.onPeerJoin(({ peerId }) => {
    const { connection } = sujeito.getPeers()[peerId] ?? {};
    if (connection) {
      try {
        const c = connection.createDataChannel('estados', { negotiated: true, id: CANAL, ordered: false, maxRetransmits: 0 });
        c.binaryType = 'arraybuffer';
        c.onmessage = ({ data }: MessageEvent<unknown>) => data instanceof ArrayBuffer && ouvinte.estado(peerId, data);
        canais.set(peerId, c);
      } catch {
        // sem o canal à parte, os estados vão pelo dos eventos
      }
    }
    ouvinte.entrou(peerId);
  });
  sujeito.onPeerLeave(({ peerId }) => {
    canais.get(peerId)?.close();
    canais.delete(peerId);
    ouvinte.saiu(peerId);
  });
  sujeito.onError(({ code }) => {
    if (code === 'room-full') ouvinte.falhou('cheia');
    else if (code === 'peer-connect-failed') ouvinte.falhou('sem-caminho');
    else if (code === 'relay-failed') ouvinte.falhou('sem-ajuda');
  });

  const nada = () => undefined;
  return {
    estado(dados, para) {
      for (const id of para === null ? Object.keys(sujeito.getPeers()) : [para]) {
        const c = canais.get(id);
        if (c?.readyState === 'open') {
          if (c.bufferedAmount < ENTALADO) c.send(dados as Uint8Array<ArrayBuffer>);
        } else void estados.send(dados.slice().buffer, { target: id }).catch(nada);
      }
    },
    evento(texto, para) {
      void eventos.send(texto, { target: para }).catch(nada);
    },
    sair() {
      for (const c of canais.values()) c.close();
      void sujeito.leave().catch(nada);
    },
  };
}
