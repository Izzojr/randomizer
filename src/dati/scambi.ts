// Gli scambi con i personaggi del gioco: che Pokémon vogliono e quale danno.
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import type { Narc } from "../core/narc.ts";
import type { DatiScambi } from "../giochi/luoghi-nascosti.ts";
import { cambiaNomiNellaFrase, CODICI_QUARTA, CODICI_QUINTA } from "./dialoghi.ts";
import { leggiTesto, scriviRighe } from "./testo.ts";
import { componiQuarta, letteraBase, righeQuarta, semeQuarta, senzaFine } from "./testo-quarta.ts";

export interface Scambio { voce: number; chiesto: number; dato: number }
/** Sesso a caso. */
const A_CASO = 0xff;

export function leggiScambi(archivio: Narc, dove: DatiScambi, ultimaSpecie: number): Scambio[] | null {
  const scambi = archivio.file.flatMap((d, voce) => (dove.salta.includes(voce) || d.length < dove.chiesto + 4 ? []
    : [{ voce, chiesto: u32(d, dove.chiesto), dato: u32(d, dove.dato) }]));
  const valida = (s: number) => s >= 1 && s <= ultimaSpecie;
  return scambi.length > 0 && scambi.every((s) => valida(s.chiesto) && valida(s.dato)) ? scambi : null;
}

/** Vero se negli script di questo scambio ci sono i due Pokémon attesi: altrimenti chi gioca vedrebbe il nome sbagliato. */
const negliScript = (script: Narc, dove: DatiScambi, s: Scambio) => (
  dove.script.filter(([file, chiesto, dato]) => {
    const d = script.file[file];
    return d && Math.max(chiesto, dato) + 2 <= d.length && u16(d, chiesto) === s.chiesto && u16(d, dato) === s.dato;
  }));

/** Vero se questo scambio si può cambiare in ogni posto in cui è scritto. */
export const siPuoCambiare = (script: Narc | null, dove: DatiScambi, s: Scambio) => (
  dove.script.length === 0 || (script !== null && negliScript(script, dove, s).length > 0));

/** Scrive il nuovo scambio nell'archivio e, in Nero e Bianco, negli script. */
export function scriviScambio(archivio: Narc, script: Narc | null, dove: DatiScambi, prima: Scambio, dopo: Scambio): void {
  const d = archivio.file[prima.voce]!.slice() as Byte;
  scriviU32(d, dove.dato, dopo.dato);
  scriviU32(d, dove.chiesto, dopo.chiesto);
  if (dove.forma !== undefined && prima.dato !== dopo.dato) scriviU32(d, dove.forma, 0);
  if (dove.sesso !== undefined && prima.dato !== dopo.dato) scriviU32(d, dove.sesso, A_CASO);
  if (dove.sessoChiesto !== undefined && prima.chiesto !== dopo.chiesto && d.length >= dove.sessoChiesto + 4) scriviU32(d, dove.sessoChiesto, 0);
  archivio.file[prima.voce] = d;
  if (!script) return;
  for (const [file, chiesto, dato] of negliScript(script, dove, prima)) {
    const s = script.file[file]!.slice() as Byte;
    scriviU16(s, chiesto, dopo.chiesto);
    scriviU16(s, dato, dopo.dato);
    script.file[file] = s;
  }
}

/** `qualsiasi`: il personaggio accetta qualunque Pokémon, quindi quello chiesto non conta. */
export interface Cambio { prima: Scambio; dopo: Scambio; qualsiasi?: true }
type Nomi = readonly (readonly [number[], number[]])[];

/**
 * Cambia i nomi in ciò che dicono i personaggi. Di ogni file si capisce di quale scambio parla dai nomi che contiene.
 * Se chiede e dà lo stesso Pokémon (il Pikachu di Lt. Surge) i due nomi non si distinguono: si scrive quello da portare.
 * Restituisce i file nuovi e gli scambi di cui si è trovata almeno una frase.
 */
export function cambiaDialoghi(
  testi: Narc, nomi: readonly (readonly number[])[], cambi: readonly Cambio[], dove: DatiScambi, generazione: 4 | 5,
): { file: Map<number, Byte>; trovati: Set<number> } {
  const uscita = { file: new Map<number, Byte>(), trovati: new Set<number>() };
  const [codici, base] = generazione === 4 ? [CODICI_QUARTA, letteraBase]
    : [CODICI_QUINTA, (c: number) => String.fromCharCode(c).toUpperCase()] as const;
  for (const numero of dove.dialoghi) {
    const dati = testi.file[numero];
    const frasi = !dati ? null : generazione === 4 ? righeQuarta(dati)?.map(senzaFine) : leggiTesto(dati).map((r) => [...r].map((c) => c.charCodeAt(0)));
    if (!dati || !frasi) continue;
    const prove = cambi.map(({ prima, dopo }) => {
      const chiesto = [prima.chiesto, dopo.chiesto] as const;
      const coppie: Nomi = (prima.dato === prima.chiesto ? [chiesto] : [[prima.dato, dopo.dato] as const, chiesto])
        .filter(([da, a]) => da !== a && nomi[da]?.length && nomi[a]?.length).map(([da, a]) => [[...nomi[da]!], [...nomi[a]!]]);
      const nominati = [prima.dato, prima.chiesto].filter((s) => frasi.some((f) => (
        nomi[s]?.length && cambiaNomiNellaFrase(f, [[nomi[s]!, nomi[s]!]], codici, base)))).length;
      return { voce: prima.voce, coppie, nominati };
    });
    const migliore = Math.max(0, ...prove.map((p) => p.nominati));
    if (migliore === 0) continue;
    const suoi = prove.filter((p) => p.nominati === migliore);
    const coppie = suoi.flatMap((p) => p.coppie);
    const nuove = new Map(frasi.flatMap((f, i) => {
      const nuova = coppie.length > 0 ? cambiaNomiNellaFrase(f, coppie, codici, base) : null;
      return nuova ? [[i, nuova] as const] : [];
    }));
    for (const { voce } of suoi) uscita.trovati.add(voce);
    if (nuove.size === 0) continue;
    if (generazione === 5) {
      uscita.file.set(numero, scriviRighe(dati, new Map([...nuove].map(([i, f]) => [i, String.fromCharCode(...f)]))));
    } else {
      const righe = righeQuarta(dati)!;
      nuove.forEach((f, i) => { righe[i] = [...f, 0xffff]; });
      uscita.file.set(numero, componiQuarta(righe, semeQuarta(dati)));
    }
  }
  return uscita;
}
