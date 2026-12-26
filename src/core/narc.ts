import { allinea, ascii, scriviU32, u16, u32, type Byte } from "./binario.ts";
import { ErroreRom } from "./errori.ts";
import type { Intervallo } from "./nds.ts";

export interface Narc {
  originale: Byte;
  file: Byte[];
  btaf: number;
  gmif: number;
  /** Posizioni nell'archivio originale. */
  intervalli: Intervallo[];
}

const nonValido = (motivo: string) => new ErroreRom("narc_non_valido", motivo);

export function apriNarc(dati: Byte): Narc {
  if (dati.length < 16 || ascii(dati, 0, 4) !== "NARC") throw nonValido("Firma NARC assente.");
  if (u32(dati, 8) !== dati.length) throw nonValido("Dimensione NARC non coerente.");

  const blocchi = new Map<string, Intervallo>();
  let pos = u16(dati, 12);
  for (let i = 0; i < u16(dati, 14); i++) {
    if (pos + 8 > dati.length) throw nonValido("Blocco incompleto.");
    const fine = pos + u32(dati, pos + 4);
    if (fine < pos + 8 || fine > dati.length) throw nonValido("Dimensione blocco non valida.");
    blocchi.set(ascii(dati, pos, pos + 4), { inizio: pos, fine });
    pos = fine;
  }
  const btaf = blocchi.get("BTAF");
  const gmif = blocchi.get("GMIF");
  if (!btaf || !gmif || !blocchi.has("BTNF")) throw nonValido("Blocco NARC mancante.");
  // La riscrittura fa crescere GMIF: nulla deve trovarsi dopo.
  if (gmif.fine !== dati.length) throw nonValido("Dati dopo il blocco GMIF.");
  if (btaf.fine - btaf.inizio < 12) throw nonValido("Tabella BTAF incompleta.");

  // I due byte alti sono riservati: conta solo la parte bassa.
  const numero = u16(dati, btaf.inizio + 8);
  if (btaf.inizio + 12 + numero * 8 > btaf.fine) throw nonValido("Tabella BTAF non coerente.");

  const intervalli: Intervallo[] = [];
  for (let i = 0; i < numero; i++) {
    const voce = btaf.inizio + 12 + i * 8;
    const inizio = gmif.inizio + 8 + u32(dati, voce);
    const fine = gmif.inizio + 8 + u32(dati, voce + 4);
    if (inizio > fine || fine > gmif.fine) throw nonValido(`Intervallo non valido: file ${i}.`);
    intervalli.push({ inizio, fine });
  }
  return {
    originale: dati,
    file: intervalli.map((x) => dati.slice(x.inizio, x.fine)),
    btaf: btaf.inizio,
    gmif: gmif.inizio,
    intervalli,
  };
}

/**
 * Restituisce l'archivio con il contenuto attuale di `narc.file`.
 * Se nessuna dimensione cambia, struttura e riempimento restano quelli originali.
 */
export function salvaNarc(narc: Narc): Byte {
  const { file, originale, intervalli, btaf, gmif } = narc;
  if (file.length !== intervalli.length) {
    throw new ErroreRom("modifica_non_valida", "Il numero di file del NARC non può cambiare.");
  }

  if (file.every((f, i) => f.length === intervalli[i]!.fine - intervalli[i]!.inizio)) {
    const risultato = originale.slice();
    file.forEach((f, i) => risultato.set(f, intervalli[i]!.inizio));
    return risultato;
  }

  const base = gmif + 8;
  const totale = file.reduce((somma, f) => somma + allinea(f.length, 4), base);
  const risultato = new Uint8Array(totale).fill(0xff);
  risultato.set(originale.subarray(0, base));
  let pos = base;
  file.forEach((f, i) => {
    risultato.set(f, pos);
    scriviU32(risultato, btaf + 12 + i * 8, pos - base);
    scriviU32(risultato, btaf + 16 + i * 8, pos - base + f.length);
    pos += allinea(f.length, 4);
  });
  scriviU32(risultato, gmif + 4, totale - gmif);
  scriviU32(risultato, 8, totale);
  return risultato;
}
