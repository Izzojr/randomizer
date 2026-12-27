// Ciò che pesa troppo per il diario: i dati di ogni partita e le iconcine dei giochi. Restano nel browser di chi gioca.
import { valideIcone, type Icone } from "../dati/icone.ts";
import { leggiAtlante, type Atlante } from "../random/atlante.ts";

type Scaffale = "atlanti" | "icone";
const SCAFFALI: readonly Scaffale[] = ["atlanti", "icone"];
/** Se il browser non permette di conservare niente, vale finché la pagina resta aperta. */
const inMemoria: Record<Scaffale, Map<string, unknown>> = { atlanti: new Map(), icone: new Map() };

let aperto: Promise<IDBDatabase | null> | undefined;
const apri = () => aperto ??= new Promise((fatto) => {
  try {
    const richiesta = indexedDB.open("poke-forge", 1);
    richiesta.onupgradeneeded = () => SCAFFALI.forEach((s) => richiesta.result.createObjectStore(s));
    richiesta.onsuccess = () => fatto(richiesta.result);
    richiesta.onerror = () => fatto(null);
  } catch {
    fatto(null);
  }
});
async function usa<T>(scaffale: Scaffale, come: IDBTransactionMode, cosa: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await apri();
  if (!db) return undefined;
  return new Promise((fatto) => {
    try {
      const transazione = db.transaction(scaffale, come);
      const richiesta = cosa(transazione.objectStore(scaffale));
      transazione.oncomplete = () => fatto(richiesta.result);
      transazione.onerror = transazione.onabort = () => fatto(undefined);
    } catch {
      fatto(undefined);
    }
  });
}
async function metti(scaffale: Scaffale, chiave: string, valore: unknown) {
  inMemoria[scaffale].set(chiave, valore);
  await usa(scaffale, "readwrite", (s) => s.put(valore, chiave));
}
const prendi = async (scaffale: Scaffale, chiave: string) => (
  inMemoria[scaffale].get(chiave) ?? await usa<unknown>(scaffale, "readonly", (s) => s.get(chiave)));

/** `chiave`: quella della partita, quindi due partite non si mescolano mai. */
export const mettiAtlante = (chiave: string, atlante: Atlante) => metti("atlanti", chiave, atlante);
export const prendiAtlante = async (chiave: string): Promise<Atlante | null> => leggiAtlante(await prendi("atlanti", chiave));
export async function togliAtlante(chiave: string) {
  inMemoria.atlanti.delete(chiave);
  await usa("atlanti", "readwrite", (s) => s.delete(chiave));
}
/** Le iconcine sono le stesse in tutte le partite di un gioco, in qualsiasi lingua. */
const versione = (gioco: string) => gioco.slice(0, 3);
export const mettiIcone = (gioco: string, icone: Icone) => metti("icone", versione(gioco), icone);
export const prendiIcone = async (gioco: string): Promise<Icone | null> => valideIcone(await prendi("icone", versione(gioco)));
