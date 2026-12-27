// Il controllo gira in sottofondo: la pagina resta viva anche su un telefono lento.
import { ErroreRom } from "../core/errori.ts";
import { scriviRapporto, type Rapporto } from "./rapporto.ts";

export type Messaggio = { passo: string } | { rapporto: Rapporto } | { errore: string; codice: string | null };

const manda = (m: Messaggio) => self.postMessage(m);
self.onmessage = async ({ data }: MessageEvent<Blob>) => {
  try {
    manda({ rapporto: await scriviRapporto(data, (passo) => manda({ passo })) });
  } catch (e) {
    console.error(e);
    manda({ errore: String(e), codice: e instanceof ErroreRom ? e.codice : null });
  }
};
