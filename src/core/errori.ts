export type CodiceErrore =
  | "rom_non_valida"
  | "rom_troncata"
  | "gioco_sconosciuto"
  | "file_mancante"
  | "narc_non_valido"
  | "formato_inatteso"
  | "spazio_esaurito"
  | "modifica_non_valida"
  | "starter_inesistente";

/** Errore previsto: l'interfaccia ne traduce il codice, il dettaglio serve a chi sviluppa. */
export class ErroreRom extends Error {
  readonly codice: CodiceErrore;

  constructor(codice: CodiceErrore, dettaglio: string) {
    super(dettaglio);
    this.name = "ErroreRom";
    this.codice = codice;
  }
}
