// Soldi che si vincono lottando. Da Nero in poi ogni allenatore ha il suo premio nella scheda; prima dipende dalla classe
// dell'allenatore, con una tabella nel codice della lotta. In tutti i giochi: premio × 4 × livello dell'ultimo Pokémon.
import { ErroreRom } from "../core/errori.ts";
import { scriviU16, u16, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { Rom } from "../core/nds.ts";
import { cambiaOverlay, segnaOverlay } from "../core/overlay.ts";
import type { Pezzo } from "../core/patch.ts";
import { overlayDellaLotta } from "./cambi.ts";

/** Un byte per allenatore nella scheda. */
const [POSTO_PREMIO, MASSIMO_SCHEDA] = [17, 255];
/** Nella quarta generazione il messaggio della vincita ha cinque cifre: con la Monetamuleto si raddoppia ancora. */
const MASSIMO_CLASSE = 124;
const cresciuto = (premio: number, volte: number, massimo: number) => Math.max(premio, Math.min(massimo, Math.round(premio * volte)));

/** Quinta generazione: cambia la scheda di tutti gli allenatori. */
export function alzaPremiQuinta(record: Narc, volte: number): void {
  record.file.forEach((scheda, id) => {
    if (scheda.length <= POSTO_PREMIO || scheda[POSTO_PREMIO] === 0) return;
    const nuova = scheda.slice();
    nuova[POSTO_PREMIO] = cresciuto(scheda[POSTO_PREMIO]!, volte, MASSIMO_SCHEDA);
    record.file[id] = nuova;
  });
}

/**
 * Premi delle classi di Sinnoh in ordine, dai due protagonisti in poi (pokeplatinum di pret). Johto comincia con le
 * stesse classi e cambia più avanti; lì ogni premio è preceduto dal numero della classe, e i numeri poi saltano.
 */
const SINNOH = [
  0, 0, 4, 4, 4, 4, 4, 8, 4, 8, 4, 8, 8, 8, 6, 12, 12, 12, 4, 8, 16, 16, 2, 16, 15, 15, 8, 20, 2, 8, 8, 30, 40, 40, 50, 50, 14, 16, 10, 15, 15, 12,
  4, 4, 1, 1, 8, 5, 12, 8, 8, 30, 6, 15, 15, 8, 8, 6, 6, 10, 5, 5, 30, 25, 30, 30, 30, 30, 30, 50, 14, 10, 20, 10, 30, 30, 30, 30, 30, 30, 8, 8, 18,
  8, 10, 18, 45, 20, 20, 10, 30, 30, 30, 30, 30, 25, 25, 0, 10,
];
/** Quante classi di fila devono tornare per dire che la tabella è quella: trenta numeri uguali non capitano per caso. */
const FIRMA = 30;
/** Nelle altre versioni qualche classe può valere un po' di più o di meno: basta che poi l'elenco riprenda. */
const RIPRENDE = 3;
const PREMIO_PIU_ALTO = 60;
/** Le classi di Johto, che sono 129: la tabella finisce quando un numero è troppo alto o si ripete. */
const CLASSI = 129;

/** Dove stanno i premi, uno per uno: byte uno dopo l'altro (Sinnoh) o coppie classe-premio (Johto). Null se non è chiaro. */
export function puntiPremi(codice: Uint8Array): { passo: 1 | 4; punti: number[] } | null {
  const trovati: { passo: 1 | 4; punti: number[] }[] = [];
  for (let p = 0; p + FIRMA <= codice.length; p++) {
    if (codice[p] !== 0) continue;
    if (SINNOH.every((v, i) => i >= FIRMA || codice[p + i] === v)) {
      let quanti = FIRMA;
      const torna = (i: number) => i >= SINNOH.length || codice[p + i] === SINNOH[i];
      while (quanti < SINNOH.length && (torna(quanti)
        || (codice[p + quanti]! <= PREMIO_PIU_ALTO && Array.from({ length: RIPRENDE }, (_, k) => quanti + 1 + k).every(torna)))) quanti++;
      trovati.push({ passo: 1, punti: Array.from({ length: quanti }, (_, i) => p + i) });
    } else if (p % 2 === 0 && p + FIRMA * 4 <= codice.length && SINNOH.every((v, i) => i >= FIRMA || (u16(codice, p + i * 4) === i && u16(codice, p + i * 4 + 2) === v))) {
      const punti: number[] = [];
      const viste = new Set<number>();
      for (let q = p; q + 4 <= codice.length; q += 4) {
        const classe = u16(codice, q);
        if (classe >= CLASSI || viste.has(classe) || u16(codice, q + 2) > PREMIO_PIU_ALTO) break;
        viste.add(classe);
        punti.push(q + 2);
      }
      trovati.push({ passo: 4, punti });
    }
  }
  return trovati.length === 1 ? trovati[0]! : null;
}

export function alzaPremi(codice: Byte, volte: number): Byte | null {
  const trovati = puntiPremi(codice);
  if (!trovati) return null;
  const nuovo = codice.slice();
  for (const p of trovati.punti) {
    if (trovati.passo === 1) nuovo[p] = cresciuto(codice[p]!, volte, MASSIMO_CLASSE);
    else scriviU16(nuovo, p, cresciuto(u16(codice, p), volte, MASSIMO_CLASSE));
  }
  return nuovo;
}

/** Quarta generazione: la tabella sta nel codice della lotta. Vero se è stata trovata e cambiata. */
export async function alzaPremiQuarta(rom: Rom, volte: number, modifiche: Map<number, Byte>, altri: Pezzo[]): Promise<boolean> {
  const trovati: NonNullable<Awaited<ReturnType<typeof cambiaOverlay>>>[] = [];
  for (const numero of await overlayDellaLotta(rom)) {
    try {
      const fatto = await cambiaOverlay(rom, numero, (codice) => alzaPremi(codice, volte), { modifiche, altri });
      if (fatto) trovati.push(fatto);
    } catch (e) {
      if (!(e instanceof ErroreRom)) throw e;
    }
  }
  if (trovati.length !== 1) return false;
  segnaOverlay(trovati[0]!, modifiche, altri);
  return true;
}
