// Codici dei giochi, percorsi dei file e numeri dei testi ricavati da
// Universal Pokémon Randomizer FVX (GPL-3.0), romentries/gen5_offsets.ini:
// https://github.com/upr-fvx/universal-pokemon-randomizer-fvx
import { ErroreRom } from "../core/errori.ts";
import type { Rom } from "../core/nds.ts";
import type { TestoRegalo } from "../dati/regali.ts";
import { PROFILI_JOHTO } from "./johto.ts";
import { PROFILI_QUARTA } from "./quarta.ts";

export const NOMI_ARCHIVI = [
  "testi", "statistiche", "esperienza", "mosseApprese", "evoluzioni", "mosse",
  "script", "allenatori", "squadre", "selvatici",
] as const;
export type NomeArchivio = (typeof NOMI_ARCHIVI)[number];

/** Allenatori che non possono ricevere tutti i Pokémon in più. */
export interface LimitiSquadre {
  /** Prime lotte, quando chi gioca ha solo lo starter: nessuna aggiunta. */
  primeLotte: readonly number[];
  /** Lotte con più allenatori insieme, alleati compresi: al massimo tre Pokémon. */
  insieme: readonly number[];
  /** Capipalestra, capi del Team Plasma, Superquattro e Campioni, rivincite e modalità Sfida comprese. */
  boss: readonly number[];
  /** Lotte da non toccare: N con il solo drago leggendario. Cambiano al massimo i livelli. */
  fissi: readonly number[];
  /** Tipo di palestre e Superquattro, dove la squadra originale non basta a capirlo. */
  temi?: Readonly<Record<number, number>>;
  /**
   * Palestre di ogni regione: prima il capopalestra, poi le sue altre squadre e i suoi allievi. Nella Hardcore una palestra
   * con troppo poca scelta può cambiare tipo. Elenchi da Universal Pokémon Randomizer FVX (GPL-3.0).
   */
  palestre?: readonly (readonly (readonly number[])[])[];
  /** Rivali e amici con uno starter. Se manca, si riconoscono dallo starter. */
  rivali?: readonly number[];
  /** Lotte di storia che contano, oltre a boss e rivali: dalla versione 7 la Hardcore le prepara con la stessa cura. */
  importanti?: readonly number[];
  /** Fra quelle, chi si affronta uno dopo l'altro: ognuno da solo deve pesare meno. */
  inFila?: readonly number[];
}

/** Un punto della storia con uno o più boss. */
export interface Tappa {
  /** Nome italiano, usato se la ROM non lo dà. */
  nome: string;
  /** Per ogni boss: storia e poi, se c'è, modalità Sfida. Il primo dà il limite di livello. */
  boss: readonly (readonly number[])[];
  /** Altri boss che si affrontano in questa parte del viaggio, prima di quello che la chiude. */
  altri?: readonly number[];
  /**
   * Luoghi che si aprono prima di questa tappa e dopo la precedente. Ogni luogo è l'elenco dei suoi
   * file degli incontri: nella Nuzlocke vale una cattura per luogo.
   */
  luoghi: readonly (readonly number[])[];
  /** Finale della storia: con la Hardcore ha un leggendario, fra i compagni o come ultimo Pokémon. */
  finale?: "compagno" | "asso";
  /** Superquattro e Campione: si affrontano di fila, con gli stessi sei Pokémon. */
  lega?: true;
  /** Le lotte più dure del gioco originale: devono restarlo anche con la Normale. */
  culmine?: true;
  /** Dopo la storia: dura quanto la tappa con questo numero, invece di seguire l'ordine. */
  comeTappa?: number;
  /** Risultato voluto in Hardcore (vedi `esitoLotta`), se in questo gioco non vale quello comune: dalla versione 7 e dalla 10. */
  hardcore?: readonly [dallaSette: number, dallaDieci: number];
}

export interface DatiStarter {
  /** Archivi: testi della storia, sprite dei Pokémon, disegni della valigetta. */
  storia: string;
  sprite: string;
  valigetta: string;
  /** File dello script che consegna il Pokédex (in Nero 2 e Bianco 2 anche gli starter), dei testi della scelta e overlay dei versi. */
  script: number;
  testo: number;
  overlay: number;
  /** Riga del testo sul primo starter; gli altri due stanno nelle righe prima. */
  riga: number;
  /** File con i nomi dei tipi; null: si cerca nella ROM. */
  tipi: number | null;
  /** Nero e Bianco: file di script -> posizioni in cui compare ognuno dei tre starter. */
  punti?: Readonly<Record<number, readonly (readonly number[])[]>>;
}

/** Negozi di Nero e Bianco: l'elenco della merce sta dentro il codice del gioco. */
export interface NegoziNelCodice {
  overlay: number;
  /** Posizioni nell'overlay: indirizzi degli elenchi e quanti oggetti contiene ognuno. */
  indirizzi: number;
  quantita: number;
  quanti: number;
  strumenti: string;
}

export interface DatiNegozi {
  /** Archivi: merce di ogni negozio, quantità, dati degli strumenti (prezzi compresi). */
  merce: string;
  dimensioni: string;
  strumenti: string;
  /** Oggetti dei Meandri Nascosti. */
  meandri: string;
  /** Posizione della prima quantità nel suo file. */
  inizioDimensioni: number;
}

interface ProfiloComune {
  codice: string;
  nome: string;
  lingua: string;
  /** "supportato" solo dopo una prova completa in emulatore con la ROM reale. */
  stato: "sperimentale" | "supportato";
  /** Numeri dei file con i nomi, dentro l'archivio dei testi. */
  testi: { specie: number; strumenti: number; mosse: number; luoghi: number; allenatori: number; classi: number; abilita: number };
  limiti: LimitiSquadre;
  /** I boss della storia, in ordine di viaggio. */
  tappe: readonly Tappa[];
}

/** Nero, Bianco, Nero 2 e Bianco 2. */
export interface ProfiloQuinta extends ProfiloComune {
  generazione: 5;
  archivi: Record<NomeArchivio, string>;
  /** Tabella delle mappe, per sapere in che luogo si trova ogni zona di incontri. */
  mappe: { percorso: string; bit: number };
  starter: DatiStarter;
  negozi: DatiNegozi | NegoziNelCodice;
  /** Archivio con gli script che scelgono le mosse avversarie: si cambiano solo se sono quelli previsti. */
  intelligenza: string;
  /** Archivio e riga del messaggio "ha ricevuto…!". */
  regali: { storia: string } & TestoRegalo;
}

/** Diamante, Perla e Platino da una parte, HeartGold e SoulSilver dall'altra: stesso motore, dati in ordine diverso. */
export type Regione = "sinnoh" | "johto";

/** Quarta generazione. */
export interface ProfiloQuarta extends ProfiloComune {
  generazione: 4;
  regione: Regione;
  archivi: Record<Exclude<NomeArchivio, "script">, string>;
  /** Script del gioco: servono solo a starter e regali, quindi se mancano la ROM va bene lo stesso. */
  script: string;
  /** Schermata della scelta iniziale: overlay con il codice, file del testo e, a Sinnoh, file con le categorie del Pokédex. */
  starter: { overlay: number; testo: number; categorie?: number };
  /** Vero se si salvano anche i bolli delle Ball degli allenatori: tutti tranne Diamante e Perla. */
  bolli: boolean;
  /** Tabella delle mappe nel codice principale, elenco delle mappe e byte che occupa il numero del luogo. */
  mappe: { tabella: number; elenco: string; byteNome: 1 | 2 };
  /** Quante zone ha il gioco, livelli attesi in alcune ([zona, minimo, massimo]) e zone mai usate. */
  zone: { quante: number; riscontri: readonly (readonly [number, number, number])[]; inutili: readonly number[] };
  speciali: SpecialiSinnoh | SpecialiJohto;
  /** Posizione, nel codice principale, dell'indirizzo dei negozi; dati degli strumenti e primo numero senza dati. */
  negozi: { puntatore: number; strumenti: string; primoVuoto: number };
}
/** Diamante, Perla e Platino. */
export interface ProfiloSinnoh extends ProfiloQuarta {
  regione: "sinnoh";
  starter: Required<ProfiloQuarta["starter"]>;
  speciali: SpecialiSinnoh;
}
/** Archivio degli incontri fuori dalle zone, file dei tre gruppi degli alberi di miele, zone del giardino e della palude. */
export interface SpecialiSinnoh {
  percorso: string; miele: readonly [number, number, number]; giardino: readonly number[]; palude: readonly number[];
}
/** Alberi da colpire con Bottintesta (un file per mappa), aree della Zona Safari e gara di cattura. */
export interface SpecialiJohto { alberi: string; safari: string; gara: string }
export type Profilo = ProfiloQuinta | ProfiloQuarta;

const COMUNI = {
  testi: "a/0/0/2", statistiche: "a/0/1/6", esperienza: "a/0/1/7",
  mosseApprese: "a/0/1/8", evoluzioni: "a/0/1/9", mosse: "a/0/2/1",
};
// Elenchi ricavati da Gen5Constants.java di Universal Pokémon Randomizer FVX (GPL-3.0).
// Per i seguiti si uniscono i numeri di Nero 2 e Bianco 2, più le lotte in cui il rivale
// (368-370, 588-590, 701-703, 794-796) o l'altro protagonista (360-365) è alleato.
const tra = (da: number, a: number) => Array.from({ length: a - da + 1 }, (_, i) => da + i);
const LIMITI_SEGUITI: LimitiSquadre = {
  primeLotte: [161, 162, 163],
  insieme: [
    342, 347, 356, 374, 375, 376, 377, 494, 495, 496, 614, 615, 643, 644, 704, 705, 797, 798, 799,
    807, 809, 513, 514, 519, 520, 521, 522, 602, 603, 786, 787, 788, 789, 790, 791, 792, 793,
    360, 361, 362, 363, 364, 365, 368, 369, 370, 588, 589, 590, 701, 702, 703, 794, 795, 796,
  ],
  boss: [
    153, 154, 155, 156, 157, 158, 159, 160, 764, 765, 766, 767, 768, 769, 770, 771, 344, 345,
    38, 39, 40, 41, 143, 144, 145, 146, 341, 536, 772, 773, 774, 775, 776, 777, 778, 779, 780, 781,
    // Dopo la storia: Acromio, N nelle quattro stagioni, Nardo, Camilla.
    813, 782, 783, 784, 785, 582, 456,
  ],
  fissi: [5, 6],
  // Acromio a metà viaggio, Violetto due volte, le Ombre: la prima da sola, poi tutte e tre di seguito.
  importanti: [358, 497, 584, 583, 348, 498, 499],
  inFila: [348, 498, 499],
  palestre: [[
    [156, 764, 171, 172], [157, 765, 178, 179], [154, 766, ...tra(734, 737)], [153, 767, 621, 148, 207, 208, 209], [158, 768, ...tra(319, 325)],
    [155, 769, ...tra(149, 152), 332], [159, 770, ...tra(381, 385)], [160, 771, ...tra(350, 355)],
  ]],
};
/** Ordine di viaggio e luoghi di Nero 2 e Bianco 2: gli indici sono i file degli incontri. */
const TAPPE_SEGUITI: readonly Tappa[] = [
  // Percorsi 19 e 20, Fattoria Venturia, acque di Alisopoli.
  { nome: "Komor", boss: [[156, 764]], luoghi: [[128], [129], [44, 45], [3]] },
  // Zondopoli e zona industriale.
  { nome: "Velia", boss: [[157, 765]], luoghi: [[4], [46, 47]] },
  // Austropoli e fogne.
  { nome: "Artemisio", boss: [[154, 766]], luoghi: [[1], tra(37, 41)] },
  // Percorso 4, deserto, Castello Sepolto, Percorso 16, bosco.
  { nome: "Camelia", boss: [[153, 767]], luoghi: [[104, 105], [10, 11], [12, 13], [125], [126]] },
  // Percorso 5, ponte mobile.
  { nome: "Rafan", boss: [[158, 768]], luoghi: [[106], [96]] },
  // Percorso 6, Cava Pontile, Cava Pietrelettrica, Percorso 7, Torre Cielo, passaggio antico.
  { nome: "Anemone", boss: [[155, 769]], luoghi: [[107], tra(108, 110), tra(20, 22), [111], tra(112, 115), tra(81, 83)] },
  // Monte Vite, casa strana, Spiraria, Percorsi 13, 12, 11 e 9, baia, ponte.
  { nome: "Aristide", boss: [[159, 770]], luoghi: [tra(48, 60), tra(61, 70), [132], [121], [43], [120], [97], [119], [118]] },
  // Percorso 14, sacrario, Grecalopoli, Percorso 21.
  { nome: "Ciprian", boss: [[160, 771]], luoghi: [[122], [123], [5], [134]] },
  // Grotta costiera, Percorso 22, Fossa Gigante.
  { nome: "Acromio", boss: [[344]], luoghi: [[93, 94], [130], tra(32, 36)], finale: "asso" },
  { nome: "Ghecis", boss: [[345]], luoghi: [], finale: "asso", culmine: true },
  // Percorso 23, Via Vittoria.
  { nome: "Superquattro", boss: [[38, 772], [40, 773], [41, 775], [39, 774]], luoghi: [[131], [31, ...tra(71, 80)]], finale: "compagno", lega: true },
  { nome: "Iris", boss: [[341, 776]], luoghi: [], finale: "asso", culmine: true, lega: true },
];
const LIMITI_PRIMI: LimitiSquadre = {
  primeLotte: [53, 54, 55, 59, 60, 61, 64],
  insieme: [56, 57, 58, 62, 63, 90, 91, 92, 401, 402],
  boss: [
    11, 12, 13, 21, 22, 23, 24, 25, 131, 132, 133, 228, 229, 230, 231, 232, 407,
    563, 564, 565, 566, 567, 586, 587,
  ],
  fissi: [],
  // N durante il viaggio, dopo la prima lotta.
  importanti: [65, 89, 218],
  // La prima palestra cambia con lo starter: resta com'è. L'ottava ha un capo diverso in Nero e in Bianco.
  palestre: [[
    [21, 86, 87, 88], [22, 196, 198, 199, 200], [23, 66, 67, 68, 69], [24, 201, 202, 203, 95, 168], [25, 125, 127, 128, 70, 71],
    [131, ...tra(212, 217)], [132, 133, 265, 266, 267, 269, 270, 271, 274, 275],
  ]],
};
/** Nero 2 e Bianco 2. */
const SEGUITI = {
  archivi: {
    ...COMUNI, script: "a/0/5/6", allenatori: "a/0/9/1", squadre: "a/0/9/2", selvatici: "a/1/2/7",
  },
  testi: { specie: 90, strumenti: 64, mosse: 403, luoghi: 109, allenatori: 382, classi: 383, abilita: 374 },
  mappe: { percorso: "a/0/1/2", bit: 13 },
  limiti: LIMITI_SEGUITI,
  starter: {
    storia: "a/0/0/3", sprite: "a/0/0/4", valigetta: "a/2/0/2",
    script: 854, testo: 169, riga: 37, tipi: 398, overlay: 316,
  },
  negozi: { merce: "a/2/8/2", dimensioni: "a/2/8/3", strumenti: "a/0/2/4", meandri: "a/2/7/3", inizioDimensioni: 0x3c },
  intelligenza: "a/1/6/9",
  // Lo dice lo scienziato che riporta in vita i fossili.
  regali: { storia: "a/0/0/3", file: 439, riga: 7 },
  tappe: TAPPE_SEGUITI,
};
/**
 * Ordine di viaggio e luoghi di Nero e Bianco. File degli incontri e luoghi si corrispondono come in
 * Gen5Constants.java e Gen5EncounterAreaTagger.java di Universal Pokémon Randomizer FVX (GPL-3.0).
 * Restano fuori i luoghi che si aprono solo a storia finita.
 */
const TAPPE_PRIMI: readonly Tappa[] = [
  // Percorsi 1 e 2, Cantiere dei Sogni.
  { nome: "Spighetto, Chicco e Maisello", boss: [[12], [11], [13]], luoghi: [[77], [78], [3]] },
  // Percorso 3 e la sua grotta.
  { nome: "Aloé", boss: [[21]], luoghi: [[79], [80, 81]] },
  // Bosco Girandola.
  { nome: "Artemisio", boss: [[22]], luoghi: [[5, 6]] },
  // Percorso 4, deserto, primi piani del Castello Sepolto, Percorso 16 e bosco vicino.
  { nome: "Camelia", boss: [[23]], luoghi: [[82], [7, 8], [9, 10, 38, 39], [107], [108]] },
  // Percorso 5, ponte mobile, magazzini frigoriferi, Libecciopoli.
  { nome: "Rafan", boss: [[24]], luoghi: [[83], [74], [40], [1]] },
  // Percorso 6, Cava Pietrelettrica, Percorso 7, Torre Cielo.
  { nome: "Anemone", boss: [[25]], luoghi: [[84], tra(41, 43), [88], tra(89, 92)] },
  // Monte Vite, grotta del Percorso 6, Mistralopoli, Percorsi 17 e 18, laboratorio.
  { nome: "Silvestro", boss: [[131]], luoghi: [tra(44, 47), [85, 86], [2], [111], [109], [72]] },
  // Torre Dragospira, Percorso 8, palude, Percorso 9, piani più bassi del Castello Sepolto.
  { nome: "Aristide e Iris", boss: [[133], [132]], luoghi: [tra(48, 51), [93], [94], [95], [...tra(11, 14), ...tra(33, 37)]] },
  // Percorso 10, Via Vittoria.
  { nome: "Superquattro", boss: [[228], [230], [231], [229]], luoghi: [[99, 100], tra(52, 67)], finale: "compagno", lega: true },
  { nome: "N", boss: [[586], [587]], luoghi: [], finale: "asso", culmine: true, lega: true },
  { nome: "Ghecis", boss: [[232]], luoghi: [], finale: "asso", culmine: true, lega: true },
];
/** Nero e Bianco. */
const PRIMI = {
  archivi: {
    ...COMUNI, script: "a/0/5/7", allenatori: "a/0/9/2", squadre: "a/0/9/3", selvatici: "a/1/2/6",
  },
  testi: { specie: 70, strumenti: 54, mosse: 203, luoghi: 89, allenatori: 190, classi: 191, abilita: 182 },
  mappe: { percorso: "a/0/1/2", bit: 16 },
  limiti: LIMITI_PRIMI,
  starter: {
    storia: "a/0/0/3", sprite: "a/0/0/4", valigetta: "a/2/0/5",
    script: 792, testo: 430, riga: 18, tipi: null, overlay: 223,
    punti: {
      782: [[639, 644, 0x361, 0x5fd], [687, 692, 0x356, 0x5f2], [716, 721, 0x338, 0x5d4]],
      304: [[0xf9, 0x19c], [0x11c, 0x1c4], [0x12c, 0x1d9]],
    },
  },
  // In Nero 2 è a/1/6/9: gli archivi vicini (scambi, zone del Pokédex) qui sono tutti spostati di due posti.
  intelligenza: "a/1/7/1",
  // La frase che il gioco usa quando regala una delle tre scimmie (script 304).
  regali: { storia: "a/0/0/3", file: 160, riga: 7 },
  tappe: TAPPE_PRIMI,
};
/** Posizioni di indirizzi e quantità dei negozi: cambiano con la versione e con la lingua. */
const NEGOZI_PRIMI: Readonly<Record<string, readonly [number, number]>> = {
  IRBI: [0x56288, 0x516ca], IRBO: [0x562a8, 0x516de], IRBF: [0x562a8, 0x516d6], IRBD: [0x562a8, 0x516d6],
  IRBS: [0x562a8, 0x516e2], IRBJ: [0x55fa8, 0x513ea], IRBK: [0x56288, 0x516ce],
  IRAI: [0x56288, 0x516c2], IRAO: [0x562a8, 0x516d6], IRAF: [0x56288, 0x516ce], IRAD: [0x56288, 0x516ce],
  IRAS: [0x562a8, 0x516da], IRAJ: [0x55fa8, 0x513e2], IRAK: [0x56288, 0x516c6],
};
function negoziPrimi(codice: string): NegoziNelCodice {
  const [indirizzi, quantita] = NEGOZI_PRIMI[codice]!;
  return { overlay: 21, indirizzi, quantita, quanti: 26, strumenti: "a/0/2/4" };
}

// Il primo gioco e la prima lingua sono quelli che proviamo per primi.
const GIOCHI = [
  { prefisso: "IRE", nome: "Nera 2", dati: SEGUITI },
  { prefisso: "IRD", nome: "Bianca 2", dati: SEGUITI },
  { prefisso: "IRB", nome: "Nera", dati: PRIMI },
  { prefisso: "IRA", nome: "Bianca", dati: PRIMI },
];
/** Ultima lettera del codice del gioco. */
const LINGUE = [
  ["I", "italiano"], ["O", "inglese"], ["F", "francese"], ["D", "tedesco"],
  ["S", "spagnolo"], ["J", "giapponese"], ["K", "coreano"],
] as const;

/** Giochi della quinta generazione. */
export const PROFILI: ProfiloQuinta[] = GIOCHI.flatMap((gioco) => LINGUE.map(([lettera, lingua]) => {
  const codice = gioco.prefisso + lettera;
  return {
    generazione: 5 as const, codice, nome: `Pokémon Versione ${gioco.nome} (${lingua})`, lingua, stato: "sperimentale" as const,
    ...gioco.dati, negozi: "negozi" in gioco.dati ? gioco.dati.negozi : negoziPrimi(codice),
    // In Nero e Bianco giapponesi i nomi delle mosse stanno un file più avanti.
    testi: { ...gioco.dati.testi, ...(lettera === "J" && !("negozi" in gioco.dati) ? { mosse: 204 } : {}) },
  };
}));

/** Tutti i giochi, di quarta e quinta generazione. */
export const TUTTI_I_PROFILI: readonly Profilo[] = [...PROFILI, ...PROFILI_QUARTA, ...PROFILI_JOHTO];

export function riconosci(rom: Rom): Profilo {
  const profilo = TUTTI_I_PROFILI.find((p) => p.codice === rom.codice);
  if (!profilo) {
    throw new ErroreRom("gioco_sconosciuto", `Codice ROM non riconosciuto: ${rom.codice}`);
  }
  return profilo;
}
