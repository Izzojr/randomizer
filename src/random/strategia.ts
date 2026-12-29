// Squadre studiate: regole di Difficile e Hardcore. La seconda è pensata per la Hardcore Nuzlocke.
import { MOSSA_CUORDILEONE, type DatiMosse } from "../dati/mosse.ts";
import { BABY, impara, LEGGENDARI, type Specie } from "../dati/specie.ts";
import { debolezze, efficacia } from "../dati/tipi.ts";
import type { Tappa } from "../giochi/profili.ts";
import { soglia, tettoForza, type Famiglie } from "./famiglie.ts";
import type { Stile } from "./giocatore.ts";
import { curva } from "./livelli.ts";
import { SCOMODE } from "./mosse-studiate.ts";
import type { Casuale } from "./rng.ts";
import {
  abilitaConClima, CLIMA, difesaSpecialeConClima, LIBERO, POTENZIA_TIPO, resaConClima, RIPRESE, soffreClima, STRUMENTI, velocitaConClima,
  type Campo,
} from "./stima.ts";

/** Fino a qui (prima palestra) chi gioca ha poche catture e pochi strumenti: i boss sono duri, non al massimo. */
export const POCHE_RISORSE = 20;

/** Da questo livello chi gioca ha una squadra vera: gli allenatori normali possono pescare più in alto. */
const LIVELLO_AVVIATI = 28;

export type Grado = "normale" | "scelto" | "rivale" | "boss";

type Grandezze = readonly (readonly [number, number])[];
export interface Regole {
  /** Livello finale, dopo la percentuale scelta. */
  curva: (livello: number) => number;
  /** [fino a questo livello originale, quanti Pokémon]. */
  grandezze: Record<Grado, Grandezze>;
  /** Parte degli allenatori normali che combatte quasi come un boss. */
  scelti: number;
  /** Parte della classifica (0 i migliori, 1 gli ultimi) da cui pescano gli allenatori normali: [all'inizio, poi]. */
  normali: readonly [readonly [number, number], readonly [number, number]];
  /** Valori individuali (0-255): normali all'inizio, normali, scelti e rivale. */
  valori: readonly [number, number, number];
  /** Valori dei boss; null: al massimo, con la natura migliore, come sempre per i culmini della storia. */
  valoriBoss: number | null;
  /** I compagni di un boss hanno al massimo due livelli in meno del più forte. */
  compagniVicini: boolean;
  /** Dalla versione 7, se la squadra non basta: compagni al livello del più forte, una copertura in più, altre cure. */
  compagniPari?: true;
  coperturaInPiu?: true;
  cureInPiu?: number;
  /** Rivali e lotte di storia preparati come i boss, con questo respiro in più (o in meno) rispetto alla palestra vicina. */
  importanti?: { rivali: number; storia: number };
  /** Quanto respiro in più, sull'obiettivo di ogni boss, a chi non ha "Mosse più utili". La Lega non cambia. */
  respiro?: number;
  /** Quante volte si cura un boss; meno nella Lega, dove si combatte cinque volte con gli stessi sei. */
  cure: number;
  cureLega: number;
  /** Nel gioco originale il Campione ne ha tre. */
  cureCampione: number;
  /** Aumento dei soldi vinti. */
  premio: number;
  /** Contro chi si misurano i boss e a quale risultato si punta (vedi `esitoLotta`), tappa per tappa. */
  stile: Stile;
  obiettivi: readonly number[];
  /** Per la Lega, dove i sei Pokémon sono sempre gli stessi e in una Nuzlocke chi va KO è perso. */
  obiettiviLega: Record<NonNullable<Tappa["finale"]>, number>;
  leggendariNelFinale: boolean;
  /** Le palestre con pochi Pokémon forti del loro tipo ne prendono un altro (vedi `palestre.ts`). */
  cambiaPalestre?: true;
  /** I Pokémon di tutti gli allenatori hanno punti allenamento, se il gioco ha il codice atteso (vedi `allenamento.ts`). */
  allenati?: true;
}

/** Difficile: squadre complete e studiate, ma contro chi gioca senza fare calcoli. */
const DIFFICILE: Regole = {
  curva: (livello) => livello,
  grandezze: {
    normale: [[5, 2], [19, 2], [Infinity, 3]],
    scelto: [[5, 2], [14, 3], [Infinity, 4]],
    rivale: [[9, 2], [25, 3], [40, 5], [Infinity, 6]],
    boss: [[14, 3], [24, 4], [33, 5], [Infinity, 6]],
  },
  scelti: 0.15,
  normali: [[0.35, 0.9], [0.2, 0.7]],
  valori: [60, 120, 180],
  valoriBoss: 200,
  compagniVicini: false,
  cure: 1,
  cureLega: 1,
  cureCampione: 3,
  premio: 1.2,
  stile: "comune",
  obiettivi: [1, 1.2, 1.4, 2.3, 3, 5.8, 5, 4.3, 4.2, 2],
  obiettiviLega: { compagno: 2.9, asso: 0.4 },
  leggendariNelFinale: false,
};
const HARDCORE: Regole = {
  curva,
  grandezze: {
    // Senza cure né ricatture, anche un allenatore qualunque può costare un Pokémon: pochi, ma buoni.
    normale: [[4, 1], [19, 2], [Infinity, 3]],
    scelto: [[14, 2], [33, 3], [Infinity, 4]],
    rivale: [[9, 2], [20, 3], [33, 4], [48, 5], [Infinity, 6]],
    boss: [[14, 4], [19, 5], [Infinity, 6]],
  },
  scelti: 0.2,
  normali: [[0.5, 1], [0.3, 0.8]],
  valori: [40, 100, 160],
  valoriBoss: null,
  compagniVicini: true,
  cure: 2,
  cureLega: 1,
  cureCampione: 1,
  premio: 1.5,
  stile: "nuzlocke",
  obiettivi: [-0.8, 0.4, 0.2, 0, 0, -0.3, -0.1, 0.1, -1, -0.1],
  obiettiviLega: { compagno: 4.6, asso: 2 },
  leggendariNelFinale: true,
};
export const REGOLE: Partial<Record<number, Regole>> = { 3: DIFFICILE, 4: HARDCORE };
/**
 * Dalla versione 3 gli avversari ragionano: contro le stesse squadre un giocatore esperto vince meno. Dove la Hardcore
 * diventava un muro (Aristide, Acromio, Ghecis e la Lega tutta di fila) la squadra cala di un soffio.
 */
const HARDCORE_3: Regole = {
  ...HARDCORE, obiettivi: [-0.6, 0.6, 0.2, 0, 0, -0.3, 0.4, 0.1, -0.1, 0.5], obiettiviLega: { compagno: 5.4, asso: 2.6 },
};
/**
 * Dalla versione 6 gli allenatori normali non pescano più dalla metà peggiore della classifica: prima della prima
 * palestra non facevano paura a nessuno. Il rivale ha un terzo Pokémon già dalla seconda sfida.
 */
const HARDCORE_6: Regole = {
  ...HARDCORE_3, normali: [[0.3, 0.75], [0.2, 0.7]],
  grandezze: { ...HARDCORE.grandezze, rivale: [[6, 2], [20, 3], [33, 4], [48, 5], [Infinity, 6]] },
};
/**
 * Con "Mosse più utili" chi gioca vince di più, soprattutto a metà viaggio: lì i boss salgono di altrettanto, tappa per
 * tappa. Il primo e quelli del finale restano com'erano, perché sono già i più duri.
 */
const AUMENTO = [0, 1, 1, 1, 1, 1, 1, 0.5, 0, 0];
const contro = (r: Regole, quanto: number): Regole => ({ ...r, obiettivi: r.obiettivi.map((x, i) => x - AUMENTO[i]! * quanto) });
const [DIFFICILE_MOSSE, HARDCORE_MOSSE] = [contro(DIFFICILE, 0.5), contro(HARDCORE_6, 1)];
/**
 * Versione 7 (richieste dell'utente, 28 dicembre: prima "avvicinarci al 50%", poi "dobbiamo puntare a scendere").
 * Obiettivi ricavati dal simulatore, boss per boss: quale stima corrisponde a un giocatore esperto che vince circa una
 * volta su tre, con gli avversari allenati (`allenamento.ts`). Qui quelli di Nero 2; gli altri giochi hanno i loro nelle
 * tappe (`hardcore`). La stima comprende la solidità della squadra (`fragilita` in `studiate.ts`), quindi
 * questi numeri non si confrontano con quelli delle versioni prima. La Lega resta com'era: tutta di fila è già quasi impossibile.
 */
const HARDCORE_7: Regole = {
  ...HARDCORE_6, obiettivi: [-0.5, 0.3, 3.2, 1.4, -0.5, 0.3, -0.4, -0.4, 0.7, -0.8],
  compagniPari: true, coperturaInPiu: true, cureInPiu: 2, cambiaPalestre: true, allenati: true, importanti: { rivali: -0.4, storia: 0.5 },
  grandezze: { ...HARDCORE_6.grandezze, rivale: [[6, 2], [13, 3], [22, 4], [33, 5], [Infinity, 6]] },
  // I primi percorsi restano com'erano: lì un KO costa già caro. Da metà viaggio nessuno è più di passaggio.
  normali: [HARDCORE_6.normali[0], [0.1, 0.5]], valori: [40, 140, 190], scelti: 0.25,
};
const HARDCORE_7_SENZA: Regole = { ...HARDCORE_7, respiro: 0.4 };
/** Versione 10 (richiesta dell'utente, 29 dicembre: "scendi pure a 20"): circa una vittoria su cinque, un po' di più alla prima palestra. */
const HARDCORE_10: Regole = { ...HARDCORE_7, obiettivi: [-1, -0.3, 2.3, -0.6, -2.2, -1.4, -1.5, -1.9, -1.7, -3.2] };
const HARDCORE_10_SENZA: Regole = { ...HARDCORE_10, respiro: 0.8 };
/** Un gradino in più anche in Difficile, che altrimenti resterebbe vicina alla Normale. */
const SALITA_DIFFICILE = [0.2, 0.8, 0.8, 0.8, 0.8, 1.2, 1.2, 0.8, 0, 0];
const DIFFICILE_7: Regole = {
  ...DIFFICILE, obiettivi: DIFFICILE.obiettivi.map((x, i) => x - SALITA_DIFFICILE[i]!), coperturaInPiu: true, cureInPiu: 0,
};
export function regolePer(
  { lotte, versione, extra = [] }: { lotte: number; versione: number; extra?: readonly string[] },
): Regole | undefined {
  // Dalla 7 gli obiettivi non cambiano con "Mosse più utili", perché la stima sa già che mosse ha chi gioca.
  // Senza, però, in Hardcore le prime palestre diventavano un muro (25-35%).
  if (versione >= 10 && lotte === 4) return extra.includes("mosse") ? HARDCORE_10 : HARDCORE_10_SENZA;
  if (versione >= 7 && lotte >= 3) return lotte === 3 ? DIFFICILE_7 : extra.includes("mosse") ? HARDCORE_7 : HARDCORE_7_SENZA;
  const mosseUtili = versione >= 6 && extra.includes("mosse");
  if (lotte === 3 && mosseUtili) return DIFFICILE_MOSSE;
  if (lotte !== 4 || versione < 3) return REGOLE[lotte];
  return mosseUtili ? HARDCORE_MOSSE : versione < 6 ? HARDCORE_3 : HARDCORE_6;
}
/** Grandezza della squadra secondo il livello originale più alto. */
export const grandezza = (r: Regole, grado: Grado, livello: number) =>
  r.grandezze[grado].find(([fino]) => livello <= fino)![1];

/** Potenza massima all'inizio: alta, ma senza colpi che chiudono la partita alla prima lotta. */
export const tettoPotenzaHardcore = (livello: number) =>
  livello < 12 ? 50 : livello < 17 ? 60 : livello < 21 ? 75 : livello < 28 ? 95 : Infinity;

const SONNO_E_STATI = [147, 79, 47, 142, 95, 281, 86, 78, 261, 92, 73, 77, 48, 109];
const CAMPO = [446, 191, 390, 113, 115];
/** Mosse che potenziano, dalla più utile, con il tipo di attacco a cui servono (0: entrambi). */
const POTENZIAMENTI: readonly (readonly [number, number])[] = [
  [504, 0], [483, 2], [349, 1], [14, 1], [417, 2], [347, 2], [489, 1], [339, 1], [468, 1], [MOSSA_CUORDILEONE, 0], [74, 0], [336, 1],
];
/** Attacchi che indeboliscono chi li usa, o che perdono forza con i PS bassi: valgono meno del loro numero. */
const DA_SCONTARE: Record<number, number> = {
  315: 0.7, 437: 0.7, 434: 0.7, 354: 0.7, 323: 0.7, 284: 0.7, 276: 0.85, 37: 0.85, 80: 0.85, 200: 0.9, 36: 0.8, 38: 0.85,
};
/** "apertura": prepara il campo per gli altri; "resistenza": avvelena, si cura e aspetta. */
export type Ruolo = "disturbo" | "potenziamento" | "attacco" | "apertura" | "resistenza";
const LOGORANO = [92, 73, 261];
const SOLARRAGGIO = 76;

/** Furto e Lancio: riguardano gli strumenti di chi gioca, meglio evitarle. */
const STRUMENTI_ALTRUI: ReadonlySet<number> = new Set([168, 343, 374]);

/** Mosse imparate salendo di livello, più le MT compatibili. */
export function repertorio(s: Specie, livello: number, dati: DatiMosse, conMt: boolean): readonly number[] {
  return ricorda(REPERTORI, dati, (s.id * 128 + livello) * 2 + Number(conMt), () => {
    const mosse = [...dati.note(s.id, livello)];
    if (conMt) dati.mt.forEach((m, bit) => { if (impara(s, bit) && !mosse.includes(m)) mosse.push(m); });
    return mosse;
  });
}

/** Le stesse domande si fanno migliaia di volte: la prima risposta si ricorda. */
function ricorda<K, T>(memorie: WeakMap<DatiMosse, Map<K, T>>, dati: DatiMosse, chiave: K, calcola: () => T): T {
  const memoria = memorie.get(dati) ?? new Map<K, T>();
  memorie.set(dati, memoria);
  let valore = memoria.get(chiave);
  if (valore === undefined) memoria.set(chiave, valore = calcola());
  return valore;
}
const REPERTORI = new WeakMap<DatiMosse, Map<number, readonly number[]>>();
const PERICOLI = new WeakMap<DatiMosse, Map<number, number>>();
const ATTACCHI = new WeakMap<DatiMosse, Map<number, readonly Attacco[]>>();
const QUATTRO = new WeakMap<DatiMosse, Map<string, { mosse: readonly number[]; ruolo: Ruolo }>>();

/** Vero se tra le mosse ce n'è una che potenzia il suo attacco migliore. */
export function siPotenzia(s: Specie, livello: number, dati: DatiMosse, note: readonly number[]): boolean {
  const primo = attacchiDi(s, livello, dati, note)[0];
  return primo !== undefined && POTENZIAMENTI.some(([m, quale]) => note.includes(m) && (quale === 0 || quale === primo.categoria));
}

interface Attacco { m: number; tipo: number; categoria: number; valore: number }
/** Gli attacchi di tutto il repertorio, dal migliore. */
const attacchiNoti = (s: Specie, livello: number, dati: DatiMosse, conMt: boolean, campo = LIBERO) =>
  ricorda(ATTACCHI, dati, ((s.id * 128 + livello) * 2 + Number(conMt)) * 8 + campo.clima, () =>
    attacchiDi(s, livello, dati, repertorio(s, livello, dati, conMt), campo));

function attacchiDi(s: Specie, livello: number, dati: DatiMosse, mosse: readonly number[], campo = LIBERO): Attacco[] {
  const tetto = tettoPotenzaHardcore(livello);
  return mosse.flatMap((m) => {
    const { tipo, categoria, potenza, precisione } = dati.mossa(m);
    if (categoria === 0 || potenza < 20 || potenza > tetto || STRUMENTI_ALTRUI.has(m)) return [];
    if (SCOMODE.has(m) && !(m === SOLARRAGGIO && campo.clima === CLIMA.sole)) return [];
    const valore = potenza * (DA_SCONTARE[m] ?? 1) * resaConClima(m, tipo, precisione, campo.clima) *
      (categoria === 1 ? s.attacco : s.attaccoSpeciale) * (s.tipi.includes(tipo) ? 1.5 : 1);
    return [{ m, tipo, categoria, valore }];
  }).sort((a, b) => b.valore - a.valore || a.m - b.m);
}

/** Vero se a quel livello ha almeno un attacco che vale un turno: Magikarp con Splash e Ditto restano fuori. */
export const haAttacchi = (s: Specie, livello: number, dati: DatiMosse) =>
  attacchiNoti(s, livello, dati, usaMt(livello)).length > 0;

/** Quanto è pericolosa una specie a quel livello: danno, resistenza e velocità. */
export function pericolo(s: Specie, livello: number, dati: DatiMosse, conMt: boolean, campo = LIBERO): number {
  const chiave = ((s.id * 128 + livello) * 2 + Number(conMt)) * 10 + campo.clima * 2 + Number(campo.distorta ?? false);
  return ricorda(PERICOLI, dati, chiave, () => calcolaPericolo(s, livello, dati, conMt, campo));
}

function calcolaPericolo(s: Specie, livello: number, dati: DatiMosse, conMt: boolean, campo: Campo): number {
  const { clima } = campo;
  const abilita = abilitaMigliore(s, clima).numero;
  const attacchi = attacchiNoti(s, livello, dati, conMt, campo);
  if (attacchi.length === 0) return 0;
  const seconda = attacchi.find((a) => a.tipo !== attacchi[0]!.tipo)?.valore ?? 0;
  const danno = (attacchi[0]!.valore + seconda * 0.4) *
    abilitaConClima(abilita, attacchi[0]!.tipo, attacchi[0]!.categoria === 1, clima);
  const velocita = s.velocita * velocitaConClima(abilita, clima);
  const prontezza = campo.distorta ? Math.max(0.4, 1.5 - velocita / 100) : 1 + velocita / 200;
  const resistenza = ((s.ps + 40) * (s.difesa + s.difesaSpeciale * difesaSpecialeConClima(s.tipi, clima))) ** 0.6;
  return danno * resistenza * prontezza * (soffreClima(s.tipi, abilita, clima) ? 0.85 : 1);
}

export function mosseHardcore(
  s: Specie, livello: number, dati: DatiMosse, ruolo: Ruolo, conMt: boolean,
  /** Per le squadre con una strategia: il campo su cui combattono e le mosse che lo preparano. */
  { campo = LIBERO, apre = [], finezze = "", gemello = [] }:
  { campo?: Campo; apre?: readonly number[]; finezze?: Finezze; gemello?: readonly number[] } = {},
): { mosse: readonly number[]; ruolo: Ruolo } {
  return ricorda(QUATTRO, dati, `${s.id}/${livello}/${conMt}/${ruolo}/${campo.clima}/${apre.join()}/${finezze}/${gemello.join()}`, () =>
    scegliMosse(s, livello, dati, ruolo, conMt, campo, apre, finezze, gemello));
}

/** Per ogni tipo d'attacco, i tipi contro cui è superefficace: un bit ciascuno. */
const FORTE_CONTRO = Array.from({ length: 17 }, (_, attacco) => (
  Array.from({ length: 17 }, (_, t) => (efficacia(attacco, [t]) > 1 ? 1 << t : 0)).reduce((x, bit) => x | bit, 0)));
function quantiBit(x: number): number {
  let quanti = 0;
  for (; x !== 0; x &= x - 1) quanti++;
  return quanti;
}

function scegliMosse(
  s: Specie, livello: number, dati: DatiMosse, ruolo: Ruolo, conMt: boolean, campo: Campo, apre: readonly number[], finezze: Finezze,
  /** Le mosse di un compagno della stessa specie: qui se ne usano altre. */
  gemello: readonly number[],
): { mosse: readonly number[]; ruolo: Ruolo } {
  const note = repertorio(s, livello, dati, conMt).filter((m) => !gemello.includes(m));
  const attacchi = attacchiNoti(s, livello, dati, conMt, campo).filter((a) => !gemello.includes(a.m));
  const stati = SONNO_E_STATI.filter((m) => note.includes(m));
  const potenzia = POTENZIAMENTI
    .filter(([m, quale]) => note.includes(m) && (quale === 0 || quale === attacchi[0]?.categoria)).map(([m]) => m);
  const supporto = ruolo === "disturbo" ? [...stati.slice(0, 1), ...CAMPO.filter((m) => note.includes(m)).slice(0, 1)]
    : ruolo === "potenziamento" ? potenzia.slice(0, 1)
      : ruolo === "apertura" ? apre.filter((m) => note.includes(m)).slice(0, 2)
        : ruolo === "resistenza" ? [...LOGORANO.filter((m) => note.includes(m)).slice(0, 1), ...RIPRESE.filter((m) => note.includes(m)).slice(0, 1)]
          : [];
  // Senza la mossa giusta per il ruolo, tanto vale attaccare.
  if (supporto.length === 0) ruolo = "attacco";

  // Ogni attacco in più conta per i tipi che colpisce forte e che gli altri non coprono.
  const scelti: Attacco[] = [];
  let colpiti = 0;
  while (scelti.length < 4 - supporto.length) {
    let migliore: Attacco | null = null;
    let alto = 0;
    for (const a of attacchi) {
      if (scelti.some((x) => x.tipo === a.tipo)) continue;
      const voto = scelti.length === 0 ? a.valore : a.valore * (1 + quantiBit(FORTE_CONTRO[a.tipo]! & ~colpiti) * 0.35);
      if (migliore === null || voto > alto) [migliore, alto] = [a, voto];
    }
    if (migliore === null) break;
    colpiti |= FORTE_CONTRO[migliore.tipo]!;
    scelti.push(migliore);
  }
  if (finezze) rifinisci(s, scelti, dati, note, finezze, tettoPotenzaHardcore(livello));
  const mosse = [...scelti.map((a) => a.m), ...supporto];
  // Posti liberi: solo altri attacchi. Le mosse di stato restano a chi ha quel ruolo.
  for (const { m } of attacchi) if (mosse.length < 4 && !mosse.includes(m)) mosse.push(m);
  if (attacchi.length === 0) for (const m of [...note].reverse()) if (mosse.length < 4 && !mosse.includes(m)) mosse.push(m);
  return { mosse, ruolo };
}

/**
 * Le mosse che un allenatore esperto mette al posto del quarto attacco. "anticipo": un colpo che parte per primo, per
 * finire chi è quasi KO; "perno": Retromarcia o Invertivolt, per lasciare il posto a un compagno più adatto.
 */
export type Finezze = "" | "anticipo" | "perno";
/** Retromarcia e Invertivolt. */
export const PERNI: readonly number[] = [369, 521];
/** Escluse quelle che funzionano solo in certi turni: Bruciapelo, Sbigoattacco e Centripugno. */
const ANTICIPO_SCOMODO: ReadonlySet<number> = new Set([252, 389, 264]);

function rifinisci(
  s: Specie, scelti: Attacco[], dati: DatiMosse, note: readonly number[], finezze: Finezze, tetto: number,
): void {
  if (scelti.length < 3) return;
  const utile = (m: number) => {
    const x = dati.mossa(m);
    if (scelti.some((a) => a.m === m) || x.categoria === 0 || x.potenza > tetto) return false;
    if (finezze === "perno") return PERNI.includes(m);
    return x.priorita > 0 && x.potenza >= 40 && s.tipi.includes(x.tipo) && !ANTICIPO_SCOMODO.has(m) &&
      (x.categoria === 1 ? s.attacco >= s.attaccoSpeciale * 0.8 : s.attaccoSpeciale >= s.attacco * 0.8);
  };
  const forza = (m: number) => dati.mossa(m).potenza * (s.tipi.includes(dati.mossa(m).tipo) ? 1.5 : 1) *
    (dati.mossa(m).categoria === 1 ? s.attacco : s.attaccoSpeciale);
  const migliore = note.filter(utile).sort((a, b) => forza(b) - forza(a) || a - b)[0];
  if (migliore === undefined) return;
  const { tipo, categoria } = dati.mossa(migliore);
  scelti[scelti.length - 1] = { m: migliore, tipo, categoria, valore: 0 };
}

/** Con Evolcondensa rendono più da non evoluti. */
const DA_EVOLCONDENSA: ReadonlySet<number> = new Set([82, 112, 113, 233, 356]);
/** Oltre questo ritardo un Pokémon che poteva evolversi stona. */
const RITARDO = 5;
/** Vero per chi a quel livello dovrebbe già essere evoluto. */
export const incompleto = (s: Specie, livello: number, evolcondensa = true) => !(evolcondensa && DA_EVOLCONDENSA.has(s.id)) &&
  s.evoluzioni.some((e) => { const x = soglia(e); return x !== null && x + RITARDO <= livello; });

/** Abilità che contano in una lotta uno contro uno, con un voto; le altre valgono 2. */
const VOTI_ABILITA: Record<number, number> = {
  37: 10, 74: 10, 3: 9, 25: 9, 136: 9, 22: 8, 26: 8, 125: 8, 91: 8, 98: 8, 153: 7, 101: 7, 47: 7, 111: 7, 116: 7, 110: 7,
  88: 7, 45: 7, 2: 7, 70: 7, 117: 5, 99: 6, 92: 6, 89: 6, 32: 6, 24: 6, 160: 6, 18: 6, 10: 6, 11: 6, 31: 6, 78: 6, 114: 6,
  157: 6, 87: 5, 90: 5, 104: 6, 120: 6, 109: 5, 63: 5, 62: 5, 61: 5, 5: 5, 49: 5, 9: 5, 38: 5, 27: 5, 143: 4, 30: 3, 55: 4,
  94: 1, 129: 1, 100: 0, 103: 0, 96: 0, 54: -9, 112: -9,
};
/** Abilità che rendono solo con un clima, comprese quelle che lo portano. */
const VOTI_CON_CLIMA: Record<number, Record<number, number>> = {
  [CLIMA.pioggia]: { 2: 14, 33: 11, 87: 8, 44: 7, 93: 7 },
  [CLIMA.sole]: { 70: 14, 34: 11, 94: 9, 122: 8 },
  [CLIMA.sabbia]: { 45: 14, 146: 11, 159: 9, 8: 7 },
  [CLIMA.grandine]: { 117: 14, 115: 8, 81: 8 },
};
/** Portano un clima, oppure lo annullano (Antimeteo e Riparo). */
const CAMBIANO_CLIMA: ReadonlySet<number> = new Set([2, 70, 45, 117, 13, 76]);
const CONTRARIA = -5;
function votoAbilita(n: number, clima: number): number {
  if (n === 0) return -99;
  const suo = VOTI_CON_CLIMA[clima]?.[n];
  // Chi cambia il clima rovinerebbe la strategia dei compagni.
  return suo ?? (clima > 0 && CAMBIANO_CLIMA.has(n) ? CONTRARIA : VOTI_ABILITA[n] ?? 2);
}
/** Vero se l'abilità rende di più con quel clima. */
export const abilitaDaClima = (n: number, clima: number) => VOTI_CON_CLIMA[clima]?.[n] !== undefined;

/** Posto (1 e 2 normali, 3 nascosta) e numero dell'abilità migliore. */
export function abilitaMigliore(s: Specie, clima = 0): { posto: number; numero: number } {
  const voto = (n: number) => votoAbilita(n, clima);
  const posto = [1, 2].reduce((a, b) => (voto(s.abilita[b]!) > voto(s.abilita[a]!) ? b : a), 0);
  return { posto: posto + 1, numero: s.abilita[posto]! };
}

/** Pigrone e Lentoinizio rovinano anche i Pokémon più forti. */
const zavorrato = (s: Specie, clima: number) => {
  const { numero } = abilitaMigliore(s, clima);
  return numero > 0 && votoAbilita(numero, clima) < 0;
};

/** Forza massima dell'unico leggendario di un boss del finale: più alta per Ghecis e il Campione. Arceus è escluso. */
export const LEGGENDARI_MINORI = 600;
export const LEGGENDARI_MAGGIORI = 680;

export interface Ricerca {
  grado: Grado;
  livello: number;
  /** Tipo della squadra; null se è mista. */
  tipo: number | null;
  /** Vero per chi deve coprire le debolezze di quel tipo. */
  copre: boolean;
  usati: ReadonlySet<number>;
  tipiUsati: ReadonlySet<number>;
  /** Solo per i boss: da 0 (nella media) a 1 (i migliori in assoluto). */
  qualita?: number;
  /** Solo per i boss del finale: un leggendario entro questa forza. */
  leggendario?: number;
  /** Il campo su cui combatte la squadra, se ha una strategia. */
  campo?: Campo;
  /** Falso se nel gioco non c'è Evolcondensa. */
  evolcondensa?: boolean;
}

/** Chi può stare in una squadra di quel livello: evoluto quanto basta, non troppo forte e senza abilità dannose. */
export function possibiliIn(
  r: Pick<Ricerca, "grado" | "livello" | "campo" | "leggendario" | "evolcondensa">, pool: readonly Specie[], famiglie: Famiglie,
): readonly Specie[] {
  return unaVolta(pool, `possibili ${chiaveDi(r)}`, () => pool.filter((s) => !BABY.has(s.id) && !incompleto(s, r.livello, r.evolcondensa) && !zavorrato(s, r.campo?.clima ?? 0) &&
    (r.leggendario === undefined || (LEGGENDARI.has(s.id) && s.forza <= r.leggendario)) &&
    famiglie.livelloMinimo[s.id]! <= r.livello + (r.grado === "boss" ? 3 : 0) &&
    s.forza <= tettoForza(r.livello) + (r.grado === "boss" && r.livello > POCHE_RISORSE ? 40 : 0)));
}
const chiaveDi = (r: Pick<Ricerca, "grado" | "livello" | "campo" | "leggendario" | "evolcondensa">) =>
  `${r.grado === "boss"} ${r.livello} ${r.campo?.clima ?? 0} ${r.leggendario} ${r.evolcondensa}`;

/**
 * Elenchi ricavati da un elenco di partenza. Chi prepara i boss chiede centinaia di volte lo stesso, cambiando solo chi è
 * già in squadra: il resto si conta una volta sola. Vale finché vive l'elenco di partenza, che è di una partita sola.
 */
const ELENCHI = new WeakMap<readonly Specie[], Map<string, readonly Specie[]>>();
export function unaVolta(da: readonly Specie[], chiave: string, calcola: () => readonly Specie[]): readonly Specie[] {
  let fatti = ELENCHI.get(da);
  if (!fatti) ELENCHI.set(da, fatti = new Map());
  let elenco = fatti.get(chiave);
  if (!elenco) fatti.set(chiave, elenco = calcola());
  return elenco;
}

/** Un Pokémon forte per il suo livello: tra i migliori per i boss, buono per tutti gli altri. */
export function scegliHardcore(
  r: Ricerca, pool: readonly Specie[], famiglie: Famiglie, caso: Casuale, dati: DatiMosse, regole: Regole,
): number {
  const conMt = usaMt(r.livello);
  /** Dal più pericoloso. Togliere qualcuno da un elenco ordinato lo lascia ordinato: si ordina una volta sola. */
  const inOrdine = (elenco: readonly Specie[]) => {
    const voti = new Map(elenco.map((s) => [s.id, pericolo(s, r.livello, dati, conMt, r.campo)]));
    return [...elenco].sort((a, b) => voti.get(b.id)! - voti.get(a.id)! || a.id - b.id);
  };
  const chiave = `${chiaveDi(r)} ${r.campo?.distorta ?? false}`;
  const tutti = unaVolta(pool, `ordinati ${chiave}`, () => inOrdine(possibiliIn(r, pool, famiglie).filter((s) => haAttacchi(s, r.livello, dati))));
  const delTipo = r.tipo === null ? tutti : unaVolta(pool, `ordinati ${chiave} ${r.tipo} ${r.copre}`, () => {
    const nemici = debolezze(r.tipo!);
    const copre = (s: Specie) => nemici.some((n) => efficacia(n, s.tipi) < 1 &&
      attacchiNoti(s, r.livello, dati, conMt).some((a) => efficacia(a.tipo, [n]) > 1));
    return tutti.filter((s) => (r.copre ? copre(s) : s.tipi.includes(r.tipo!)));
  });
  const nuovi = (elenco: readonly Specie[]) => elenco.filter((s) => !r.usati.has(s.id));
  const adatti = nuovi(delTipo);
  const vari = r.tipo !== null ? adatti : adatti.filter((s) => !s.tipi.some((t) => r.tipiUsati.has(t)));
  let ordinati = vari.length >= 8 ? vari : adatti.length > 0 ? adatti : nuovi(tutti);
  if (ordinati.length === 0) ordinati = inOrdine(pool);
  const quota = (x: number) => Math.ceil(ordinati.length * x);
  const presto = r.livello < LIVELLO_AVVIATI;
  let [da, a] = r.grado === "scelto" && presto ? [quota(0.15), Math.max(12, quota(0.5))] : [0, Math.max(8, quota(0.2))];
  if (r.grado === "boss") {
    da = quota((1 - (r.qualita ?? 1)) * (r.livello <= POCHE_RISORSE ? 0.6 : 0.45));
    a = da + Math.max(6, quota(0.2));
  } else if (r.grado === "normale") {
    const [x, y] = regole.normali[presto ? 0 : 1];
    [da, a] = [quota(x), Math.max(quota(x) + 10, quota(y))];
  }
  const scelti = ordinati.slice(da, a);
  return caso.scegli(scelti.length > 0 ? scelti : ordinati).id;
}

/** Le MT danno a tutti attacchi di tipi diversi; nel primissimo percorso ancora no. */
export const usaMt = (livello: number) => livello >= 7;

/** La bacca che dimezza un colpo superefficace, nell'ordine dei tipi; contro il Normale non serve. */
const BACCA_CONTRO: readonly number[] = [0, 189, 192, 190, 191, 195, 194, 196, 199, 184, 185, 187, 186, 193, 188, 197, 198];
const [MUSCOLBANDA, SAGGIOCCHIALI, ABILCINTURA] = [266, 267, 268];
/**
 * Lo strumento di un allenatore qualunque: cambia da uno all'altro e cresce con il viaggio. Niente strumenti che
 * dipendono dalla fortuna, come Rapidartigli: deciderebbero loro la lotta.
 */
export function strumentoComune(
  s: Specie, livello: number, attacco: { tipo: number; categoria: number }, ultimo: boolean, usati: Set<number>, caso: Casuale,
): number {
  const cura = livello < 17 ? STRUMENTI.baccarancia : STRUMENTI.baccacedro;
  const paure = BACCA_CONTRO.map((bacca, tipo) => ({ bacca, danno: efficacia(tipo, s.tipi) })).filter((x) => x.bacca > 0 && x.danno > 1);
  const peggiore = paure.reduce((a, b) => (b.danno > a.danno ? b : a), { bacca: 0, danno: 1 }).bacca;
  const potenzia = POTENZIA_TIPO[attacco.tipo]!;
  const adatti = [
    ...(ultimo ? [cura, cura, cura] : [potenzia, potenzia, cura]),
    ...(livello >= 13 && peggiore ? [peggiore] : []),
    ...(livello >= 20 ? [STRUMENTI.baccaprugna] : []),
    ...(livello >= 25 ? [attacco.categoria === 1 ? MUSCOLBANDA : SAGGIOCCHIALI] : []),
    ...(livello >= 35 ? [ABILCINTURA] : []),
  ];
  const nuovi = adatti.filter((x) => !usati.has(x));
  const scelto = caso.scegli(nuovi.length > 0 ? nuovi : [cura]);
  usati.add(scelto);
  return scelto;
}

/** Lo strumento di chi conta: nella stessa squadra non si ripetono, bacche a parte. */
export function strumentoHardcore(
  s: Specie, livello: number, ruolo: Ruolo, posto: "primo" | "mezzo" | "ultimo",
  primaMossa: number, usati: Set<number>,
  /** Lo strumento che serve alla strategia, per chi prepara il campo. */
  proprio?: number,
  /** Gli strumenti dopo questo, nel gioco, non esistono. */
  ultimo = Infinity,
): number {
  const proposte = [
    ...(ruolo === "apertura" && proprio ? [proprio] : []),
    ...(ruolo === "resistenza" ? [STRUMENTI.avanzi] : []),
    ...(posto === "ultimo" ? [livello >= 30 ? STRUMENTI.avanzi : STRUMENTI.baccacedro] : []),
    ...(posto === "primo" ? [STRUMENTI.focalnastro] : []),
    ...(s.evoluzioni.length > 0 ? [STRUMENTI.evolcondensa] : []),
    ...(ruolo === "attacco" && livello >= 35 ? [STRUMENTI.assorbisfera] : []),
    ...(ruolo === "potenziamento" ? [STRUMENTI.baccaprugna] : []),
    POTENZIA_TIPO[primaMossa]!,
  ];
  const scelto = proposte.find((x) => x <= ultimo && (x === STRUMENTI.baccacedro || !usati.has(x))) ?? STRUMENTI.baccacedro;
  usati.add(scelto);
  return scelto;
}

/** Cure che il boss usa in lotta: Superpozione, Iperpozione o Ricarica Totale. */
export const curaDaBoss = (livello: number) => (livello <= POCHE_RISORSE ? 26 : livello < 40 ? 25 : 23);
