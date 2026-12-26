import { scriviU32, u32 } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import type { Narc } from "../core/narc.ts";
import type { Opzioni } from "./opzioni.ts";

const FATTORI = { normale: 1, veloce: 0.75, velocissima: 0.5 } as const;
/** Ogni curva: 101 valori, l'esperienza totale per i livelli 0-100. */
const DIM_CURVA = 101 * 4;

/** Riduce l'esperienza richiesta. Modifica `narc.file`. */
export function velocizzaEsperienza(narc: Narc, velocita: Opzioni["esperienza"]): void {
  if (velocita === "normale") return;
  const fattore = FATTORI[velocita];
  narc.file = narc.file.map((curva) => {
    if (curva.length !== DIM_CURVA) {
      throw new ErroreRom("formato_inatteso", `Curva esperienza di ${curva.length} byte.`);
    }
    const nuova = curva.slice();
    for (let pos = 0; pos < DIM_CURVA; pos += 4) {
      scriviU32(nuova, pos, Math.round(u32(curva, pos) * fattore));
    }
    return nuova;
  });
}
