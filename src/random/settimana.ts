// La sfida della settimana: ogni lunedì un codice nuovo, uguale per tutti. Nasce dalla data, quindi non serve un server e vale anche senza internet.
import { codiceDa, DIFFICOLTA, opzioniDa, PREDEFINITE, type Difficolta, type Opzioni } from "./opzioni.ts";

const GIORNO = 86_400_000;
/** Lunedì 21 dicembre 2026: comincia la sfida numero 1. */
const INIZIO = Date.UTC(2026, 11, 21);

/** Varianti che cambiano la ROM: finiscono nel codice. */
const MODIFICHE = {
  imprevedibili: { percorsi: 5 },
  livelli: { livelli: 20 },
  negozi: { negozi: "riforniti" },
} as const satisfies Record<string, Partial<Opzioni>>;
/** Regole da seguire giocando: la ROM non le conosce, le ricorda la pagina della partita. */
export const REGOLE_SFIDA = ["nuzlocke", "tre", "limite", "strumenti"] as const;
export type Variante = keyof typeof MODIFICHE | (typeof REGOLE_SFIDA)[number];

/**
 * Una difficoltà a settimana, sempre a salire, e ogni volta qualcosa di diverso; dopo dodici settimane si ricomincia.
 * La Hardcore è già una Nuzlocke: lì quella regola non si ripete.
 *
 * "impossibile" è la Hardcore giocata in tre e senza superare il livello del boss: una squadra qualsiasi perde quasi
 * sempre, quella giusta va cercata. Si può riprovare, quindi niente Nuzlocke. Prima di aggiungerne altre va controllato
 * che una soluzione esista per ogni boss.
 * Questo giro è fisso: cambiandolo, chi ha la pagina vecchia e chi ha quella nuova giocherebbero due sfide diverse.
 * Per aggiungere varianti si comincia da un numero non ancora uscito.
 */
const GIRO: readonly (readonly [Difficolta | "impossibile", ...Variante[]])[] = [
  ["facile", "negozi"], ["normale", "imprevedibili"], ["difficile", "negozi"], ["hardcore", "strumenti"],
  ["facile", "tre"], ["normale", "livelli"], ["difficile", "strumenti"], ["impossibile", "tre", "limite", "strumenti"],
  ["facile", "nuzlocke"], ["normale", "tre"], ["difficile", "imprevedibili"], ["hardcore", "imprevedibili", "strumenti"],
];
const SEME = "SETTIMANA";

/** Numero della sfida in corso, secondo il calendario di chi guarda. Con un orologio rimasto indietro vale la prima. */
export function settimanaDi(adesso: Date): number {
  const oggi = Date.UTC(adesso.getFullYear(), adesso.getMonth(), adesso.getDate());
  return Math.max(1, Math.floor((oggi - INIZIO) / (7 * GIORNO)) + 1);
}

/** Il lunedì in cui comincia e la domenica in cui finisce, a mezzanotte UTC: vanno scritti con quel fuso. */
export const primoGiorno = (numero: number) => new Date(INIZIO + 7 * (numero - 1) * GIORNO);
export const ultimoGiorno = (numero: number) => new Date(INIZIO + (7 * numero - 1) * GIORNO);

export interface SfidaSettimana { codice: string; opzioni: Opzioni; difficolta: Difficolta; impossibile: boolean; varianti: readonly Variante[] }
export function sfidaDi(numero: number): SfidaSettimana {
  const [tipo, ...varianti] = GIRO[(numero - 1) % GIRO.length]!;
  const impossibile = tipo === "impossibile";
  const difficolta = impossibile ? "hardcore" : tipo;
  const modifiche = varianti.map((v) => (v in MODIFICHE ? MODIFICHE[v as keyof typeof MODIFICHE] : {}));
  const opzioni: Opzioni = Object.assign({ ...PREDEFINITE, ...DIFFICOLTA[difficolta], seme: `${SEME}${numero}` }, ...modifiche);
  return { codice: codiceDa(opzioni), opzioni, difficolta, impossibile, varianti };
}

/** Il numero della sfida se il codice è proprio quello, senza scelte cambiate; altrimenti null. */
export function settimanaDelCodice(codice: string): number | null {
  const opzioni = opzioniDa(codice);
  const numero = Number(new RegExp(`^${SEME}([1-9]\\d{0,4})$`).exec(opzioni?.seme ?? "")?.[1]);
  // Si confrontano le scelte e non i codici: una versione vecchia del generatore resta la stessa sfida.
  return opzioni && numero && codiceDa(opzioni) === sfidaDi(numero).codice ? numero : null;
}

/** Le regole da seguire in quella partita; vuoto se non è una sfida della settimana. */
export function regoleDi(codice: string): (typeof REGOLE_SFIDA)[number][] {
  const numero = settimanaDelCodice(codice);
  return numero ? REGOLE_SFIDA.filter((r) => sfidaDi(numero).varianti.includes(r)) : [];
}

/** Se quella sfida si gioca in Nuzlocke lo decide la settimana; negli altri casi si chiede a chi gioca. */
export function nuzlockeDi(codice: string): "si" | "no" | "chiedi" {
  const numero = settimanaDelCodice(codice);
  if (!numero) return "chiedi";
  const { difficolta, impossibile } = sfidaDi(numero);
  // La sfida impossibile si riprova finché si trova la squadra giusta.
  return impossibile ? "no" : difficolta === "hardcore" || regoleDi(codice).includes("nuzlocke") ? "si" : "chiedi";
}
