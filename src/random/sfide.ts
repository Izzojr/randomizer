// Le sfide: quella della settimana, che nasce dalla data, e quelle al volo, create con un tasto.
// Non serve un server e valgono anche senza internet: tutto ciò che c'è da sapere sta nel codice della partita.
import {
  codiceDa, COMODITA, DIFFICOLTA, MOTORE, NOMI_EXTRA, nuovoSeme, opzioniDa, PREDEFINITE, type Difficolta, type Extra, type Opzioni,
} from "./opzioni.ts";
import { casuale } from "./rng.ts";

/** L'ordine conta: è nel codice delle sfide al volo. "impossibile" ha le squadre della Hardcore, ma si può riprovare. */
export const TIPI_SFIDA = ["facile", "normale", "difficile", "hardcore", "impossibile"] as const satisfies readonly (Difficolta | "impossibile")[];
export type TipoSfida = (typeof TIPI_SFIDA)[number];

/** Dove finisce una sfida: dopo tante medaglie, o alla fine della storia. L'ordine conta: è nel codice. */
export const TRAGUARDI = [3, 5, 8, "lega"] as const;
export type Traguardo = (typeof TRAGUARDI)[number];
/** Più è difficile, più è lunga: chi gioca in Facile non deve restare settimane sulla stessa sfida. */
export const TRAGUARDO_DI: Readonly<Record<TipoSfida, Traguardo>> = { facile: 3, normale: 5, difficile: 8, hardcore: "lega", impossibile: "lega" };

/** Ingredienti che cambiano la ROM: finiscono nel codice. */
const MODIFICHE = {
  imprevedibili: { percorsi: 5 },
  livelli: { livelli: 20 },
  negozi: { negozi: "riforniti" },
  affollate: { aggiunte: "due" },
} as const satisfies Record<string, Partial<Opzioni>>;
/**
 * Novità usate nelle sfide: solo quelle che cambiano dati. Comodità e regali toccano il codice del gioco: si potranno
 * aggiungere, con ricette nuove, dopo averli visti funzionare in gioco.
 */
const SORPRESE = { oggetti: ["oggetti"], scambi: ["scambi"], sottosopra: ["abilita", "tipi"] } as const satisfies Record<string, readonly Extra[]>;
/** Regole da seguire giocando: la ROM non le conosce, le ricorda la pagina della partita. */
export const REGOLE_SFIDA = ["nuzlocke", "tre", "limite", "strumenti", "arcobaleno", "piccoli", "addio", "fisso"] as const;
export type Regola = (typeof REGOLE_SFIDA)[number];
export type Variante = keyof typeof MODIFICHE | keyof typeof SORPRESE | Regola | "unTipo";

/**
 * Le ricette: per quali difficoltà vanno bene e cosa c'è dentro. Il posto nell'elenco è nel codice delle sfide al volo,
 * quindi una ricetta uscita non si tocca più: se ne aggiungono altre solo in fondo.
 *
 * La Hardcore è già una Nuzlocke, che ha già il livello massimo: lì quelle due regole non si ripetono. Un solo tipo in
 * Hardcore finirebbe quasi subito (nel simulatore un esperto batte certi boss meno di una volta su quattro): c'è in
 * "impossibile", dove si riprova finché si vuole.
 */
const RICETTE = {
  spesa: { per: ["facile"], cosa: ["negozi"] },
  unTipo: { per: ["facile", "normale", "difficile"], cosa: ["unTipo"] },
  trio: { per: ["facile", "normale"], cosa: ["tre"] },
  primaNuzlocke: { per: ["facile", "normale"], cosa: ["nuzlocke"] },
  piccoli: { per: ["facile", "normale"], cosa: ["piccoli"] },
  arcobaleno: { per: ["facile", "normale", "difficile", "hardcore"], cosa: ["arcobaleno"] },
  zoo: { per: ["facile", "normale"], cosa: ["imprevedibili"] },
  tesoro: { per: ["facile", "normale"], cosa: ["oggetti", "scambi"] },
  addio: { per: ["facile", "normale", "difficile"], cosa: ["addio"] },
  sottosopra: { per: ["normale", "difficile"], cosa: ["sottosopra"] },
  folla: { per: ["normale"], cosa: ["affollate", "negozi"] },
  salita: { per: ["normale"], cosa: ["livelli"] },
  duello: { per: ["normale", "difficile", "hardcore"], cosa: ["fisso", "strumenti"] },
  tipoTrio: { per: ["facile"], cosa: ["unTipo", "tre"] },
  tipoNuzlocke: { per: ["normale"], cosa: ["unTipo", "nuzlocke"] },
  borsaChiusa: { per: ["difficile", "hardcore"], cosa: ["strumenti"] },
  pari: { per: ["difficile"], cosa: ["limite", "fisso"] },
  arcoNuzlocke: { per: ["difficile"], cosa: ["arcobaleno", "nuzlocke"] },
  selva: { per: ["difficile", "hardcore"], cosa: ["imprevedibili", "strumenti"] },
  rovescio: { per: ["difficile"], cosa: ["sottosopra", "nuzlocke"] },
  impossibile: { per: ["impossibile"], cosa: ["tre", "limite", "strumenti"] },
  incubo: { per: ["impossibile"], cosa: ["unTipo"] },
} as const satisfies Record<string, { per: readonly TipoSfida[]; cosa: readonly Variante[] }>;
export type Ricetta = keyof typeof RICETTE;
export const NOMI_RICETTE = Object.keys(RICETTE) as Ricetta[];
const ricetta = (nome: Ricetta): { per: readonly TipoSfida[]; cosa: readonly Variante[] } => RICETTE[nome];
/** Se con quella difficoltà esiste una sfida con un solo tipo. */
export const conUnTipo = (tipo: TipoSfida) => NOMI_RICETTE.some((r) => ricetta(r).per.includes(tipo) && ricetta(r).cosa.includes("unTipo"));

export interface Sfida {
  codice: string;
  opzioni: Opzioni;
  tipo: TipoSfida;
  ricetta: Ricetta;
  varianti: readonly Variante[];
  /** null solo nelle prime due settimane, uscite prima dei traguardi. */
  traguardo: Traguardo | null;
  /** Numero della settimana; null se è una sfida al volo. */
  settimana: number | null;
}

function prepara(
  tipo: TipoSfida, nome: Ricetta, tema: number | null, seme: string, versione: number, altro: Pick<Sfida, "traguardo" | "settimana">,
): Sfida {
  const varianti = ricetta(nome).cosa;
  const opzioni: Opzioni = { ...PREDEFINITE, ...DIFFICOLTA[tipo === "impossibile" ? "hardcore" : tipo], tema, versione, seme };
  for (const v of varianti) if (v in MODIFICHE) Object.assign(opzioni, MODIFICHE[v as keyof typeof MODIFICHE]);
  const sorprese = varianti.flatMap((v): readonly Extra[] => (v in SORPRESE ? SORPRESE[v as keyof typeof SORPRESE] : []));
  opzioni.extra = NOMI_EXTRA.filter((e) => sorprese.includes(e));
  return { codice: codiceDa(opzioni), opzioni, tipo, ricetta: nome, varianti, ...altro };
}

// La settimana.
const GIORNO = 86_400_000;
/** Lunedì 21 dicembre 2026: comincia la sfida numero 1. */
const INIZIO = Date.UTC(2026, 11, 21);
const SETTIMANA = "SETTIMANA";
/** Le prime due sono uscite senza traguardo: restano com'erano. */
const SENZA_TRAGUARDO = 2;

/**
 * Una difficoltà a settimana, a salire, e ogni volta un'idea diversa; dopo ventiquattro si ricomincia, con altri Pokémon.
 * Questo giro è fisso: cambiandolo, chi ha la pagina vecchia e chi ha quella nuova giocherebbero due sfide diverse.
 * L'ottava e la ventesima sono "impossibile": per 8, 20, 32, 44 e 56 è stato controllato che una squadra vincente esista.
 */
const GIRO: readonly (readonly [TipoSfida, Ricetta])[] = [
  ["facile", "spesa"], ["normale", "zoo"], ["difficile", "unTipo"], ["hardcore", "borsaChiusa"],
  ["facile", "piccoli"], ["normale", "sottosopra"], ["difficile", "arcoNuzlocke"], ["impossibile", "impossibile"],
  ["facile", "unTipo"], ["normale", "tesoro"], ["difficile", "selva"], ["hardcore", "arcobaleno"],
  ["facile", "primaNuzlocke"], ["normale", "tipoNuzlocke"], ["difficile", "pari"], ["hardcore", "duello"],
  ["facile", "trio"], ["normale", "folla"], ["difficile", "rovescio"], ["impossibile", "impossibile"],
  ["facile", "arcobaleno"], ["normale", "salita"], ["difficile", "addio"], ["hardcore", "selva"],
];
/** Tipi con abbastanza famiglie in tutti i giochi, nell'ordine in cui escono: mancano Spettro e Drago, che ne hanno poche. */
const TIPI_ADATTI: readonly number[] = [9, 13, 10, 11, 12, 2, 16, 1, 4, 8, 6, 0, 14, 5, 3];

/** Numero della sfida in corso, secondo il calendario di chi guarda. Con un orologio rimasto indietro vale la prima. */
export function settimanaDi(adesso: Date): number {
  const oggi = Date.UTC(adesso.getFullYear(), adesso.getMonth(), adesso.getDate());
  return Math.max(1, Math.floor((oggi - INIZIO) / (7 * GIORNO)) + 1);
}
/** Il lunedì in cui comincia e la domenica in cui finisce, a mezzanotte UTC: vanno scritti con quel fuso. */
export const primoGiorno = (numero: number) => new Date(INIZIO + 7 * (numero - 1) * GIORNO);
export const ultimoGiorno = (numero: number) => new Date(INIZIO + (7 * numero - 1) * GIORNO);

/** Il calendario è già pubblico fino in fondo: usa per sempre i generatori con cui è nato, anche se ne arrivano di nuovi. */
const versioneDelCalendario = (tema: number | null) => (tema === null ? 1 : 2);

/** La sfida di quella settimana, uguale per tutti. */
export function sfidaDi(numero: number): Sfida {
  const posto = (numero - 1) % GIRO.length;
  const [tipo, nome] = GIRO[posto]!;
  const usaTipo = ([, r]: readonly [TipoSfida, Ricetta]) => ricetta(r).cosa.includes("unTipo");
  // Ogni sfida con un solo tipo prende quello dopo: si ripetono solo quando sono usciti tutti.
  const prima = Math.floor((numero - 1) / GIRO.length) * GIRO.filter(usaTipo).length + GIRO.slice(0, posto).filter(usaTipo).length;
  const tema = usaTipo(GIRO[posto]!) ? TIPI_ADATTI[prima % TIPI_ADATTI.length]! : null;
  return prepara(tipo, nome, tema, `${SETTIMANA}${numero}`, versioneDelCalendario(tema), {
    traguardo: numero <= SENZA_TRAGUARDO ? null : TRAGUARDO_DI[tipo], settimana: numero,
  });
}

// Al volo.
const AL_VOLO = "SFIDA";
/**
 * Le "impossibili" si giocano in tre e devono avere sempre una soluzione. Con i boss della versione 7, che puntano al 50%
 * contro sei Pokémon, il simulatore spesso non ne trova nessuna: restano alla 6.
 */
const VERSIONE_IMPOSSIBILE = 6;
/** Difficoltà, traguardo e ricetta sono scritti nel seme: così le regole viaggiano con il codice. */
const semeAlVolo = (tipo: TipoSfida, traguardo: Traguardo, nome: Ricetta, seme: string) => [
  AL_VOLO, TIPI_SFIDA.indexOf(tipo) + 1, TRAGUARDI.indexOf(traguardo) + 1, String(NOMI_RICETTE.indexOf(nome) + 1).padStart(2, "0"), seme,
].join("");

/** Cosa vuole chi crea una sfida; null dove decide il caso. */
export interface Voglia { tipo: TipoSfida | null; traguardo: Traguardo | null; tema: number | null }
/** `evita`: ricette già viste, dalla più recente. Si ripetono solo se non ce ne sono altre. */
export function nuovaSfida(voglia: Voglia, evita: readonly Ricetta[] = [], seme = nuovoSeme()): Sfida {
  const caso = casuale(seme, "sfida");
  const adatte = (tipo: TipoSfida) => NOMI_RICETTE.filter((r) => (
    ricetta(r).per.includes(tipo) && (voglia.tema === null || ricetta(r).cosa.includes("unTipo"))));
  // Una sfida impossibile non arriva a sorpresa: va chiesta.
  const possibili = TIPI_SFIDA.filter((t) => (voglia.tipo ? t === voglia.tipo : t !== "impossibile") && adatte(t).length > 0);
  if (possibili.length === 0) return nuovaSfida({ ...voglia, tema: null }, evita, seme);
  const tipo = caso.scegli(possibili);
  const tutte = adatte(tipo);
  const nuove = tutte.filter((r) => !evita.includes(r));
  const diverse = tutte.filter((r) => r !== evita[0]);
  const nome = caso.scegli(nuove.length > 0 ? nuove : diverse.length > 0 ? diverse : tutte);
  const tema = ricetta(nome).cosa.includes("unTipo") ? voglia.tema ?? caso.scegli(TIPI_ADATTI) : null;
  const traguardo = voglia.traguardo ?? TRAGUARDO_DI[tipo];
  return prepara(tipo, nome, tema, semeAlVolo(tipo, traguardo, nome, seme), tipo === "impossibile" ? VERSIONE_IMPOSSIBILE : MOTORE, { traguardo, settimana: null });
}

function alVoloDa(o: Opzioni): Sfida | null {
  const m = new RegExp(`^${AL_VOLO}([1-${TIPI_SFIDA.length}])([1-${TRAGUARDI.length}])(\\d\\d)[0-9A-F]{8}$`).exec(o.seme);
  const nome = m && NOMI_RICETTE[Number(m[3]) - 1];
  const tipo = TIPI_SFIDA[Number(m?.[1]) - 1];
  if (!m || !nome || !tipo || !ricetta(nome).per.includes(tipo) || ricetta(nome).cosa.includes("unTipo") !== (o.tema !== null)) return null;
  return prepara(tipo, nome, o.tema, o.seme, o.versione, { traguardo: TRAGUARDI[Number(m[2]) - 1]!, settimana: null });
}

// Riconoscerle.
const senza = (o: Opzioni): Opzioni => ({ ...o, extra: o.extra.filter((e) => !(COMODITA as readonly Extra[]).includes(e)) });
/** Lo stesso codice senza Comodità: accenderle non cambia i Pokémon, quindi la sfida resta quella. */
export function senzaComodita(codice: string): string {
  const o = opzioniDa(codice);
  return o ? codiceDa(senza(o)) : codice;
}
/** Le stesse scelte del codice, con altre Comodità. */
export const conComodita = (o: Opzioni, accese: readonly Extra[]): Opzioni => ({
  ...o, extra: NOMI_EXTRA.filter((e) => ((COMODITA as readonly Extra[]).includes(e) ? accese : o.extra).includes(e)),
});

/** La sfida di quel codice, se nessuno ha toccato le scelte che contano; altrimenti null. */
export function sfidaDelCodice(codice: string): Sfida | null {
  const opzioni = opzioniDa(codice);
  if (!opzioni) return null;
  const numero = Number(new RegExp(`^${SETTIMANA}([1-9]\\d{0,4})$`).exec(opzioni.seme)?.[1]);
  const sfida = numero ? sfidaDi(numero) : alVoloDa(opzioni);
  // La versione non conta: con un generatore vecchio resta la stessa sfida.
  return sfida && codiceDa({ ...senza(opzioni), versione: sfida.opzioni.versione }) === sfida.codice ? { ...sfida, codice: codice.trim(), opzioni } : null;
}

/** Le regole da seguire in quella partita; vuoto se non è una sfida. */
export function regoleDi(codice: string): Regola[] {
  const varianti = sfidaDelCodice(codice)?.varianti ?? [];
  return REGOLE_SFIDA.filter((r) => varianti.includes(r));
}

/** Se quella sfida si gioca in Nuzlocke lo decide la ricetta; negli altri casi si chiede a chi gioca. */
export function nuzlockeDi(codice: string): "si" | "no" | "chiedi" {
  const sfida = sfidaDelCodice(codice);
  if (!sfida) return "chiedi";
  // Quella impossibile si riprova finché si trova la squadra giusta.
  return sfida.tipo === "impossibile" ? "no" : sfida.tipo === "hardcore" || sfida.varianti.includes("nuzlocke") ? "si" : "chiedi";
}
