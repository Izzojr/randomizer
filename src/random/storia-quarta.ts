// Starter e regali della quarta generazione: mette insieme script, testi e codice del gioco.
import type { Byte } from "../core/binario.ts";
import { leggiCodice, type Codice } from "../core/codice.ts";
import { ErroreRom } from "../core/errori.ts";
import { salvaNarc, type Narc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import { cambiaOverlay } from "../core/overlay.ts";
import { puoCrescere, type Pezzo } from "../core/patch.ts";
import { narcOppureNiente } from "../dati/archivi.ts";
import { leggiMappe, type Mappa } from "../dati/luoghi-quarta.ts";
import type { Regalo } from "../dati/regali.ts";
import { linguaDeiTesti } from "../dati/nomi.ts";
import { mettiRegalo, siApreIlBox } from "../dati/regali-quarta.ts";
import type { Terna } from "../dati/starter.ts";
import {
  cambiaConfronti, cambiaNomi, cambiaPokeBall, cambiaScelta, cambiaTestoJohto, cambiaTestoScelta, cambiaVersiJohto,
} from "../dati/starter-quarta.ts";
import type { ProfiloQuarta } from "../giochi/profili.ts";

/** Codice principale e tabella delle mappe della quarta generazione. */
export async function codiceEMappe(rom: Rom, profilo: ProfiloQuarta): Promise<{ codice: Codice; mappe: Mappa[] }> {
  const codice = await leggiCodice(rom);
  const idElenco = rom.percorsi.get(profilo.mappe.elenco);
  return { codice, mappe: idElenco === undefined ? [] : leggiMappe(codice.dati, await leggiFile(rom, idElenco), profilo) };
}

/** Script e testi, che si salvano solo dopo tutte le modifiche. */
export interface Storia { idScript: number; script: Narc; idTesti: number; testi: Narc; lingua: string }
export async function apriStoria(rom: Rom, profilo: ProfiloQuarta, testi: Narc): Promise<Storia | null> {
  const idScript = rom.percorsi.get(profilo.script);
  const script = idScript === undefined ? null : await narcOppureNiente(rom, idScript);
  return script && {
    idScript: idScript!, script, idTesti: idDi(rom, profilo.archivi.testi), testi: { ...testi, file: [...testi.file] },
    lingua: linguaDeiTesti(testi, profilo),
  };
}
/** File da scrivere nella ROM. */
export const salvaStoria = (s: Storia): [number, Byte][] => [[s.idScript, salvaNarc(s.script)], [s.idTesti, salvaNarc(s.testi)]];
/** I testi crescono di poco, ma il loro archivio è grande: si cambiano solo se nella cartuccia c'è posto. */
const testiEntrano = (rom: Rom, { idTesti, testi }: Storia) => puoCrescere(rom, idTesti, salvaNarc(testi).length);

/**
 * Starter nuovi nella schermata della scelta, negli script e nei nomi; null, senza toccare niente, se il gioco non è quello
 * previsto. `nelCodice`: modifiche al codice principale, da chiudere insieme a tutte le altre.
 */
export async function cambiaStarterQuarta(
  rom: Rom, profilo: ProfiloQuarta, { inizio, dati }: Codice, storia: Storia, nuovi: Terna,
): Promise<{ overlay: [number, Byte]; voce: Pezzo; nelCodice: Pezzo[]; nomiVecchi: boolean } | null> {
  const johto = profilo.regione === "johto";
  try {
    const palle = johto ? cambiaPokeBall(dati, inizio, nuovi) : null;
    if (johto && !palle) return null;
    const scelta = await cambiaOverlay(rom, profilo.starter.overlay, (codice) => (johto ? cambiaVersiJohto : cambiaScelta)(codice, nuovi));
    if (!scelta || !cambiaConfronti(storia.script, nuovi, profilo.regione)) return null;
    const nomi = palle ? [palle] : cambiaNomi(dati, inizio, nuovi);
    const vecchio = storia.testi.file[profilo.starter.testo];
    const testo = (johto ? cambiaTestoJohto : cambiaTestoScelta)(storia.testi, { ...profilo, lingua: storia.lingua }, nuovi);
    if (testo) storia.testi.file[profilo.starter.testo] = testo;
    const entra = testo !== null && await testiEntrano(rom, storia);
    if (testo && !entra) storia.testi.file[profilo.starter.testo] = vecchio!;
    return { overlay: [scelta.id, scelta.dati], voce: scelta.voce, nelCodice: nomi ?? [], nomiVecchi: !nomi || !entra };
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}

/** Regali dei capipalestra; restituisce quelli che è stato possibile mettere, e se il capopalestra può aprire il Box. */
export async function mettiRegaliQuarta<R extends Regalo & { medaglia: number }>(
  rom: Rom, profilo: ProfiloQuarta, mappe: readonly Mappa[], storia: Storia, voluti: readonly R[],
): Promise<{ messi: R[]; conBox: boolean }> {
  const conBox = siApreIlBox(storia.script.file, profilo.regione);
  const dove = { mappe, regione: profilo.regione, lingua: storia.lingua, conBox };
  const prima = { script: [...storia.script.file], testi: [...storia.testi.file] };
  const messi = voluti.filter((r) => mettiRegalo(storia.script, storia.testi, profilo.tappe[r.medaglia]!.boss[0]![0]!, r, dove));
  if (messi.length === 0 || await testiEntrano(rom, storia)) return { messi, conBox };
  storia.script.file.splice(0, prima.script.length, ...prima.script);
  storia.testi.file.splice(0, prima.testi.length, ...prima.testi);
  return { messi: [], conBox };
}
