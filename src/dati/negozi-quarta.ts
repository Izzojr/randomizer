// Negozi di Diamante, Perla e Platino. Gli elenchi stanno nel codice principale e non possono allungarsi:
// la merce nuova prende il posto di messaggi e Ball speciali nelle città, e di messaggi e strumenti X al
// Centro Commerciale. Se qualcosa non è come previsto non si tocca niente.
import { scriviU16, u16, u32, type Byte } from "../core/binario.ts";
import { BASE } from "../core/codice.ts";
import type { Narc } from "../core/narc.ts";
import type { Pezzo } from "../core/patch.ts";
import type { ProfiloQuarta } from "../giochi/profili.ts";
import { PREZZI, PREZZO_EVOLUZIONI, type MerceVoluta, type NegozioNuovo } from "./negozi.ts";

const FINE = 0xffff;
const ULTIMO_STRUMENTO = 467;
const MASSIMO = 40;
const messaggio = (id: number) => id >= 137 && id <= 148;
const ball = (id: number) => id >= 1 && id <= 16;
const strumentoX = (id: number) => id >= 55 && id <= 62;

/** Banchi secondari delle città, nell'ordine del gioco: numero dell'elenco e strumenti, dal più utile. */
const CITTA: readonly (readonly [number, readonly number[]])[] = [
  [0, [155, 50]], [1, [155, 50, 149]], [2, [155, 50, 251]], [3, [158, 50, 249, 243]], [5, [158, 50, 275, 241]],
  [6, [158, 50, 275, 242]], [7, [158, 50, 157, 238]], [14, [158, 50, 157, 268]], [16, [158, 50, 234, 270]],
  [15, [158, 50, 234, 270]], [17, [50, 158]], [18, [158, 157, 50, 234, 270, 275, 220, 297]],
];
/** Centro Commerciale di Rupepoli: banco del primo piano (messaggi) e del secondo (strumenti X). */
const CENTRO_COMMERCIALE = [9, 10];
const QUANTI = 19;

/** Prezzi originali di quattro strumenti lontani tra loro: se tornano, i numeri dei file sono quelli giusti. */
const PREZZI_NOTI = [[57, 500], [84, 2100], [235, 2100], [252, 2100]] as const;
/** Gli strumenti da `primoVuoto` al 134 non hanno dati, quindi i file dei successivi sono più indietro. */
const DOPO_IL_VUOTO = 135;
const fileDi = (id: number, primoVuoto: number) => (id < primoVuoto ? id : id - DOPO_IL_VUOTO + primoVuoto);

export function rifornisciQuarta(
  codice: { inizio: number; dati: Byte }, oggetti: Narc, { puntatore, primoVuoto }: Omit<ProfiloQuarta["negozi"], "strumenti">,
  { riforniti, evoluzioni }: MerceVoluta,
): { pezzi: Pezzo[]; elenco: NegozioNuovo[]; evoluzioni: NegozioNuovo[] } | null {
  const { inizio, dati } = codice;
  const indirizzo = (pos: number) => (pos >= 0 && pos + 4 <= dati.length ? u32(dati, pos) - BASE : -1);
  const tabella = indirizzo(puntatore);
  const banco = (n: number): { pos: number; merce: number[] } | null => {
    const pos = tabella < 0 ? -1 : indirizzo(tabella + n * 4);
    if (pos < 0 || pos % 2 !== 0) return null;
    const merce: number[] = [];
    for (let p = pos; ; p += 2) {
      if (p + 2 > dati.length || merce.length > MASSIMO) return null;
      const id = u16(dati, p);
      if (id === FINE) return merce.length > 0 ? { pos, merce } : null;
      if (id < 1 || id > ULTIMO_STRUMENTO) return null;
      merce.push(id);
    }
  };
  const banchi = Array.from({ length: QUANTI }, (_, n) => banco(n));
  const prezzoDi = (id: number) => oggetti.file[fileDi(id, primoVuoto)];
  if (banchi.some((b) => !b) || PREZZI_NOTI.some(([id, prezzo]) => !prezzoDi(id) || u16(prezzoDi(id)!, 0) !== prezzo)) return null;
  // Nelle città il banco secondario vende solo messaggi e Ball speciali.
  if (CITTA.some(([n]) => banchi[n]!.merce.some((id) => !messaggio(id) && !ball(id)))) return null;

  const pezzi: Pezzo[] = [];
  const esponi = (n: number, merce: readonly number[]) => {
    const nuova = new Uint8Array(merce.length * 2);
    merce.forEach((id, i) => scriviU16(nuova, i * 2, id));
    pezzi.push({ inizio: inizio + banchi[n]!.pos, dati: nuova });
  };
  const conPrezzo = (id: number, prezzo: number) => {
    const voce = prezzoDi(id)!.slice();
    scriviU16(voce, 0, prezzo);
    oggetti.file[fileDi(id, primoVuoto)] = voce;
    return { id, prezzo };
  };

  const daVendere = [...evoluzioni];
  const vendite: NegozioNuovo[] = [];
  for (const n of CENTRO_COMMERCIALE) {
    const messi: number[] = [];
    const merce = banchi[n]!.merce.map((id) => {
      const nuovo = messaggio(id) || strumentoX(id) ? daVendere.shift() : undefined;
      if (nuovo !== undefined) messi.push(nuovo);
      return nuovo ?? id;
    });
    if (messi.length === 0) continue;
    esponi(n, merce);
    vendite.push({ negozio: `sinnoh${n}`, oggetti: messi.map((id) => conPrezzo(id, PREZZO_EVOLUZIONI)) });
  }
  const elenco = !riforniti ? [] : CITTA.map(([n, voluta]) => {
    // Se c'è più posto del previsto, in fondo resta la merce di prima.
    const merce = [...new Set([...voluta, ...banchi[n]!.merce])].slice(0, banchi[n]!.merce.length);
    esponi(n, merce);
    return { negozio: `sinnoh${n}`, oggetti: merce.filter((id) => voluta.includes(id)).map((id) => conPrezzo(id, PREZZI[id]!)) };
  });
  return { pezzi, elenco, evoluzioni: vendite };
}
