// Incontri di Diamante, Perla e Platino che non stanno nelle zone: alberi di miele, Pokémon del giorno nel Giardino
// Trofeo e nella Gran Palude, Feebas. Diventano zone in più, così seguono le stesse regole di tutte le altre.
// Numeri dei file da Universal Pokémon Randomizer FVX (GPL-3.0), Gen4RomHandler.java:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import { scriviU16, scriviU32, u16, u32, type Byte } from "../core/binario.ts";
import { salvaNarc, type Narc } from "../core/narc.ts";
import type { Rom } from "../core/nds.ts";
import type { ProfiloQuarta } from "../giochi/profili.ts";
import { narcOppureNiente } from "./archivi.ts";
import { DIM_BLOCCO, posti, type Posto } from "./incontri.ts";
import { ULTIMA_QUARTA } from "./quarta.ts";

export type NomeSpeciale = "mieleComuni" | "mieleInsoliti" | "mieleRari" | "giardino" | "palude" | "paludeNazionale" | "feebas";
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

const elencoSpeciali = ({ miele: [comuni, insoliti, rari], giardino, palude }: ProfiloQuarta["speciali"]): Speciale[] => [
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
  /** Zone in più, da mettere in fondo a quelle del gioco. */
  zone: { nome: NomeSpeciale; dati: Byte; premio: boolean }[];
  /** Con le zone cambiate, nello stesso ordine: il file da scrivere nella ROM. */
  salva(nuove: readonly Byte[]): [number, Byte];
}

/** Null se il gioco non è come previsto: quegli incontri restano originali. `incontri`: zone già tradotte, non ancora cambiate. */
export async function apriSpeciali(rom: Rom, profilo: ProfiloQuarta, incontri: Narc): Promise<Speciali | null> {
  const id = rom.percorsi.get(profilo.speciali.percorso);
  const narc = id === undefined ? null : await narcOppureNiente(rom, id);
  if (!narc) return null;
  const zone: (Speciale & { originali: number[]; diverse: number[]; dati: Byte })[] = [];
  for (const s of elencoSpeciali(profilo.speciali)) {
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
      return [id!, salvaNarc({ ...narc, file })];
    },
  };
}

/** Il livello più basso nei posti dei Pokémon del giorno; zero se le zone non sono quelle attese. */
function livelloDelGiorno(incontri: Narc, zone: readonly number[]): number {
  const livelli = zone.flatMap((z) => (incontri.file[z] ? posti(incontri.file[z]) : [])
    .filter((p) => p.gruppo === 0 && POSTI_DEL_GIORNO.includes(p.indice)).map((p) => incontri.file[z]![p.pos + 2]!));
  return livelli.length === 0 ? 0 : Math.min(...livelli);
}
