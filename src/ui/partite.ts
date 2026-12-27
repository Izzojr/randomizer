// Il diario delle partite: cosa si ricorda di ognuna, come si conta e come si racconta. Senza pagina, così si prova da solo.
import type { Avanzamento } from "../dati/salvataggio.ts";
import { TUTTI_I_PROFILI } from "../giochi/profili.ts";
import { nomeTappa, riempi, type Testi } from "../i18n/lingua.ts";
import { DIFFICOLTA, difficoltaDi, opzioniDa, type Difficolta } from "../random/opzioni.ts";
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
}
export type Categoria = Difficolta | "personalizzata";
export const CATEGORIE: readonly Categoria[] = [...(Object.keys(DIFFICOLTA) as Difficolta[]), "personalizzata"];

/** La stessa ROM con lo stesso codice è sempre la stessa partita. */
export const chiaveDi = (p: Pick<Partita, "gioco" | "codice">) => `${p.gioco}-${p.codice}`;
export const tappeDi = (gioco: string): string[] => TUTTI_I_PROFILI.find((p) => p.codice === gioco)?.tappe.map((t) => t.nome) ?? [];
export const categoriaDi = (codice: string): Categoria => difficoltaDi(opzioniDa(codice)!) ?? "personalizzata";

/** Una partita letta da fuori: null se non è di un gioco conosciuto. I campi strani tornano al valore iniziale. */
function valida(x: unknown): Partita | null {
  const p = (x ?? {}) as Record<string, unknown>;
  if (typeof p.gioco !== "string" || typeof p.codice !== "string" || !opzioniDa(p.codice)) return null;
  if (!TUTTI_I_PROFILI.some((profilo) => profilo.codice === p.gioco)) return null;
  const tra = <T extends string>(valori: readonly T[], v: unknown) => valori.find((valore) => valore === v) ?? valori[0]!;
  const letto = p.salvataggio as Letto | null | undefined;
  const numero = (v: unknown, massimo: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= massimo;
  // 8,64e15 è l'ultima data che il browser sa scrivere.
  const data = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 8.64e15 ? v : 0);
  return {
    gioco: p.gioco, codice: p.codice, creata: data(p.creata), cambiata: data(p.cambiata), esito: tra(ESITI, p.esito),
    tappa: tra(["", ...tappeDi(p.gioco)], p.tappa), voto: tra(VOTI, p.voto),
    note: typeof p.note === "string" ? p.note.slice(0, LUNGHEZZA_NOTE) : "",
    sfide: (Array.isArray(p.sfide) ? p.sfide : []).slice(0, SFIDE_MASSIME).map((x: Partial<Sfida> | null) => (
      { amico: typeof x?.amico === "string" ? x.amico.slice(0, LUNGHEZZA_NOME) : "", risultato: tra(RISULTATI, x?.risultato) })),
    salvataggio: letto && numero(letto.medaglie, 16) && numero(letto.ore, 0xffff) && numero(letto.minuti, 59)
      ? { medaglie: letto.medaglie, ore: letto.ore, minuti: letto.minuti } : null,
  };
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

export const nuovaPartita = (gioco: string, codice: string, ora: number): Partita => (
  { gioco, codice, creata: ora, cambiata: ora, esito: "daIniziare", tappa: "", voto: "nessuno", note: "", sfide: [], salvataggio: null });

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
    esito: aperta ? (letto.finita ? "finita" : "inCorso") : p.esito,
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
const conta = (partite: readonly Partita[]): Conto => ({
  create: partite.length,
  finite: partite.filter((p) => p.esito === "finita").length,
  perse: partite.filter((p) => p.esito === "persa").length,
});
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
    riempi(t.racconto.difficolta, { difficolta: nomeCategoria(testi, categoriaDi(p.codice)) }),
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
    gioco: testi[versioneDi(p.gioco)![1]], difficolta: nomeCategoria(testi, categoriaDi(p.codice)), esito: testi.diario.esiti[p.esito],
  });
  return `${progetto}/issues/new?${new URLSearchParams({ template: "partita.yml", title: titolo, racconto: racconto(p, testi) })}`;
}
