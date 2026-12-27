// Accende le comodità scelte. Si parte sempre dai file già cambiati dal resto della creazione, perché alcune parti di
// codice sono in comune: per esempio, in Nero e Bianco la corsa e i negozi stanno nello stesso overlay.
import { u32, type Byte } from "../core/binario.ts";
import type { Codice } from "../core/codice.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Rom } from "../core/nds.ts";
import { cambiaOverlay } from "../core/overlay.ts";
import type { Pezzo } from "../core/patch.ts";
import {
  applica, barreVeloci, corsaQuarta, corsaQuinta, mnDimenticabili, mnDimenticabiliQuinta, mtInfinite, testiQuarta, testiQuinta, type Ritocco,
} from "../dati/comodita.ts";
import { passeggiata, puntiQuarta } from "../giochi/comodita.ts";
import type { Profilo } from "../giochi/profili.ts";
import { giaCosi, type Extra } from "./opzioni.ts";

export interface EsitoComodita {
  /** Quelle messe nella ROM. */
  fatte: Extra[];
  /** Volute, ma in questa ROM il codice non è quello previsto. */
  mancate: Extra[];
}
/** Una comodità: modifiche al codice principale e a qualche overlay. Null se il codice non è quello previsto. */
interface Lavoro {
  extra: Extra;
  principale: Ritocco[] | null;
  overlay?: { numero: number; cambia: (codice: Byte) => Ritocco[] | null };
}

/** Diamante e Perla tengono la velocità del testo in un altro punto della scheda. */
const velocitaTesto = (codice: string) => (/^[AD]/.test(codice) ? 0x25 : 0x29);

function lavori(profilo: Profilo, codice: Codice, base: number): Lavoro[] {
  const { dati } = codice;
  if (profilo.generazione === 5) {
    return [
      { extra: "mn", principale: mnDimenticabiliQuinta(dati) },
      { extra: "testi", principale: testiQuinta(dati, base) },
      { extra: "corsa", principale: [], overlay: { numero: passeggiata(profilo.codice), cambia: corsaQuinta } },
    ];
  }
  const punti = puntiQuarta(profilo.codice);
  const [inLotta, posizione] = punti.mnInLotta;
  return [
    { extra: "mn", principale: mnDimenticabili(dati, punti.mn), overlay: { numero: inLotta, cambia: (c) => mnDimenticabili(c, [posizione]) } },
    { extra: "mt", principale: mtInfinite(dati, punti.mt) },
    { extra: "corsa", principale: corsaQuarta(dati, profilo.regione) },
    { extra: "testi", principale: testiQuarta(dati, velocitaTesto(profilo.codice)) },
    { extra: "barre", principale: [], overlay: { numero: punti.lotta, cambia: barreVeloci } },
  ];
}

/**
 * Aggiorna `modifiche` e `altri`; `nelCodice` va chiuso insieme al resto del codice principale.
 * Con `toccaCodice` falso il codice principale deve restare com'è: si mettono solo le comodità che non lo usano.
 */
export async function mettiComodita(
  rom: Rom, profilo: Profilo, codice: Codice, voluti: readonly Extra[], modifiche: Map<number, Byte>, altri: Pezzo[], toccaCodice = true,
): Promise<EsitoComodita & { nelCodice: Pezzo[] }> {
  const esito: EsitoComodita & { nelCodice: Pezzo[] } = { fatte: [], mancate: [], nelCodice: [] };
  const daFare = lavori(profilo, codice, u32(rom.intestazione, 0x28));
  for (const { extra, principale, overlay } of daFare) {
    if (!voluti.includes(extra) || giaCosi(extra, profilo.generazione)) continue;
    if (!principale || (!toccaCodice && principale.length > 0)) {
      esito.mancate.push(extra);
      continue;
    }
    if (overlay) {
      const fatto = await prova(() => cambiaOverlay(rom, overlay.numero, (c) => {
        const ritocchi = overlay.cambia(c);
        return ritocchi && applica(c, ritocchi);
      }, { modifiche, altri }));
      if (!fatto) {
        esito.mancate.push(extra);
        continue;
      }
      modifiche.set(fatto.id, fatto.dati);
      const vecchio = altri.findIndex((p) => p.inizio === fatto.voce.inizio);
      altri.splice(vecchio < 0 ? altri.length : vecchio, vecchio < 0 ? 0 : 1, fatto.voce);
    }
    esito.nelCodice.push(...principale.map(([pos, dati]) => ({ inizio: codice.inizio + pos, dati: dati as Byte })));
    esito.fatte.push(extra);
  }
  return esito;
}

/** Un overlay che manca o non si apre vale come "non è quello previsto". */
async function prova<T>(fai: () => Promise<T>): Promise<T | null> {
  try {
    return await fai();
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}
