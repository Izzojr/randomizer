import { ULTIMA_SPECIE } from "../dati/specie.ts";

export type Livello = 1 | 2 | 3 | 4 | 5 | 6;
/** Il 6, "Ragionati", è pensato per la Nuzlocke. */
export const LIVELLI: readonly Livello[] = [1, 2, 3, 4, 5, 6];
/** Le lotte hanno in più lo zero: squadre originali. */
export type LivelloLotte = 0 | 1 | 2 | 3 | 4;
/** Il 4 è la Hardcore. */
export const LIVELLI_LOTTE: readonly LivelloLotte[] = [0, 1, 2, 3, 4];

export const LEGGENDARI_SCELTE = ["auto", "si", "no"] as const;
export const VARIAZIONI_LIVELLI = [-10, 0, 10, 20, 30, 40, 50] as const;
/** Pokémon in più per gli allenatori. "auto" dipende dalle Lotte. L'ordine conta: è nel codice. */
/** Le ultime due esistono dalla versione 7. */
export const AGGIUNTE_SCELTE = ["auto", "nessuno", "uno", "due", "crescente", "sorpresa", "piene"] as const;
const AGGIUNTE_DA_7 = 5;
/** L'ordine conta: è nel codice. Con "scelti" valgono i numeri in `starterScelti`. */
export const STARTER_SCELTE = ["originali", "equilibrati", "sorpresa", "scelti"] as const;
/** "auto": riforniti solo con le Lotte Hardcore. L'ordine conta: è nel codice. */
export const NEGOZI_SCELTE = ["auto", "originali", "riforniti"] as const;
/** Se i negozi vendono di più: così la pagina mostra un interruttore, qualunque sia il codice. */
export const negoziRiforniti = (o: Pick<Opzioni, "negozi" | "lotte">) => o.negozi === "riforniti" || (o.negozi === "auto" && o.lotte === 4);
/** L'interruttore torna "auto" quando è come lo vuole la difficoltà, così i codici restano quelli di sempre. */
export const negoziDa = (accesi: boolean, lotte: number): Opzioni["negozi"] => (
  accesi === (lotte === 4) ? "auto" : accesi ? "riforniti" : "originali");
/** Soldi vinti lottando: l'ordine conta, è nel codice. Dalla versione 7; con "normali" il codice non ne parla. */
export const PREMI_SCELTE = ["normali", "alti", "doppi", "tripli"] as const;
export const VOLTE_PREMI: Readonly<Record<(typeof PREMI_SCELTE)[number], number>> = { normali: 1, alti: 1.5, doppi: 2, tripli: 3 };
export const ESPERIENZA_SCELTE = ["normale", "veloce", "velocissima"] as const;

/**
 * Novità da accendere una per una, tutte spente in partenza, con la lettera che hanno nel codice.
 * L'ordine e le lettere non devono cambiare mai: si può solo aggiungere in fondo.
 */
export const EXTRA = {
  mn: "M", mt: "T", corsa: "C", testi: "I", barre: "B", uova: "U", box: "X", scambi: "S", oggetti: "O", abilita: "A", tipi: "P",
  condividi: "E", cattura: "K", mosse: "L",
} as const;
export type Extra = keyof typeof EXTRA;
export const NOMI_EXTRA = Object.keys(EXTRA) as Extra[];
/** Quelle che rendono il gioco più comodo, senza toccare la sfida: poi quelle che lo rendono più imprevedibile. */
export const COMODITA = ["mn", "mt", "corsa", "testi", "barre", "uova", "box", "condividi", "cattura"] as const satisfies readonly Extra[];
export const CAOS = ["scambi", "oggetti", "abilita", "tipi"] as const satisfies readonly Extra[];
/** Aiutano la squadra di chi gioca: cambiano la sfida, quindi non sono comodità. */
export const RINFORZI = ["mosse"] as const satisfies readonly Extra[];
/** Da Nero in poi le MT durano già per sempre e le barre sono già veloci. */
const GIA_COSI: Record<4 | 5, readonly Extra[]> = { 4: [], 5: ["mt", "barre"] };
export const giaCosi = (extra: Extra, generazione: 4 | 5) => GIA_COSI[generazione].includes(extra);
/** Quanti tipi esistono in questi giochi. */
export const QUANTI_TIPI = 17;

export interface Opzioni {
  percorsi: Livello;
  lotte: LivelloLotte;
  /** Vale solo con squadre casuali (Lotte 1 o più). */
  aggiunte: (typeof AGGIUNTE_SCELTE)[number];
  evoluzioniSenzaScambi: boolean;
  /** "auto": compaiono solo con Percorsi 5. */
  leggendari: (typeof LEGGENDARI_SCELTE)[number];
  /** Variazione percentuale dei livelli, uguale per Pokémon selvatici e allenatori. */
  livelli: (typeof VARIAZIONI_LIVELLI)[number];
  esperienza: (typeof ESPERIENZA_SCELTE)[number];
  negozi: (typeof NEGOZI_SCELTE)[number];
  /** Quanto pagano gli allenatori sconfitti. */
  premi: (typeof PREMI_SCELTE)[number];
  /** Un Pokémon in regalo ogni due palestre. */
  regali: boolean;
  starter: (typeof STARTER_SCELTE)[number];
  /** Vuoto, oppure tre specie diverse. */
  starterScelti: readonly number[];
  /** Novità accese, nell'ordine di `EXTRA`. */
  extra: readonly Extra[];
  /** Sfida "un solo tipo": numero del tipo, null se spenta. */
  tema: number | null;
  /** Versione dei generatori (vedi `MOTORE`): i codici già condivisi tengono la loro. */
  versione: number;
  seme: string;
}

/**
 * Versione dei generatori: va alzata quando cambiano i Pokémon di una partita, lasciando com'erano le versioni di
 * prima (lo controlla `test/motore.test.ts`). 1: la prima; 2: la prima con le regole di "un solo tipo"; 3: avversari
 * che ragionano, squadre con mosse più furbe, selvatici più vari; 4: gli stessi Pokémon della 3, con tutti i negozi pieni; 5: come la 4,
 * ma chi all'inizio ha una mossa traditrice (Autodistruzione, Ira di Drago…) cede il posto a un altro; 6: prime zone più
 * diverse tra una partita e l'altra, in Hardcore allenatori normali meno innocui e un terzo Pokémon al rivale; 7: boss più duri in
 * Difficile e soprattutto in Hardcore, ognuno con la sua forza voluta, e negozi riforniti che
 * seguono il viaggio, con un negozio di sole MT; 8: come la 7, ma in Hardcore i Pokémon degli avversari sono allenati anche nei
 * giochi veri, dove la 7 non trovava il punto giusto; 9: come la 8, ma lo sono anche in Nero, Bianco e seguiti;
 * 10: boss, rivali e lotte di storia della Hardcore ancora più duri, con punti allenamento che crescono prima.
 */
export const MOTORE = 10;
/** Le versioni che la pagina sa ancora rifare identiche: per la sfida "un solo tipo" la prima non c'è più. */
const VERSIONI: Record<"libera" | "tema", readonly number[]> = { libera: [1, 3, 4, 5, 6, 7, 8, 9, MOTORE], tema: [2, 3, 4, 5, 6, 7, 8, 9, MOTORE] };

export const PREDEFINITE: Omit<Opzioni, "seme"> = {
  percorsi: 3,
  lotte: 2,
  aggiunte: "auto",
  evoluzioniSenzaScambi: true,
  leggendari: "auto",
  livelli: 0,
  esperienza: "normale",
  negozi: "auto",
  premi: "normali",
  regali: false,
  starter: "originali",
  starterScelti: [],
  extra: [],
  tema: null,
  versione: MOTORE,
};

export type Ferma = "aggiunte" | "leggendari" | "tema";
/**
 * Scelte che con quei selvatici e quegli allenatori non cambierebbero niente: la pagina le blocca e dice perché.
 * L'elenco viene da una misura sulle ROM; `test/opzioni.test.ts` controlla che sia ancora vero.
 */
export function ferme({ percorsi, lotte }: Pick<Opzioni, "percorsi" | "lotte">): readonly Ferma[] {
  return [
    ...(lotte === 0 ? ["aggiunte" as const] : []),
    ...(lotte === 0 && percorsi === 1 ? ["leggendari" as const] : []),
    ...(percorsi < 3 ? ["tema" as const] : []),
  ];
}
/** Le scelte bloccate tornano al valore di partenza: così il codice dice solo ciò che succede davvero. */
export function pulisci(o: Opzioni): Opzioni {
  return { ...o, ...Object.fromEntries(ferme(o).map((nome) => [nome, PREDEFINITE[nome]])) };
}

/** Le quattro difficoltà: ognuna imposta queste scelte, modificabili una per una. I negozi sono a parte: accesi o spenti, il nome resta. */
const COMUNI = { percorsi: 3, livelli: 0, aggiunte: "auto", esperienza: "normale" } as const;
export type Impostazione = Pick<Opzioni, "percorsi" | "lotte" | "livelli" | "aggiunte" | "esperienza">;
export const DIFFICOLTA = {
  facile: { ...COMUNI, lotte: 1 },
  normale: { ...COMUNI, lotte: 2 },
  difficile: { ...COMUNI, lotte: 3, livelli: 10 },
  hardcore: { ...COMUNI, percorsi: 6, lotte: 4, livelli: 10, esperienza: "veloce" },
} as const satisfies Record<string, Impostazione>;
export type Difficolta = keyof typeof DIFFICOLTA;

/** La difficoltà che corrisponde a queste scelte; null se sono state personalizzate. */
export function difficoltaDi(o: Impostazione): Difficolta | null {
  const nomi = Object.keys(DIFFICOLTA) as Difficolta[];
  return nomi.find((nome) => (Object.entries(DIFFICOLTA[nome]) as [keyof Impostazione, unknown][])
    .every(([chiave, valore]) => o[chiave] === valore)) ?? null;
}

export const nuovoSeme = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0"))
    .join("").toUpperCase();

/** Versione che ha creato un codice: i primi non la dicono. */
export const motoreDi = (codice: string) => Number(/\.V(\d{1,3})\.[^.]+$/.exec(codice.trim())?.[1] ?? 1);
/** Vero se quel codice oggi dà ancora la stessa partita. */
export const codiceAttuale = (codice: string) => VERSIONI[/\.T\d+\./.test(codice) ? "tema" : "libera"].includes(motoreDi(codice));

/** Codice da condividere: stesso codice e stessa ROM di partenza = stesso risultato. */
export function codiceDa(o: Opzioni): string {
  return [
    `P${o.percorsi}`,
    `L${o.lotte}`,
    `E${Number(o.evoluzioniSenzaScambi)}`,
    `G${LEGGENDARI_SCELTE.indexOf(o.leggendari)}`,
    `W${o.livelli}`,
    `X${ESPERIENZA_SCELTE.indexOf(o.esperienza)}`,
    `A${AGGIUNTE_SCELTE.indexOf(o.aggiunte)}`,
    `N${NEGOZI_SCELTE.indexOf(o.negozi)}`,
    `R${Number(o.regali)}`,
    [`S${STARTER_SCELTE.indexOf(o.starter)}`, ...o.starterScelti].join("-"),
    // Senza novità il codice resta quello di sempre.
    ...(o.extra.length > 0 ? [`C${NOMI_EXTRA.filter((e) => o.extra.includes(e)).map((e) => EXTRA[e]).join("")}`] : []),
    ...(o.tema !== null ? [`T${o.tema}`] : []),
    ...(o.premi !== "normali" ? [`D${PREMI_SCELTE.indexOf(o.premi)}`] : []),
    ...(o.versione > 1 ? [`V${o.versione}`] : []),
    o.seme,
  ].join(".");
}

/** Nei codici più vecchi mancano "A", "N", "R" e "S": valgono come automatico, automatico, nessuno e originali. */
export function opzioniDa(codice: string): Opzioni | null {
  const m = /^P([1-6])\.L([0-4])\.E([01])\.G([0-2])\.W(-10|0|10|20|30|40|50)\.X([0-2])(?:\.A([0-6]))?(?:\.N([0-2]))?(?:\.R([01]))?(?:\.S([0-2]|3-\d{1,3}-\d{1,3}-\d{1,3}))?(?:\.C([A-Z]{1,26}))?(?:\.T(\d{1,2}))?(?:\.D([1-3]))?(?:\.V\d{1,3})?\.([A-Za-z0-9]{1,20})$/
    .exec(codice.trim());
  if (!m) return null;
  const [starter, ...scelti] = (m[10] ?? "0").split("-").map(Number);
  if (scelti.some((id) => id < 1 || id > ULTIMA_SPECIE) || new Set(scelti).size !== scelti.length) return null;
  if ((Number(m[7] ?? 0) >= AGGIUNTE_DA_7 || m[13] !== undefined) && motoreDi(codice) < 7) return null;
  const extra = NOMI_EXTRA.filter((e) => m[11]?.includes(EXTRA[e]));
  const tema = m[12] === undefined ? null : Number(m[12]);
  // Una lettera sconosciuta viene da una versione più nuova della pagina.
  if (extra.length !== (m[11] ?? "").length || (tema !== null && tema >= QUANTI_TIPI)) return null;
  return {
    percorsi: Number(m[1]) as Livello,
    lotte: Number(m[2]) as LivelloLotte,
    evoluzioniSenzaScambi: m[3] === "1",
    leggendari: LEGGENDARI_SCELTE[Number(m[4])]!,
    livelli: Number(m[5]) as Opzioni["livelli"],
    esperienza: ESPERIENZA_SCELTE[Number(m[6])]!,
    aggiunte: AGGIUNTE_SCELTE[Number(m[7] ?? 0)]!,
    negozi: NEGOZI_SCELTE[Number(m[8] ?? 0)]!,
    premi: PREMI_SCELTE[Number(m[13] ?? 0)]!,
    regali: m[9] === "1",
    starter: STARTER_SCELTE[starter!]!,
    starterScelti: scelti,
    extra,
    tema,
    versione: motoreDi(codice),
    seme: m[14]!,
  };
}
