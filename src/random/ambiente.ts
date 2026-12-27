// Chi è "di casa" in ogni zona, ricavato dal gioco stesso: una grotta si riconosce da chi ci vive in origine e dalle zone
// che le somigliano. Così Budew non finisce in una grotta solo perché, come Zubat, è di tipo Veleno.
import { u16, type Byte } from "../core/binario.ts";
import { inAcqua, posti, raro } from "../dati/incontri.ts";
import { tipiVeri, type Specie } from "../dati/specie.ts";
import type { Famiglie } from "./famiglie.ts";

export interface Ambiente {
  /** Da 0 (di casa) a 1 (non c'entra niente). */
  estraneo(s: Specie, zona: number): number;
  /** Ha un tipo comune da quelle parti. */
  diCasa(s: Specie, zona: number): boolean;
}

const TIPI = 17;
/** Un incontro raro dice meno su com'è fatta la zona. */
const PESO_RARO = 0.3;
/** Quota di incontri da cui un tipo non è più estraneo, e da cui è proprio di casa. */
const PRESENTE = 0.07;
const COMUNE = 0.15;
/** Sotto questa somiglianza due zone non hanno niente in comune. */
const SIMILI = 0.78;

const somiglianza = (a: readonly number[], b: readonly number[]) => {
  let [ab, aa, bb] = [0, 0, 0];
  for (let t = 0; t < TIPI; t++) [ab, aa, bb] = [ab + a[t]! * b[t]!, aa + a[t]! ** 2, bb + b[t]! ** 2];
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
};

/** `file`: gli incontri originali, uno per zona. Conta solo chi si incontra a terra. */
export function studiaAmbiente(file: readonly Byte[], specie: readonly Specie[], famiglie: Famiglie): Ambiente {
  const abitanti = new Map<number, Set<number>>();
  const quote = file.map((dati, zona) => {
    const quota = new Array<number>(TIPI).fill(0);
    let totale = 0;
    for (const p of posti(dati)) {
      const s = specie[u16(dati, p.pos) & 0x7ff];
      if (inAcqua(p) || !s || s.id === 0) continue;
      const peso = raro(p) ? PESO_RARO : 1;
      totale += peso;
      for (const t of tipiVeri(s)) quota[t]! += peso;
      const famiglia = famiglie.famiglia[s.id]!;
      abitanti.set(famiglia, (abitanti.get(famiglia) ?? new Set()).add(zona));
    }
    return totale > 0 ? quota.map((q) => q / totale) : null;
  });
  const simili = quote.map((a) => quote.map((b) => (a && b ? somiglianza(a, b) : 0)));
  // I tipi che ci si aspetta: quelli della zona e, con meno peso, quelli delle zone che le somigliano.
  const attesi = simili.map((riga) => {
    const attesa = new Array<number>(TIPI).fill(0);
    let totale = 0;
    riga.forEach((s, zona) => {
      if (s < SIMILI) return;
      const peso = s ** 12;
      totale += peso;
      quote[zona]!.forEach((q, t) => { attesa[t]! += q * peso; });
    });
    return totale > 0 ? attesa.map((q) => q / totale) : null;
  });
  const quotaDi = (zona: number, t: number) => Math.max(attesi[zona]![t]!, quote[zona]![t]!);

  return {
    estraneo(s, zona) {
      if (!attesi[zona]) return 0;
      const tipi = Math.max(...tipiVeri(s).map((t) => 1 - Math.min(1, quotaDi(zona, t) / PRESENTE)));
      // Chi nel gioco vive già da qualche parte sta bene nei posti simili a casa sua.
      const casa = abitanti.get(famiglie.famiglia[s.id]!);
      const lontano = casa ? 1 - Math.min(1, Math.max(...[...casa].map((z) => simili[zona]![z]!)) / SIMILI) : 0;
      return Math.max(tipi, lontano);
    },
    diCasa: (s, zona) => attesi[zona] !== null && attesi[zona] !== undefined && tipiVeri(s).some((t) => quotaDi(zona, t) >= COMUNE),
  };
}
