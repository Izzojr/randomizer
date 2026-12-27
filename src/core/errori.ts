export type CodiceErrore =
  | "rom_non_valida"
  | "rom_troncata"
  | "gioco_sconosciuto"
  | "file_mancante"
  | "narc_non_valido"
  | "formato_inatteso"
  | "spazio_esaurito"
  | "modifica_non_valida"
  | "starter_inesistente"
  | "file_perso"
  | "memoria";

/** Errore previsto: l'interfaccia ne traduce il codice, il dettaglio serve a chi sviluppa. */
export class ErroreRom extends Error {
  readonly codice: CodiceErrore;

  constructor(codice: CodiceErrore, dettaglio: string) {
    super(dettaglio);
    this.name = "ErroreRom";
    this.codice = codice;
  }
}

/** Il browser non riesce più a leggere il file: spostato, cancellato, o permesso scaduto (capita sui telefoni). */
const FILE_PERSO: ReadonlySet<string> = new Set(["NotReadableError", "NotFoundError", "SecurityError"]);

/** Codice da mostrare per un errore qualsiasi; "sconosciuto" se non era previsto. */
export function codiceErrore(errore: unknown): CodiceErrore | "sconosciuto" {
  if (errore instanceof ErroreRom) return errore.codice;
  const { name = "", message = "" } = (errore ?? {}) as Partial<Error>;
  if (FILE_PERSO.has(name)) return "file_perso";
  return /out of memory|allocation failed|invalid array (buffer )?length/i.test(message) ? "memoria" : "sconosciuto";
}
