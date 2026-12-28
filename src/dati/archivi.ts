import type { Byte } from "../core/binario.ts";
import { ErroreRom } from "../core/errori.ts";
import { apriNarc, salvaNarc, type Narc } from "../core/narc.ts";
import { idDi, leggiFile, type Rom } from "../core/nds.ts";
import type { NomeArchivio, Profilo } from "../giochi/profili.ts";
import { ZONE_JOHTO } from "./incontri-johto.ts";
import { zonePreviste } from "./luoghi-quarta.ts";
import {
  riportaEvoluzioni, riportaIncontri, riportaMosseApprese, riportaSquadre, traduciEvoluzioni, traduciIncontri, traduciMosse, traduciMosseApprese,
  traduciSquadre, traduciStatistiche, ZONE_SINNOH,
} from "./quarta.ts";

/** I dati del gioco, sempre nella forma della quinta generazione. */
export interface Archivi {
  testi: Narc;
  statistiche: Narc;
  esperienza: Narc;
  mosseApprese: Narc;
  evoluzioni: Narc;
  mosse: Narc;
  record: Narc;
  squadre: Narc;
  incontri: Narc;
  /** Falso se le zone non sono nell'ordine che conosciamo: allora il viaggio si ricava dai livelli. */
  zoneNote: boolean;
  /** Le statistiche del gioco originale, se `prepara` le ha cambiate. */
  statisticheVere: Narc | null;
  /** Gli elenchi nuovi delle mosse che si imparano, da scrivere al posto di `mosseApprese`. */
  salvaMosseApprese(nuove: Narc): [number, Byte];
  /** File da scrivere nella ROM, di nuovo nella forma del gioco. */
  salva(): Map<number, Byte>;
}

export async function apriArchivio(rom: Rom, percorso: string): Promise<[number, Narc]> {
  const id = idDi(rom, percorso);
  return [id, apriNarc(await leggiFile(rom, id))];
}

/**
 * `prepara` può cambiare le statistiche (tipi, abilità, uova) nella forma del gioco, prima che tutto il resto le legga;
 * restituisce vero se lo ha fatto.
 */
export async function apriArchivi(
  rom: Rom, profilo: Profilo, prepara: (statistiche: Narc, evoluzioni: Narc) => boolean = () => false,
): Promise<Archivi> {
  const apri = (nome: Exclude<NomeArchivio, "script">) => apriArchivio(rom, profilo.archivi[nome]);
  const [, testi] = await apri("testi");
  const [idStatistiche, statistiche] = await apri("statistiche");
  const [idEsperienza, esperienza] = await apri("esperienza");
  const [idApprese, mosseApprese] = await apri("mosseApprese");
  const [idEvoluzioni, evoluzioni] = await apri("evoluzioni");
  const [, mosse] = await apri("mosse");
  const [idRecord, record] = await apri("allenatori");
  const [idSquadre, squadre] = await apri("squadre");
  const [idIncontri, incontri] = await apri("selvatici");
  const vere: Narc = { ...statistiche, file: [...statistiche.file] };
  const cambiate = prepara(statistiche, evoluzioni);
  const daSalvare = (elenco: readonly (readonly [number, Narc])[]) => (
    new Map([...elenco, ...(cambiate ? [[idStatistiche, statistiche] as const] : [])].map(([id, narc]) => [id, salvaNarc(narc)])));

  if (profilo.generazione === 5) {
    const dati = { testi, statistiche, esperienza, mosseApprese, evoluzioni, mosse, record, squadre, incontri };
    return {
      ...dati, zoneNote: true, statisticheVere: cambiate ? vere : null,
      salvaMosseApprese: (nuove) => [idApprese, salvaNarc(nuove)],
      salva: () => daSalvare([
        [idEvoluzioni, dati.evoluzioni], [idIncontri, dati.incontri], [idRecord, dati.record], [idSquadre, dati.squadre], [idEsperienza, dati.esperienza],
      ]),
    };
  }
  const zoneNote = zonePreviste(incontri, profilo);
  const forma = profilo.regione === "johto" ? ZONE_JOHTO : ZONE_SINNOH;
  const inutili = zoneNote ? profilo.zone.inutili : [];
  const dati = {
    testi, esperienza, statistiche: traduciStatistiche(statistiche), mosseApprese: traduciMosseApprese(mosseApprese),
    evoluzioni: traduciEvoluzioni(evoluzioni), mosse: traduciMosse(mosse),
    record: { ...record, file: [...record.file] }, squadre: traduciSquadre(record, squadre, profilo.bolli),
    incontri: traduciIncontri(incontri, inutili, forma),
  };
  return {
    ...dati, zoneNote, statisticheVere: cambiate ? traduciStatistiche(vere) : null,
    salvaMosseApprese: (nuove) => [idApprese, salvaNarc(riportaMosseApprese(mosseApprese, dati.mosseApprese, nuove))],
    salva: () => daSalvare([
      [idEvoluzioni, riportaEvoluzioni(evoluzioni, dati.evoluzioni)],
      [idIncontri, riportaIncontri(incontri, dati.incontri, inutili, forma)],
      [idRecord, dati.record],
      [idSquadre, riportaSquadre(record, squadre, dati.record, dati.squadre, profilo.bolli)],
      [idEsperienza, dati.esperienza],
    ]),
  };
}

/** Per gli archivi facoltativi: se non sono come previsto, si fa senza. */
export async function narcOppureNiente(rom: Rom, id: number): Promise<Narc | null> {
  try {
    return apriNarc(await leggiFile(rom, id));
  } catch (e) {
    if (e instanceof ErroreRom) return null;
    throw e;
  }
}
