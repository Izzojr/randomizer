// Incontri della quarta generazione che non stanno nelle zone. Sinnoh: alberi di miele, Pokémon del giorno nel Giardino
// Trofeo e nella Gran Palude, Feebas. Johto: alberi da colpire con Bottintesta, Zona Safari, gara di cattura.
// Diventano zone in più, così seguono le stesse regole di tutte le altre.
// Numeri dei file da Universal Pokémon Randomizer FVX (GPL-3.0), Gen4RomHandler.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import { salvaNarc, type Narc } from "../core/narc.ts";
import { leggiFile, type Rom } from "../core/nds.ts";
import type { ProfiloQuarta, SpecialiJohto, SpecialiSinnoh } from "../giochi/profili.ts";
import { narcOppureNiente } from "./archivi.ts";
import { DIM_BLOCCO, posti, type Posto } from "./incontri.ts";
import type { Mappa } from "./luoghi-quarta.ts";
import { ULTIMA_QUARTA } from "./quarta.ts";

export type NomeSpeciale = "mieleComuni" | "mieleInsoliti" | "mieleRari" | "giardino" | "palude" | "paludeNazionale" | "feebas" |
  "alberi" | "safari" | "gara";
interface Speciale {
  nome: NomeSpeciale;
  file: number;
  quanti: number;
  /** Zone da cui il gioco prende i livelli, oppure il livello più basso scritto nel suo codice. */
  livello: { zone: readonly number[] } | number;
  /** `raro`: cambia anche quando si toccano solo gli incontri rari. */
  dove: "erba" | "raro" | "acqua";
  /** Difficile da trovare: deve valerne la pena. */
  premio?: boolean;
}
/** Il gioco sorteggia finché non trova un Pokémon diverso dai due già presenti nel giardino. */
const DIVERSI_NEL_GIARDINO = 3;
/** Posti dell'erba che i Pokémon del giorno occupano. */
const POSTI_DEL_GIORNO = [6, 7];

const elencoSpeciali = ({ miele: [comuni, insoliti, rari], giardino, palude }: SpecialiSinnoh): Speciale[] => [
  { nome: "mieleComuni", file: comuni, quanti: 6, livello: 5, dove: "erba" },
  { nome: "mieleInsoliti", file: insoliti, quanti: 6, livello: 5, dove: "erba" },
  { nome: "mieleRari", file: rari, quanti: 6, livello: 5, dove: "raro", premio: true },
  { nome: "palude", file: 10, quanti: 32, livello: { zone: palude }, dove: "erba" },
  { nome: "giardino", file: 8, quanti: 16, livello: { zone: giardino }, dove: "raro" },
  { nome: "paludeNazionale", file: 9, quanti: 32, livello: { zone: palude }, dove: "erba" },
  { nome: "feebas", file: 0, quanti: 1, livello: 10, dove: "acqua", premio: true },
];

const adatto = (dove: Speciale["dove"], { gruppo, indice }: Posto) => (
  dove === "acqua" ? gruppo === 5 && indice >= 2 : dove === "raro" ? gruppo < 2 && indice >= 6 : gruppo < 2 && indice < 6);

/** Una zona con una specie per posto. */
function zonaDi(specie: readonly number[], livello: number, dove: Speciale["dove"]): Byte {
  const perBlocco = posti(new Uint8Array(DIM_BLOCCO)).filter((p) => adatto(dove, p)).length;
  const zona = new Uint8Array(DIM_BLOCCO * Math.ceil(specie.length / perBlocco));
  posti(zona).filter((p) => adatto(dove, p)).slice(0, specie.length).forEach((p, i) => {
    scriviU16(zona, p.pos, specie[i]!);
    zona.fill(livello, p.pos + 2, p.pos + 4);
  });
  return zona;
}

export interface Speciali {
  /** Zone in più, da mettere in fondo a quelle del gioco. `luoghi`: numeri dei luoghi in cui valgono, se si sanno. */
  zone: { nome: NomeSpeciale; dati: Byte; premio: boolean; luoghi?: readonly number[] }[];
  /** Con le zone cambiate, nello stesso ordine: i file da scrivere nella ROM. */
  salva(nuove: readonly Byte[]): [number, Byte][];
}

/** Null se il gioco non è come previsto: quegli incontri restano originali. `incontri`: zone già tradotte, non ancora cambiate. */
export const apriSpeciali = (
  rom: Rom, { speciali }: ProfiloQuarta, incontri: Narc, mappe: readonly Mappa[],
): Promise<Speciali | null> => ("miele" in speciali ? specialiSinnoh(rom, speciali, incontri) : specialiJohto(rom, speciali, mappe));

async function specialiSinnoh(rom: Rom, dove: SpecialiSinnoh, incontri: Narc): Promise<Speciali | null> {
  const id = rom.percorsi.get(dove.percorso);
  const narc = id === undefined ? null : await narcOppureNiente(rom, id);
  if (!narc) return null;
  const zone: (Speciale & { originali: number[]; diverse: number[]; dati: Byte })[] = [];
  for (const s of elencoSpeciali(dove)) {
    const file = narc.file[s.file];
    if (!file || file.length < s.quanti * 4) return null;
    const originali = Array.from({ length: s.quanti }, (_, i) => u32(file, i * 4));
    if (originali.some((n) => n === 0 || n > ULTIMA_QUARTA)) return null;
    const livello = typeof s.livello === "number" ? s.livello : livelloDelGiorno(incontri, s.livello.zone);
    if (livello === 0) return null;
    const diverse = [...new Set(originali)];
    zone.push({ ...s, originali, diverse, dati: zonaDi(diverse, livello, s.dove) });
  }
  return {
    zone: zone.map(({ nome, dati, premio }) => ({ nome, dati, premio: premio ?? false })),
    salva(nuove) {
      const file = [...narc.file];
      zone.forEach((s, n) => {
        const occupati = posti(nuove[n]!).filter((p) => adatto(s.dove, p));
        const nuova = new Map(s.diverse.map((specie, i) => [specie, u16(nuove[n]!, occupati[i]!.pos)]));
        if (s.nome === "giardino" && new Set(nuova.values()).size < DIVERSI_NEL_GIARDINO) return;
        const dati = file[s.file]!.slice();
        s.originali.forEach((specie, i) => scriviU32(dati, i * 4, nuova.get(specie)!));
        file[s.file] = dati;
      });
      return [[id!, salvaNarc({ ...narc, file })]];
    },
  };
}

/** Il livello più basso nei posti dei Pokémon del giorno; zero se le zone non sono quelle attese. */
function livelloDelGiorno(incontri: Narc, zone: readonly number[]): number {
  const livelli = zone.flatMap((z) => (incontri.file[z] ? posti(incontri.file[z]) : [])
    .filter((p) => p.gruppo === 0 && POSTI_DEL_GIORNO.includes(p.indice)).map((p) => incontri.file[z]![p.pos + 2]!));
  return livelli.length === 0 ? 0 : Math.min(...livelli);
}

/** Un posto di Johto: dov'è scritto nel file del gioco e in quale tipo di posto finisce. */
interface Voce { pos: number; specie: number; minimo: number; massimo: number; dove: Habitat }
type Habitat = "erba" | "raro" | "acqua" | "acquaRara";
const ammette = (dove: Habitat, { gruppo, indice }: Posto) => (
  dove === "erba" ? gruppo < 2 && indice < 6 : dove === "raro" ? gruppo < 2 && indice >= 6
    : dove === "acqua" ? (gruppo === 3 || gruppo === 5) && indice < 2 : (gruppo === 3 || gruppo === 5) && indice >= 2);

/** Mette ogni voce in un posto adatto, aggiungendo blocchi finché servono. */
function zonaConVoci(voci: readonly Voce[]): { dati: Byte; posti: number[] } {
  const vuoto = posti(new Uint8Array(DIM_BLOCCO));
  const adatti = (dove: Habitat) => vuoto.filter((p) => ammette(dove, p)).map((p) => p.pos);
  const liberi: Record<Habitat, number[]> = { erba: adatti("erba"), raro: adatti("raro"), acqua: adatti("acqua"), acquaRara: adatti("acquaRara") };
  const usati: Record<Habitat, number> = { erba: 0, raro: 0, acqua: 0, acquaRara: 0 };
  const dove = voci.map((v) => {
    const [quale, n] = [liberi[v.dove], usati[v.dove]++];
    return Math.floor(n / quale.length) * DIM_BLOCCO + quale[n % quale.length]!;
  });
  const dati = new Uint8Array(DIM_BLOCCO * (Math.floor(Math.max(0, ...dove) / DIM_BLOCCO) + 1));
  voci.forEach((v, i) => {
    scriviU16(dati, dove[i]!, v.specie);
    dati[dove[i]! + 2] = v.minimo;
    dati[dove[i]! + 3] = v.massimo;
  });
  return { dati, posti: dove };
}

/** Alberi: 4 byte (quanti normali, quanti segreti), poi 6 voci comuni, 6 rare e 6 segrete da {specie, minimo, massimo}. */
const ALBERI = { inizio: 4, voci: 18, comuni: 6 };
function vociAlberi(file: Uint8Array): Voce[] | null {
  if (file.length < 4) return null;
  if (u16(file, 0) + u16(file, 2) === 0) return [];
  if (file.length < ALBERI.inizio + ALBERI.voci * 4) return null;
  return Array.from({ length: ALBERI.voci }, (_, i): Voce => {
    const pos = ALBERI.inizio + i * 4;
    return { pos, specie: u16(file, pos), minimo: file[pos + 2]!, massimo: file[pos + 3]!, dove: i < ALBERI.comuni ? "erba" : "raro" };
  }).filter((v) => v.specie > 0);
}

/** Gara di cattura: quattro gruppi, secondo il giorno e il punto della storia, da dieci voci di 8 byte. */
const GARA = { gruppi: 4, voci: 10, lunga: 8, comuni: 5 };
const vociGara = (file: Uint8Array, gruppo: number): Voce[] => Array.from({ length: GARA.voci }, (_, i) => {
  const pos = (gruppo * GARA.voci + i) * GARA.lunga;
  return { pos, specie: u16(file, pos), minimo: file[pos + 2]!, massimo: file[pos + 3]!, dove: i < GARA.comuni ? "erba" : "raro" };
});

/**
 * Zona Safari: erba, surf e tre ami. Per ognuno dieci voci per mattina, giorno e notte, poi quelle che arrivano
 * sistemando gli oggetti (tante quante dice l'intestazione, per ogni ora) e le condizioni per averle.
 */
const SAFARI = { inizio: 8, gruppi: 5, voci: 10, ore: 3, condizioni: 2 };
function vociSafari(file: Uint8Array): Voce[] | null {
  const voci: Voce[] = [];
  let pos = SAFARI.inizio;
  for (let g = 0; g < SAFARI.gruppi; g++) {
    const extra = file[g]!;
    const normali = SAFARI.voci * SAFARI.ore;
    const quante = normali + extra * SAFARI.ore;
    const fine = pos + quante * 4 + extra * SAFARI.condizioni * 2;
    if (extra > 30 || fine > file.length) return null;
    for (let i = 0; i < quante; i++) {
      const p = pos + i * 4;
      const livello = u16(file, p + 2);
      if (livello < 1 || livello > 100) return null;
      const raro = i >= normali;
      voci.push({ pos: p, specie: u16(file, p), minimo: livello, massimo: livello, dove: g === 0 ? (raro ? "raro" : "erba") : raro ? "acquaRara" : "acqua" });
    }
    pos = fine;
  }
  return pos === file.length ? voci : null;
}

async function specialiJohto(rom: Rom, dove: SpecialiJohto, mappe: readonly Mappa[]): Promise<Speciali | null> {
  const [idAlberi, idSafari, idGara] = [dove.alberi, dove.safari, dove.gara].map((p) => rom.percorsi.get(p));
  if (idAlberi === undefined || idSafari === undefined || idGara === undefined) return null;
  const [alberi, safari, gara] = [await narcOppureNiente(rom, idAlberi), await narcOppureNiente(rom, idSafari), await leggiFile(rom, idGara)];
  // Un file di alberi per ogni mappa: se non tornano i numeri, l'ordine è un altro.
  if (!alberi || !safari || alberi.file.length !== mappe.length || gara.length < GARA.gruppi * GARA.voci * GARA.lunga) return null;

  /** `file`: quelli che hanno le stesse voci, e che quindi cambiano insieme. */
  const zone: { nome: NomeSpeciale; file: number[]; voci: Voce[]; dati: Byte; posti: number[]; luoghi?: number[] }[] = [];
  const aggiungi = (nome: NomeSpeciale, file: number[], voci: Voce[] | null) => {
    if (!voci || voci.some((v) => v.specie === 0 || v.specie > ULTIMA_QUARTA || v.minimo < 1 || v.massimo < v.minimo || v.massimo > 100)) return false;
    zone.push({ nome, file, voci, ...zonaConVoci(voci) });
    return true;
  };
  const gemelli = new Map<string, number[]>();
  for (const [n, file] of alberi.file.entries()) {
    const voci = vociAlberi(file);
    if (!voci) return null;
    const chiave = voci.map((v) => `${v.specie}/${v.minimo}/${v.massimo}`).join();
    if (chiave) gemelli.set(chiave, [...gemelli.get(chiave) ?? [], n]);
  }
  for (const file of gemelli.values()) {
    if (!aggiungi("alberi", file, vociAlberi(alberi.file[file[0]!]!))) return null;
    zone.at(-1)!.luoghi = [...new Set(file.map((n) => mappe[n]!.luogo))];
  }
  for (const [n, file] of safari.file.entries()) if (!aggiungi("safari", [n], vociSafari(file))) return null;
  for (let g = 0; g < GARA.gruppi; g++) if (!aggiungi("gara", [], vociGara(gara, g))) return null;

  return {
    zone: zone.map(({ nome, dati, luoghi }) => ({ nome, dati, premio: false, ...(luoghi ? { luoghi } : {}) })),
    salva(nuove) {
      const nuovi = { alberi: { ...alberi, file: [...alberi.file] }, safari: { ...safari, file: [...safari.file] }, gara: gara.slice() };
      zone.forEach((z, n) => {
        const scrivi = (file: Byte) => z.voci.forEach((v, i) => {
          const [da, livelli] = [z.posti[i]!, nuove[n]!];
          scriviU16(file, v.pos, u16(livelli, da));
          // La Safari ha un livello solo, su due byte.
          if (z.nome === "safari") scriviU16(file, v.pos + 2, livelli[da + 2]!);
          else file.set(livelli.subarray(da + 2, da + 4), v.pos + 2);
        });
        if (z.nome === "gara") return scrivi(nuovi.gara);
        const archivio = z.nome === "alberi" ? nuovi.alberi : nuovi.safari;
        for (const f of z.file) {
          archivio.file[f] = archivio.file[f]!.slice();
          scrivi(archivio.file[f]!);
        }
      });
      return [[idAlberi, salvaNarc(nuovi.alberi)], [idSafari, salvaNarc(nuovi.safari)], [idGara, nuovi.gara]];
    },
  };
}
