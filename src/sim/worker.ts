/// <reference lib="webworker" />
/**
 * Worker da simulação. É a "fonte da verdade" do mundo.
 * No marco 1 ele gera o terreno e o cenário e mantém o relógio do mundo;
 * nos próximos marcos passa a simular as pessoas em ticks fixos.
 */
import type { MsgDaSim, MsgParaSim } from '../shared/protocolo';
import { gerarCenario, gerarTerreno } from './mundo/terreno';

declare const self: DedicatedWorkerGlobalScope;

/** Ticks de simulação por segundo de jogo em velocidade 1x. */
const TICKS_POR_SEGUNDO = 10;

let velocidade = 1;
let tempo = 0; // segundos de jogo
let intervalo: ReturnType<typeof setInterval> | null = null;

function enviar(msg: MsgDaSim, transferir: Transferable[] = []): void {
  self.postMessage(msg, transferir);
}

function iniciarRelogio(): void {
  if (intervalo) clearInterval(intervalo);
  let ultimo = performance.now();
  intervalo = setInterval(() => {
    const agora = performance.now();
    tempo += ((agora - ultimo) / 1000) * velocidade;
    ultimo = agora;
    enviar({ tipo: 'quadro', tempo });
  }, 1000 / TICKS_POR_SEGUNDO);
}

self.onmessage = (ev: MessageEvent<MsgParaSim>) => {
  const msg = ev.data;
  try {
    if (msg.tipo === 'criarMundo') {
      const terreno = gerarTerreno(msg.config);
      const cenario = gerarCenario(terreno, msg.config);
      // Copiamos os arrays para poder transferir sem perder a cópia do worker.
      const t = {
        ...terreno,
        alturas: terreno.alturas.slice(),
        biomas: terreno.biomas.slice(),
        aguaDoce: terreno.aguaDoce.slice(),
      };
      enviar({ tipo: 'mundoPronto', config: msg.config, terreno: t, cenario }, [
        t.alturas.buffer,
        t.biomas.buffer,
        t.aguaDoce.buffer,
        cenario.arvores.buffer,
        cenario.pedras.buffer,
        cenario.arbustos.buffer,
      ]);
      tempo = 0;
      iniciarRelogio();
    } else if (msg.tipo === 'velocidade') {
      velocidade = msg.valor;
    }
  } catch (e) {
    enviar({ tipo: 'erro', mensagem: e instanceof Error ? e.message : String(e) });
  }
};
