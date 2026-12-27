import { allinea, leggi, scriviU32, u16, u32, uguali, type Byte } from "./binario.ts";
import { ErroreRom } from "./errori.ts";
import { aggiornaCrc, leggiFile, type Intervallo, type Rom } from "./nds.ts";

const DIM_FIRMA_RSA = 0x88;

export interface Pezzo {
  inizio: number;
  dati: Byte;
}

/**
 * Crea la ROM modificata senza caricare in memoria quella originale: il
 * risultato è un Blob che alterna parti originali e pezzi nuovi.
 *
 * Un file che non cresce resta al suo posto, e anche uno che cresce se basta il vuoto che
 * lo separa dal successivo. Altrimenti va nello spazio vuoto in fondo, ma sempre prima
 * dell'area DSi: in modalità DS la cartuccia non la lascia leggere e il gioco si blocca.
 * Un archivio troppo grande per quello spazio resta dov'è: in fondo ci va il piccolo file che lo segue.
 */
export async function costruisciRom(
  rom: Rom,
  modifiche: ReadonlyMap<number, Byte>,
  /** Modifiche in punti fissi, fuori dai file: per esempio la tabella degli overlay. */
  altri: readonly Pezzo[] = [],
): Promise<Blob> {
  const pezzi: Pezzo[] = [...altri];
  const intestazione = rom.intestazione.slice();
  let intestazioneCambiata = false;
  const spazio = await spazioLibero(rom);
  let libero = spazio.inizio;

  const tutte = new Map(modifiche);
  const spostati = new Set<number>();
  for (const [id, dati] of modifiche) {
    const vicino = await vicinoDaSpostare(rom, id, dati.length);
    if (vicino === null) continue;
    spostati.add(vicino);
    if (!tutte.has(vicino)) tutte.set(vicino, await leggiFile(rom, vicino));
  }

  for (const [id, dati] of [...tutte].sort((a, b) => a[0] - b[0])) {
    const vecchi = await leggiFile(rom, id);
    const daSpostare = spostati.has(id);
    if (!daSpostare && uguali(vecchi, dati)) continue;

    const { inizio, fine } = rom.fat[id]!;
    let nuovoInizio = inizio;
    if (daSpostare || (dati.length > vecchi.length && !(await entraSulPosto(rom, fine, inizio + dati.length, spostati)))) {
      nuovoInizio = libero;
      await verificaVuoto(rom, nuovoInizio, nuovoInizio + dati.length, spazio.fine);
      libero = allinea(nuovoInizio + dati.length, 0x200);
      scriviU32(intestazione, 0x80, nuovoInizio + dati.length);
      intestazioneCambiata = true;
    }
    pezzi.push({ inizio: nuovoInizio, dati });
    // Se ha preso il posto del vicino, quello che ne resta torna a essere riempimento.
    const dopo = seguente(rom, fine);
    const resto = nuovoInizio + dati.length;
    if (nuovoInizio === inizio && dopo !== null && spostati.has(dopo) && resto > rom.fat[dopo]!.inizio && resto < rom.fat[dopo]!.fine) {
      pezzi.push({ inizio: resto, dati: new Uint8Array(rom.fat[dopo]!.fine - resto).fill(0xff) });
    }

    if (nuovoInizio !== inizio || dati.length !== vecchi.length) {
      const voce = new Uint8Array(8);
      scriviU32(voce, 0, nuovoInizio);
      scriviU32(voce, 4, nuovoInizio + dati.length);
      pezzi.push({ inizio: rom.fatInizio + id * 8, dati: voce });
    }
  }

  if (intestazioneCambiata) {
    aggiornaCrc(intestazione);
    pezzi.push({ inizio: 0, dati: intestazione });
  }
  return componi(rom.blob, pezzi);
}

/** Inizio dell'area DSi, oppure null se il gioco non ne ha una. */
export function inizioAreaDsi(rom: Rom): number | null {
  const h = rom.intestazione;
  const inizio = u16(h, 0x92) * 0x80000;
  return h[0x12]! & 2 && inizio > 0 ? inizio : null;
}

/** Spazio vuoto dopo tutto ciò che la ROM dichiara di usare in modalità DS. */
async function spazioLibero(rom: Rom): Promise<Intervallo> {
  const h = rom.intestazione;
  let inizio = u32(h, 0x80) + DIM_FIRMA_RSA;
  for (const f of rom.fat) inizio = Math.max(inizio, f.fine);
  const areaDsi = inizioAreaDsi(rom);
  // Contenuti DSi senza un inizio dichiarato: si resta oltre la dimensione totale scritta a 0x210.
  if (h[0x12]! & 2 && areaDsi === null) inizio = Math.max(inizio, u32(await leggi(rom.blob, 0x210, 0x214), 0));
  const capienza = 0x20000 * 2 ** h[0x14]!;
  return { inizio: allinea(inizio, 0x200), fine: Math.min(capienza, areaDsi ?? capienza) };
}

/** Byte vuoti tra la fine di un file e l'inizio del successivo: il file può crescere solo di tanto. */
export async function margine(rom: Rom, fine: number): Promise<number> {
  let limite = u32(rom.intestazione, 0x80);
  for (const f of rom.fat) if (f.inizio >= fine) limite = Math.min(limite, f.inizio);
  // I file sono allineati a 512 byte: oltre non è riempimento.
  limite = Math.min(limite, fine + 0x200);
  if (limite <= fine) return 0;
  const occupato = (await leggi(rom.blob, fine, limite)).findIndex((b) => b !== 0xff);
  return occupato < 0 ? limite - fine : occupato;
}

/** Primo file che inizia da qui in poi. */
function seguente(rom: Rom, da: number): number | null {
  let trovato: number | null = null;
  rom.fat.forEach((f, id) => {
    if (f.inizio >= da && f.fine > f.inizio && (trovato === null || f.inizio < rom.fat[trovato]!.inizio)) trovato = id;
  });
  return trovato;
}

/** Posto da lasciare ai file che crescono sempre, come squadre e script. */
const RISERVA = 0x80000;
/** Nella quinta generazione in fondo ci sono meno di 300 KB: un archivio più grande di così non ci sta. */
const GRANDE = 0x40000;
const VICINO_PICCOLO = 0x8000;
const RISERVA_VICINO = 0x20000;

/**
 * Se un archivio grande non può crescere né al suo posto né in fondo, il file che lo segue: spostando quello, che
 * è piccolo, si libera lo spazio. In Nero e Nero 2 serve agli script, seguiti da un archivio di circa 10 KB.
 */
async function vicinoDaSpostare(rom: Rom, id: number, lunghezza: number): Promise<number | null> {
  const { inizio, fine } = rom.fat[id]!;
  if (lunghezza < GRANDE || await entraSulPosto(rom, fine, inizio + lunghezza) || await entraInFondo(rom, lunghezza + RISERVA)) return null;
  const vicino = seguente(rom, fine);
  if (vicino === null || ![...rom.percorsi.values()].includes(vicino)) return null;
  const suo = rom.fat[vicino]!;
  const daSolo = rom.fat.every((f, i) => i === vicino || f.fine <= suo.inizio || f.inizio >= suo.fine);
  if (!daSolo || suo.fine - suo.inizio > VICINO_PICCOLO) return null;
  if (!await entraSulPosto(rom, fine, inizio + lunghezza, new Set([vicino]))) return null;
  return await entraInFondo(rom, suo.fine - suo.inizio + RISERVA_VICINO) ? vicino : null;
}

async function entraInFondo(rom: Rom, lunghezza: number): Promise<boolean> {
  const { inizio, fine } = await spazioLibero(rom);
  return inizio + lunghezza <= fine && await vuoto(rom, inizio, inizio + lunghezza);
}

/** Vero se il file può diventare lungo così, al suo posto o in fondo, senza togliere spazio agli altri. */
export async function puoCrescere(rom: Rom, id: number, lunghezza: number): Promise<boolean> {
  const { inizio, fine } = rom.fat[id]!;
  return await entraSulPosto(rom, fine, inizio + lunghezza) || await entraInFondo(rom, lunghezza + RISERVA) ||
    await vicinoDaSpostare(rom, id, lunghezza) !== null;
}

/** Vero se tra il file e il successivo c'è abbastanza riempimento, contando anche il posto lasciato dai file spostati. */
async function entraSulPosto(rom: Rom, fine: number, nuovaFine: number, spostati: ReadonlySet<number> = new Set()): Promise<boolean> {
  const vuoti = await margine(rom, fine);
  const dopo = seguente(rom, fine);
  if (dopo === null || !spostati.has(dopo) || rom.fat[dopo]!.inizio !== fine + vuoti) return nuovaFine <= fine + vuoti;
  const { fine: liberato } = rom.fat[dopo]!;
  return nuovaFine <= liberato + await margine(rom, liberato);
}

async function verificaVuoto(rom: Rom, inizio: number, fine: number, limite: number): Promise<void> {
  if (fine > limite) {
    throw new ErroreRom("spazio_esaurito", "Non c'è più spazio leggibile in modalità DS.");
  }
  if (!await vuoto(rom, inizio, fine)) {
    throw new ErroreRom("spazio_esaurito", `Lo spazio a 0x${inizio.toString(16)} non è vuoto.`);
  }
}

async function vuoto(rom: Rom, inizio: number, fine: number): Promise<boolean> {
  // Una ROM accorciata può finire prima: la parte mancante è vuota per definizione.
  const dati = await leggi(rom.blob, Math.min(inizio, rom.blob.size), Math.min(fine, rom.blob.size));
  const riempimento = dati[0] ?? 0;
  return (riempimento === 0xff || riempimento === 0) && dati.every((b) => b === riempimento);
}

function componi(originale: Blob, pezzi: Pezzo[]): Blob {
  const parti: BlobPart[] = [];
  let pos = 0;
  for (const p of pezzi.sort((a, b) => a.inizio - b.inizio)) {
    if (p.inizio < pos) {
      throw new ErroreRom("modifica_non_valida", "Due modifiche si sovrappongono.");
    }
    parti.push(originale.slice(pos, p.inizio));
    const mancanti = p.inizio - Math.max(pos, originale.size);
    if (mancanti > 0) parti.push(new Uint8Array(mancanti).fill(0xff));
    parti.push(p.dati);
    pos = p.inizio + p.dati.length;
  }
  parti.push(originale.slice(pos));
  return new Blob(parti, { type: "application/octet-stream" });
}
