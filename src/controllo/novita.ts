// Prova tutte le novità insieme su una ROM vera e dice quali entrano. Per quelle che mancano aggiunge il minimo che serve a
// capire perché: quante volte compare ogni forma attesa e poche decine di byte attorno al punto previsto.
import { leggiCodice } from "../core/codice.ts";
import { u32 } from "../core/binario.ts";
import { ispeziona } from "../core/ispezione.ts";
import { modello, trovaTutti } from "../core/thumb.ts";
import { puntiQuarta } from "../giochi/comodita.ts";
import { generaRom } from "../random/genera.ts";
import { DIFFICOLTA, giaCosi, NOMI_EXTRA, PREDEFINITE, type Opzioni } from "../random/opzioni.ts";
import { mancate } from "../random/riepilogo.ts";
import { TESTI } from "../i18n/lingua.ts";
import type { Verifica } from "./formati.ts";

/** Byte da mostrare prima e dopo un punto. */
const [PRIMA, DOPO] = [16, 32];
/** Pezzi brevi di istruzioni: se compaiono quasi sempre zero o più volte, la forma cercata è diversa in quella versione. */
const FORME: Record<4 | 5, Record<string, string>> = {
  4: {
    "scarpe (Sinnoh)": "28 1C 0C 24", "scarpe (Johto)": "30 1C 0C 24",
    "velocità del testo": "08 B5 BL 00 28 01 D1 08 20 08 BD", "disegno del testo": "BL 02 28 F9 D0 10 BD",
  },
  5: { "controllo delle MN": "01 D1 01 20 70 47 59 1C 09 06", "attese del testo": "03 01 FE FC" },
};

export async function controllaNovita(file: Blob, verifica: Verifica, nota: (testo: string) => void): Promise<void> {
  const { rom, profilo } = await ispeziona(file);
  const voci = TESTI.it.novita.voci;
  const accese = NOMI_EXTRA.filter((e) => !giaCosi(e, profilo.generazione) && !(e === "box" && profilo.generazione === 5));
  const opzioni: Opzioni = { ...PREDEFINITE, ...DIFFICOLTA.normale, extra: accese, starter: "equilibrati", regali: true, seme: "0000C0DE" };
  const { rom: nuova, riepilogo: r } = await generaRom(file, opzioni);
  verifica("Creata e riletta con tutte le novità", (await ispeziona(nuova)).profilo.codice === profilo.codice, `${nuova.size} byte`);

  const no = mancate(r);
  const dettagli: Partial<Record<(typeof accese)[number], string>> = {
    scambi: `${r.altri.scambi?.elenco.length ?? 0} scambi${r.altri.scambi?.nomiVecchi ? ", qualche dialogo resta com'era" : ""}`,
    oggetti: `${r.altri.oggetti?.quanti ?? 0} oggetti, ${r.altri.oggetti?.mt.length ?? 0} MT`,
    abilita: r.abilita ? [65, 66, 67].map((n) => r.abilita![n]).join(", ") : "nomi non trovati",
  };
  for (const e of accese) verifica(voci[e].nome, !no.includes(e), dettagli[e] ?? "", true);
  if (no.length === 0) return;

  const { dati } = await leggiCodice(rom);
  nota(`       Codice principale: ${dati.length} byte, caricato a ${u32(rom.intestazione, 0x28).toString(16)}`);
  for (const [nome, forma] of Object.entries(FORME[profilo.generazione])) {
    const trovati = trovaTutti(dati, modello(forma));
    nota(`       Forma "${nome}": ${trovati.length} (${trovati.slice(0, 6).map((p) => p.toString(16)).join(" ")})`);
  }
  if (profilo.generazione === 4) {
    const { mt, mn } = puntiQuarta(profilo.codice);
    const punti = [...(no.includes("mt") && mt !== null ? [mt] : []), ...(no.includes("mn") ? mn : [])];
    for (const p of punti) nota(`       ${p.toString(16)}: ${esadecimale(dati.subarray(Math.max(0, p - PRIMA), p + DOPO))}`);
  }
}
const esadecimale = (d: Uint8Array) => Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
