// Ogni parte del controllo gira in sottofondo, per conto suo: la pagina resta viva anche su un telefono lento.
import { ErroreRom } from "../core/errori.ts";
import { scriviParte, type Parte, type Rapporto } from "./rapporto.ts";

export type Messaggio = { fatta: Rapporto } | { errore: string; codice: string | null };

const manda = (m: Messaggio) => self.postMessage(m);
self.onmessage = async ({ data: { file, parte } }: MessageEvent<{ file: Blob; parte: Parte }>) => {
  try {
    manda({ fatta: await scriviParte(file, parte) });
  } catch (e) {
    console.error(e);
    manda({ errore: String(e), codice: e instanceof ErroreRom ? e.codice : null });
  }
};
