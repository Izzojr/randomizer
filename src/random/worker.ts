import { ErroreRom } from "../core/errori.ts";
import type { Lingua } from "../i18n/lingua.ts";
import { generaRom } from "./genera.ts";
import type { Opzioni } from "./opzioni.ts";
import { testoBoss, testoRiepilogo } from "./riepilogo.ts";

export interface Richiesta {
  file: Blob;
  opzioni: Opzioni;
}
export interface Istruzioni { riepilogo: string; boss: string }
export type Risposta =
  | { ok: true; rom: Blob; istruzioni: Record<Lingua, Istruzioni>; codice: string; gioco: string }
  | { ok: false; errore: string };

self.onmessage = async ({ data }: MessageEvent<Richiesta>) => {
  let risposta: Risposta;
  try {
    const { rom, profilo, riepilogo } = await generaRom(data.file, data.opzioni);
    const scrivi = (lingua: Lingua) => ({ riepilogo: testoRiepilogo(riepilogo, lingua), boss: testoBoss(riepilogo, lingua) });
    risposta = {
      ok: true, rom, codice: riepilogo.codice, gioco: profilo.codice, istruzioni: { it: scrivi("it"), en: scrivi("en") },
    };
  } catch (errore) {
    console.error(errore);
    risposta = { ok: false, errore: errore instanceof ErroreRom ? errore.codice : "sconosciuto" };
  }
  self.postMessage(risposta);
};
