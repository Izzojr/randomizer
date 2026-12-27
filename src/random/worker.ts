import { codiceErrore } from "../core/errori.ts";
import type { Lingua } from "../i18n/lingua.ts";
import { ispeziona } from "../core/ispezione.ts";
import { leggiIcone, type Icone } from "../dati/icone.ts";
import type { Atlante } from "./atlante.ts";
import { generaRom } from "./genera.ts";
import { linkPartita, SITO } from "./invito.ts";
import type { Extra, Opzioni } from "./opzioni.ts";
import { mancate, testoBoss, testoRiepilogo } from "./riepilogo.ts";

export interface Richiesta {
  file: Blob;
  opzioni: Opzioni;
}
export interface Istruzioni { riepilogo: string; boss: string }
export type Risposta =
  | { percento: number }
  | { ok: true; rom: Blob; istruzioni: Record<Lingua, Istruzioni>; codice: string; gioco: string; atlante: Atlante; icone: Icone | null; mancate: Extra[] }
  | { ok: false; errore: string };

self.onmessage = async ({ data }: MessageEvent<Richiesta>) => {
  let risposta: Risposta;
  let percento = 0;
  const avanza = (parte: number) => {
    const ora = Math.floor(parte * 100);
    if (ora > percento) self.postMessage({ percento: percento = ora } satisfies Risposta);
  };
  try {
    const { rom, profilo, riepilogo, atlante } = await generaRom(data.file, data.opzioni, avanza);
    // Le icone sono un di più: se non si leggono, la partita si segue lo stesso.
    const icone = await ispeziona(data.file).then((originale) => leggiIcone(originale.rom, profilo)).catch(() => null);
    const link = linkPartita(SITO, profilo.codice, riepilogo.codice);
    const scrivi = (lingua: Lingua) => ({ riepilogo: testoRiepilogo(riepilogo, lingua, link), boss: testoBoss(riepilogo, lingua) });
    risposta = {
      ok: true, rom, codice: riepilogo.codice, gioco: profilo.codice, istruzioni: { it: scrivi("it"), en: scrivi("en") }, atlante, icone, mancate: mancate(riepilogo),
    };
  } catch (errore) {
    console.error(errore);
    risposta = { ok: false, errore: codiceErrore(errore) };
  }
  self.postMessage(risposta);
};
