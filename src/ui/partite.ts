// Il diario delle partite: cosa si ricorda di ognuna, come si conta e come si racconta. Senza pagina, così si prova da solo.
import { capipalestra, type Avanzamento } from "../dati/salvataggio.ts";
import { ULTIMA_SPECIE } from "../dati/specie.ts";
import { TUTTI_I_PROFILI } from "../giochi/profili.ts";
import { nomeSfida, nomeTappa, riempi, type Testi } from "../i18n/lingua.ts";
import { DIFFICOLTA, difficoltaDi, opzioniDa, type Difficolta } from "../random/opzioni.ts";
import { sfidaDelCodice, type Traguardo } from "../random/sfide.ts";
import { versioneDi } from "./differenze.ts";

export const ESITI = ["daIniziare", "inCorso", "finita", "persa", "lasciata"] as const;
export type Esito = (typeof ESITI)[number];
export const VOTI = ["nessuno", "facile", "giusta", "dura"] as const;
export type Voto = (typeof VOTI)[number];
export const RISULTATI = ["aperta", "vinta", "persa", "pari"] as const;
export type Risultato = (typeof RISULTATI)[number];
export const LUNGHEZZA_NOTE = 600;
export const LUNGHEZZA_NOME = 40;
export const SFIDE_MASSIME = 20;
/** Tutti i Box pieni più la squadra; oltre, una partita letta da un file non è credibile. */
export const CATTURE_MASSIME = 800;
export const TENTATIVI_MASSIMI = 100;

/** Chi segue la Nuzlocke lo dice alla prima apertura; finché non risponde la pagina lo chiede. */
export const NUZLOCKE = ["chiedi", "si", "no"] as const;
/** "mancato": l'incontro della zona è scappato o è andato KO. */
export const STATI = ["squadra", "box", "caduto", "mancato"] as const;
export type Stato = (typeof STATI)[number];
/** Solo "zona" consuma la cattura della zona: starter e regali si segnano a parte. */
export const ORIGINI = ["zona", "starter", "regalo", "altro"] as const;
export type Origine = (typeof ORIGINI)[number];

export interface Cattura {
  /** Unico nella partita: "s" e il numero del Pokémon se viene dal salvataggio, "m" e l'ora se è stata scritta a mano. */
  id: string;
  /** 0 se non si sa chi era. */
  specie: number;
  soprannome: string;
  /** Zona del luogo nell'atlante della partita; -1 se non è uno di quelli. */
  luogo: number;
  origine: Origine;
  stato: Stato;
  /** Ultimo livello conosciuto; 0 se non si sa. */
  livello: number;
}
/** Numero e nome di chi gioca: cambiano a ogni partita nuova, quindi dicono di chi è un salvataggio. */
export interface Allenatore { numero: number; nome: string }

/** La stessa partita giocata da un'altra persona: chi è arrivato più lontano lo decidono loro. */
export interface Sfida { amico: string; risultato: Risultato }

/** Quello che diceva l'ultimo salvataggio letto. */
export interface Letto { medaglie: number; ore: number; minuti: number }

export interface Partita {
  /** Codice prodotto completo, per esempio IREI: gioco e lingua. */
  gioco: string;
  codice: string;
  /** Quando è stata creata e quando è cambiata l'ultima volta, in millisecondi. */
  creata: number;
  cambiata: number;
  esito: Esito;
  /** Nome italiano dell'ultimo boss battuto, come nei profili; "" se non si sa. */
  tappa: string;
  voto: Voto;
  note: string;
  sfide: Sfida[];
  salvataggio: Letto | null;
  /** Nome scelto da chi gioca, per distinguere due partite dello stesso gioco. */
  nome: string;
  nuzlocke: (typeof NUZLOCKE)[number];
  allenatore: Allenatore | null;
  catture: Cattura[];
  /** I Pokémon dei percorsi si scoprono toccando ogni luogo, a meno che chi gioca non voglia vederli tutti. */
  mostraTutto: boolean;
  /** Le volte precedenti con la stessa ROM, dalla prima. */
  tentativi: Tentativo[];
}
/** Una volta finita, persa o lasciata: resta nella storia della partita. */
export type Tentativo = Pick<Partita, "esito" | "tappa" | "salvataggio" | "allenatore" | "catture"> & { chiuso: number };
export type Categoria = Difficolta | "personalizzata";
export const CATEGORIE: readonly Categoria[] = [...(Object.keys(DIFFICOLTA) as Difficolta[]), "personalizzata"];

/** La stessa ROM con lo stesso codice è sempre la stessa partita. */
export const chiaveDi = (p: Pick<Partita, "gioco" | "codice">) => `${p.gioco}-${p.codice}`;
export const tappeDi = (gioco: string): string[] => TUTTI_I_PROFILI.find((p) => p.codice === gioco)?.tappe.map((t) => t.nome) ?? [];
/** Il nome della tappa in cui una sfida è vinta; "" se quel gioco non la conosce. */
export function tappaTraguardo(gioco: string, traguardo: Traguardo): string {
  const tappe = TUTTI_I_PROFILI.find((p) => p.codice === gioco)?.tappe ?? [];
  if (traguardo === "lega") return tappe.filter((t) => t.lega && t.culmine).at(-1)?.nome ?? "";
  const palestre = capipalestra(gioco);
  return tappe.filter((t) => palestre.includes(t.nome))[traguardo - 1]?.nome ?? "";
}
/** Vero se la sfida di quella partita è vinta: si è arrivati al traguardo, o oltre. */
export function vinta(p: Pick<Partita, "gioco" | "codice" | "tappa" | "esito">): boolean {
  const traguardo = sfidaDelCodice(p.codice)?.traguardo;
  if (!traguardo) return false;
  const tappe = tappeDi(p.gioco);
  const meta = tappe.indexOf(tappaTraguardo(p.gioco, traguardo));
  return p.esito === "finita" || (meta >= 0 && tappe.indexOf(p.tappa) >= meta);
}
/** Cosa cambia quando si batte un boss: la partita è cominciata, e una sfida arrivata al traguardo è finita. */
export function conTappa(p: Pick<Partita, "gioco" | "codice" | "esito">, tappa: string): Pick<Partita, "tappa" | "esito"> {
  const aperta = p.esito === "daIniziare" || p.esito === "inCorso";
  return { tappa, esito: !aperta ? p.esito : vinta({ ...p, tappa }) ? "finita" : "inCorso" };
}
/** Una sfida conta per la sua difficoltà, anche quando la ricetta ritocca le impostazioni. */
export function categoriaDi(codice: string): Categoria {
  const tipo = sfidaDelCodice(codice)?.tipo;
  if (!tipo) return difficoltaDi(opzioniDa(codice)!) ?? "personalizzata";
  // Quella impossibile ha regole sue: tra le Hardcore falserebbe i conti.
  return tipo === "impossibile" ? "personalizzata" : tipo;
}
/** Il nome della difficoltà di quella partita, come si legge sulla pagina. */
export function nomeDifficolta(testi: Testi, codice: string): string {
  return sfidaDelCodice(codice)?.tipo === "impossibile" ? testi.sfide.impossibile.nome : nomeCategoria(testi, categoriaDi(codice));
}

/** Una partita letta da fuori: null se non è di un gioco conosciuto. I campi strani tornano al valore iniziale. */
function valida(x: unknown): Partita | null {
  const p = (x ?? {}) as Record<string, unknown>;
  if (typeof p.gioco !== "string" || typeof p.codice !== "string" || !opzioniDa(p.codice)) return null;
  if (!TUTTI_I_PROFILI.some((profilo) => profilo.codice === p.gioco)) return null;
  return {
    gioco: p.gioco, codice: p.codice, creata: data(p.creata), cambiata: data(p.cambiata), esito: tra(ESITI, p.esito),
    tappa: tra(["", ...tappeDi(p.gioco)], p.tappa), voto: tra(VOTI, p.voto),
    note: testoDa(p.note, LUNGHEZZA_NOTE),
    sfide: (Array.isArray(p.sfide) ? p.sfide : []).slice(0, SFIDE_MASSIME).map((x: Partial<Sfida> | null) => (
      { amico: testoDa(x?.amico, LUNGHEZZA_NOME), risultato: tra(RISULTATI, x?.risultato) })),
    salvataggio: letturaValida(p.salvataggio),
    nome: testoDa(p.nome, LUNGHEZZA_NOME), nuzlocke: tra(NUZLOCKE, p.nuzlocke),
    allenatore: allenatoreValido(p.allenatore), catture: cattureValide(p.catture),
    mostraTutto: p.mostraTutto === true,
    tentativi: (Array.isArray(p.tentativi) ? p.tentativi : []).slice(-TENTATIVI_MASSIMI).map((t: Partial<Tentativo> | null) => ({
      esito: tra(ESITI, t?.esito), tappa: tra(["", ...tappeDi(p.gioco as string)], t?.tappa), salvataggio: letturaValida(t?.salvataggio),
      allenatore: allenatoreValido(t?.allenatore), catture: cattureValide(t?.catture), chiuso: data(t?.chiuso),
    })),
  };
}
const tra = <T extends string>(valori: readonly T[], v: unknown) => valori.find((valore) => valore === v) ?? valori[0]!;
const testoDa = (v: unknown, massimo: number) => (typeof v === "string" ? v.slice(0, massimo) : "");
const numero = (v: unknown, massimo: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= massimo;
// 8,64e15 è l'ultima data che il browser sa scrivere.
const data = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 8.64e15 ? v : 0);
function letturaValida(x: unknown): Letto | null {
  const letto = x as Letto | null | undefined;
  return letto && numero(letto.medaglie, 16) && numero(letto.ore, 0xffff) && numero(letto.minuti, 59)
    ? { medaglie: letto.medaglie, ore: letto.ore, minuti: letto.minuti } : null;
}
function allenatoreValido(x: unknown): Allenatore | null {
  const a = x as Allenatore | null | undefined;
  return a && numero(a.numero, 0xffffffff) ? { numero: a.numero, nome: testoDa(a.nome, LUNGHEZZA_NOME) } : null;
}
function cattureValide(x: unknown): Cattura[] {
  const viste = new Set<string>();
  return (Array.isArray(x) ? x : []).slice(0, CATTURE_MASSIME).flatMap((c: Partial<Cattura> | null) => {
    if (typeof c?.id !== "string" || !/^[sm]\d{1,20}$/.test(c.id) || viste.has(c.id) || !numero(c.specie, ULTIMA_SPECIE)) return [];
    viste.add(c.id);
    return [{
      id: c.id, specie: c.specie, soprannome: testoDa(c.soprannome, LUNGHEZZA_NOME), luogo: numero(c.luogo, 0xffff) ? c.luogo : -1,
      origine: tra(ORIGINI, c.origine), stato: tra(STATI, c.stato), livello: numero(c.livello, 100) ? c.livello : 0,
    }];
  });
}

/** Il nome scelto da chi gioca, altrimenti quello della sfida o la difficoltà. */
export function nomePartita(testi: Testi, p: Pick<Partita, "nome" | "codice">): string {
  const sfida = sfidaDelCodice(p.codice);
  return p.nome.trim() || (!sfida ? nomeDifficolta(testi, p.codice)
    : sfida.settimana ? riempi(testi.sfide.settimana.nome, { numero: sfida.settimana }) : nomeSfida(testi, sfida));
}

/** Il diario salvato; null se il testo non è un diario. */
export function leggiDiario(testo: string): Partita[] | null {
  try {
    const { partite } = JSON.parse(testo) as { partite?: unknown };
    return Array.isArray(partite) ? unisci([], partite.map(valida).filter((p) => p !== null)) : null;
  } catch {
    return null;
  }
}
export const scriviDiario = (partite: readonly Partita[]) => JSON.stringify({ versione: 1, partite });

/** Mette insieme due diari, dalla partita più recente. Se una è in tutti e due, vale quella cambiata per ultima. */
export function unisci(prime: readonly Partita[], altre: readonly Partita[]): Partita[] {
  const tutte = new Map(prime.map((p) => [chiaveDi(p), p]));
  for (const p of altre) {
    const gia = tutte.get(chiaveDi(p));
    if (!gia || p.cambiata > gia.cambiata) tutte.set(chiaveDi(p), p);
  }
  return [...tutte.values()].sort((a, b) => b.creata - a.creata);
}

export const nuovaPartita = (gioco: string, codice: string, ora: number): Partita => ({
  gioco, codice, creata: ora, cambiata: ora, esito: "daIniziare", tappa: "", voto: "nessuno", note: "", sfide: [], salvataggio: null,
  nome: "", nuzlocke: "chiedi", allenatore: null, catture: [], mostraTutto: false, tentativi: [],
});

/** La stessa ROM dall'inizio: la volta appena chiusa resta nella storia. */
export function ricomincia(p: Partita, ora: number): Partial<Partita> {
  const { esito, tappa, salvataggio, allenatore, catture } = p;
  const chiusa: Tentativo = { esito: esito === "finita" || esito === "persa" ? esito : "lasciata", tappa, salvataggio, allenatore, catture, chiuso: ora };
  return {
    esito: "daIniziare", tappa: "", salvataggio: null, allenatore: null, catture: [], tentativi: [...p.tentativi, chiusa].slice(-TENTATIVI_MASSIMI),
  };
}

/**
 * Cosa cambia nel diario dopo aver letto un salvataggio; null se è di un altro gioco. Si va solo avanti: ciò che
 * ha scritto chi gioca (un boss più lontano, "persa", "lasciata") non si tocca.
 */
export function daSalvataggio(p: Partita, letto: Avanzamento): Pick<Partita, "esito" | "tappa" | "salvataggio"> | null {
  if (!letto.giochi.includes(p.gioco.slice(0, 3))) return null;
  const tappe = tappeDi(p.gioco);
  const ultima = Math.max(tappe.indexOf(p.tappa), ...letto.medaglie.map((nome) => tappe.indexOf(nome)));
  const aperta = p.esito === "daIniziare" || p.esito === "inCorso";
  return {
    esito: aperta && letto.finita ? "finita" : conTappa(p, tappe[ultima] ?? "").esito,
    tappa: tappe[ultima] ?? "",
    salvataggio: { medaglie: letto.medaglie.length, ore: letto.ore, minuti: letto.minuti },
  };
}
/** "5 medaglie, 12 h 34 min" */
export const nomeSalvataggio = (testi: Testi, letto: Letto) => riempi(
  letto.medaglie === 1 ? testi.diario.salvataggio.una : testi.diario.salvataggio.tante,
  { medaglie: letto.medaglie, ore: letto.ore, minuti: letto.minuti },
);

export interface Conto { create: number; finite: number; perse: number }
/** Le ROM si contano una volta sola; finite e perse contano ogni tentativo. */
const conta = (partite: readonly Partita[]): Conto => {
  const esiti = partite.flatMap((p) => [p.esito, ...p.tentativi.map((t) => t.esito)]);
  return { create: partite.length, finite: esiti.filter((e) => e === "finita").length, perse: esiti.filter((e) => e === "persa").length };
};
export interface Riassunto {
  totale: Conto;
  difficolta: [Categoria, Conto][];
  /** Prime tre lettere del codice prodotto e numero di partite, dal gioco più usato. */
  giochi: [string, number][];
}
export function riassumi(partite: readonly Partita[]): Riassunto {
  const giochi = new Map<string, number>();
  for (const { gioco } of partite) giochi.set(gioco.slice(0, 3), (giochi.get(gioco.slice(0, 3)) ?? 0) + 1);
  return {
    totale: conta(partite),
    difficolta: CATEGORIE.map((c) => [c, conta(partite.filter((p) => categoriaDi(p.codice) === c))]),
    giochi: [...giochi].sort((a, b) => b[1] - a[1]),
  };
}

export type Punteggio = Record<Risultato, number>;
/** Le sfide amico per amico, da chi ne ha di più. "Marco" e " marco" sono la stessa persona; "" è chi non ha ancora un nome. */
export function classifica(partite: readonly Partita[]): [string, Punteggio][] {
  const amici = new Map<string, [string, Punteggio]>();
  for (const { amico, risultato } of partite.flatMap((p) => p.sfide)) {
    const chiave = amico.trim().toLowerCase();
    const riga = amici.get(chiave) ?? [amico.trim(), { aperta: 0, vinta: 0, persa: 0, pari: 0 }];
    riga[1][risultato]++;
    amici.set(chiave, riga);
  }
  const giocate = ([, p]: [string, Punteggio]) => RISULTATI.reduce((somma, r) => somma + p[r], 0);
  return [...amici.values()].sort((a, b) => giocate(b) - giocate(a));
}

export const nomeCategoria = (testi: Testi, c: Categoria) => (c === "personalizzata" ? testi.personalizzata : testi.difficolta[c].nome);

/** Il racconto da mandare: solo ciò che serve per regolare il gioco. I nomi degli amici restano nel diario. */
export function racconto(p: Partita, testi: Testi): string {
  const t = testi.diario;
  const gioco = testi[versioneDi(p.gioco)![1]];
  const righe = [
    riempi(t.racconto.gioco, { gioco, codice: p.gioco }),
    riempi(t.racconto.difficolta, { difficolta: nomeDifficolta(testi, p.codice) }),
    riempi(t.racconto.codice, { codice: p.codice }),
    `${t.esito}: ${t.esiti[p.esito]}`,
  ];
  if (p.esito !== "finita" && p.esito !== "daIniziare") righe.push(`${t.tappa}: ${p.tappa ? nomeTappa(testi, p.tappa) : t.nessunBoss}`);
  if (p.salvataggio) righe.push(`${t.salvataggio.nome}: ${nomeSalvataggio(testi, p.salvataggio)}`);
  if (p.voto !== "nessuno") righe.push(`${t.voto}: ${t.voti[p.voto]}`);
  if (p.note.trim()) righe.push("", p.note.trim());
  return righe.join("\n");
}

/** Il modulo pubblico già compilato: parte solo se chi gioca lo conferma su GitHub. */
export function linkRacconto(progetto: string, p: Partita, testi: Testi): string {
  const titolo = riempi(testi.diario.racconto.titolo, {
    gioco: testi[versioneDi(p.gioco)![1]], difficolta: nomeDifficolta(testi, p.codice), esito: testi.diario.esiti[p.esito],
  });
  return `${progetto}/issues/new?${new URLSearchParams({ template: "partita.yml", title: titolo, racconto: racconto(p, testi) })}`;
}
