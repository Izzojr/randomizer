// Le regole dell'aiuto in partita, senza pagina: livello massimo, una cattura per zona, doppioni, ricerca e Pokémon
// letti dal salvataggio. Tutto riguarda una partita sola: niente qui sa che ne esistono altre, tranne `diChi`.
import type { Posseduto } from "../dati/pokemon-salvato.ts";
import type { Avanzamento } from "../dati/salvataggio.ts";
import type { Atlante, Luogo } from "../random/atlante.ts";
import { chiaveDi, LUNGHEZZA_NOME, type Cattura, type Origine, type Partita, type Stato } from "./partite.ts";

/** Il prossimo boss e il suo Pokémon più forte: nella Nuzlocke è il livello massimo. Null se non ne restano. */
export function prossimoBoss(p: Pick<Partita, "tappa">, a: Atlante): { tappa: number; nome: string; livello: number; tipo?: number } | null {
  const da = a.tappe.findIndex((t) => t.nome === p.tappa) + 1;
  const tappa = a.tappe.findIndex((t, i) => i >= da && t.livello > 0);
  return tappa < 0 ? null : { tappa, ...a.tappe[tappa]! };
}

export const parenti = (a: Atlante, x: number, y: number) => a.famiglia[x] !== undefined && a.famiglia[x] === a.famiglia[y];

/** Cosa far sapere prima di segnare una cattura. Sono avvisi: decide sempre chi gioca. */
export interface Avvisi { giaPresa: Cattura | null; doppione: Cattura | null }
export function avvisi(catture: readonly Cattura[], a: Atlante, nuova: Pick<Cattura, "id" | "specie" | "luogo" | "origine">): Avvisi {
  const altre = catture.filter((c) => c.id !== nuova.id);
  return {
    giaPresa: nuova.origine === "zona" && nuova.luogo >= 0
      ? altre.find((c) => c.origine === "zona" && c.luogo === nuova.luogo) ?? null : null,
    doppione: nuova.specie > 0 ? altre.find((c) => c.stato !== "mancato" && parenti(a, c.specie, nuova.specie)) ?? null : null,
  };
}
/** La cattura che ha usato quella zona; undefined se è ancora libera. */
export const presaIn = (catture: readonly Cattura[], luogo: number) => catture.find((c) => c.origine === "zona" && c.luogo === luogo);

/** Il luogo in cui un Pokémon del salvataggio è stato preso, se è uno di quelli con Pokémon selvatici. */
function luogoDi(a: Atlante, x: Posseduto): Luogo | undefined {
  const qui = a.luoghi.filter((l) => l.numeri.includes(x.luogo));
  const adatto = (l: Luogo) => l.chi.some(([specie, minimo, massimo]) => (
    parenti(a, specie, x.specie) && x.livelloPreso >= minimo && x.livelloPreso <= massimo));
  return qui.find(adatto) ?? qui.find((l) => l.speciale === null) ?? qui[0];
}
/**
 * Preso in quella zona solo se lì si trova davvero, a quel livello: altrimenti è lo starter o qualcuno l'ha regalato, e non
 * consuma la cattura.
 */
function origineDi(a: Atlante, x: Posseduto, luogo: Luogo | undefined, conStarter: boolean): Origine {
  const selvatico = !x.daUovo && luogo?.chi.some(([specie, minimo, massimo]) => (
    parenti(a, specie, x.specie) && x.livelloPreso >= minimo && x.livelloPreso <= massimo));
  if (!conStarter && !x.daUovo && x.livelloPreso === LIVELLO_STARTER && a.starter.some((s) => parenti(a, s, x.specie)) && !selvatico) return "starter";
  return selvatico ? "zona" : "regalo";
}
const LIVELLO_STARTER = 5;

/**
 * Le catture dopo aver letto un salvataggio. Chi c'era già si aggiorna, anche se è evoluto; chi è stato segnato KO resta
 * KO; nessuno si cancella. Una cattura scritta a mano e lo stesso Pokémon nel salvataggio diventano una sola.
 */
export function conSalvataggio(catture: readonly Cattura[], pokemon: readonly Posseduto[], a: Atlante): Cattura[] {
  // In squadra c'è solo chi lo dice il salvataggio.
  const nuove: Cattura[] = catture.map((c) => ({ ...c, stato: c.stato === "squadra" ? "box" : c.stato }));
  for (const x of pokemon) {
    const id = `s${x.id}`;
    const luogo = luogoDi(a, x);
    const zona = luogo?.zona ?? -1;
    const gia = nuove.find((c) => c.id === id)
      ?? nuove.find((c) => c.id.startsWith("m") && c.stato !== "mancato" && parenti(a, c.specie, x.specie)
        && (c.luogo === zona || c.luogo < 0 || c.origine !== "zona"));
    const stato: Stato = gia?.stato === "caduto" ? "caduto" : x.inSquadra ? "squadra" : "box";
    const comune = { id, specie: x.specie, soprannome: x.soprannome.slice(0, LUNGHEZZA_NOME) || gia?.soprannome || "", stato, livello: x.livello || gia?.livello || 0 };
    if (gia) Object.assign(gia, comune, gia.luogo < 0 && gia.origine === "zona" ? { luogo: zona } : {});
    else nuove.push({ ...comune, luogo: zona, origine: origineDi(a, x, luogo, nuove.some((c) => c.origine === "starter")) });
  }
  // La squadra nell'ordine del gioco, poi gli altri come stavano.
  const posto = new Map(pokemon.filter((x) => x.inSquadra).map((x, i) => [`s${x.id}`, i]));
  return nuove.sort((x, y) => (posto.get(x.id) ?? 9) - (posto.get(y.id) ?? 9));
}

/**
 * Di chi è un salvataggio, prima di usarlo per una partita: "suo" se va bene, altrimenti di chi sembra. Il numero di chi
 * gioca cambia a ogni partita nuova, quindi due partite dello stesso gioco non si confondono.
 */
export type DiChi = { come: "suo" } | { come: "altra"; partita: Partita } | { come: "vecchio"; tentativo: number } | { come: "nuovo" };
export function diChi(p: Partita, partite: readonly Partita[], { allenatore: { numero } }: Pick<Avanzamento, "allenatore">): DiChi {
  if (p.allenatore?.numero === numero) return { come: "suo" };
  const vecchio = p.tentativi.findIndex((t) => t.allenatore?.numero === numero);
  if (vecchio >= 0) return { come: "vecchio", tentativo: vecchio + 1 };
  const altra = partite.find((x) => chiaveDi(x) !== chiaveDi(p) && x.gioco.slice(0, 3) === p.gioco.slice(0, 3) && x.allenatore?.numero === numero);
  if (altra) return { come: "altra", partita: altra };
  return p.allenatore ? { come: "nuovo" } : { come: "suo" };
}

const semplice = (testo: string) => testo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Specie che contengono quelle lettere; prima quelle che cominciano così. */
export function cerca(a: Atlante, testo: string, massimo = 12): number[] {
  const voluto = semplice(testo);
  if (!voluto) return [];
  const trovate = a.nomi.flatMap((nome, id) => {
    const posto = semplice(nome).indexOf(voluto);
    return id > 0 && posto >= 0 ? [{ id, posto }] : [];
  });
  return trovate.sort((x, y) => Number(x.posto > 0) - Number(y.posto > 0) || x.id - y.id).slice(0, massimo).map((x) => x.id);
}
export interface Ritrovamento { luogo: Luogo; minimo: number; massimo: number; acqua: boolean; raro: boolean }
/** Dove si trova quella specie, in ordine di viaggio; i luoghi di fine storia per ultimi. */
export const doveSiTrova = (a: Atlante, specie: number): Ritrovamento[] => a.luoghi.flatMap((luogo) => luogo.chi
  .filter(([s]) => s === specie).map(([, minimo, massimo, dove]) => ({ luogo, minimo, massimo, acqua: dove >= 2, raro: dove % 2 === 1 })))
  .sort((x, y) => (x.luogo.tappa < 0 ? 99 : x.luogo.tappa) - (y.luogo.tappa < 0 ? 99 : y.luogo.tappa));

export interface Passaggio { da: number; a: number; metodo: number; valore: number }
/** Metodi 19 e 20: con lo strumento di giorno e di notte. Se ci sono tutti e due, l'ora non conta. */
export const SEMPRE_CON_STRUMENTO = 100;
/** Tutte le evoluzioni della famiglia, dal più piccolo. */
export function famigliaDi(a: Atlante, specie: number): Passaggio[] {
  const suoi = a.evoluzioni.filter(([da]) => parenti(a, da, specie)).map(([da, arrivo, metodo, valore]) => ({ da, a: arrivo, metodo, valore }));
  const uguale = (x: Passaggio, y: Passaggio) => x.da === y.da && x.a === y.a && x.valore === y.valore;
  const uniti = suoi.flatMap((x) => {
    if (x.metodo === 20 && suoi.some((y) => y.metodo === 19 && uguale(x, y))) return [];
    return [x.metodo === 19 && suoi.some((y) => y.metodo === 20 && uguale(x, y)) ? { ...x, metodo: SEMPRE_CON_STRUMENTO } : x];
  });
  const evoluti = new Set(uniti.map((x) => x.a));
  return uniti.sort((x, y) => Number(evoluti.has(x.da)) - Number(evoluti.has(y.da)));
}
/** Chi conta nella Nuzlocke: vivi, KO e zone già usate. */
export const conteggio = (catture: readonly Cattura[]) => ({
  vivi: catture.filter((c) => c.stato === "squadra" || c.stato === "box").length,
  caduti: catture.filter((c) => c.stato === "caduto").length,
  zone: new Set(catture.filter((c) => c.origine === "zona" && c.luogo >= 0).map((c) => c.luogo)).size,
});
