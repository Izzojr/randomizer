// Il link con cui un'altra persona trova già pronta la stessa partita.
import { opzioniDa, type Opzioni } from "./opzioni.ts";

/** La pagina pubblica: serve nelle istruzioni e a chi usa la pagina in un file solo, che non ha un indirizzo suo. */
export const SITO = "https://izzojr.github.io/randomizer/";

export interface Invito {
  /** Prime tre lettere del codice prodotto: dicono il gioco, non la lingua. "" se la sfida va bene per tutti i giochi. */
  gioco: string;
  codice: string;
  opzioni: Opzioni;
}

/** Quello che segue "#" resta nel browser: nemmeno il sito viene a sapere quale partita si sta aprendo. */
export const linkPartita = (pagina: string, gioco: string, codice: string) => `${pagina}#partita=${gioco.slice(0, 3)}-${codice}`;

/** Una sfida appena creata, prima di scegliere il gioco: chi la riceve usa la ROM che ha. */
export const linkSfida = (pagina: string, codice: string) => `${pagina}#sfida=${codice}`;

/** Legge la parte del link dopo "#"; null se non è una partita. Le app di messaggi a volte la riscrivono o ci attaccano la punteggiatura. */
export function invitoDa(ancora: string): Invito | null {
  let testo = ancora;
  try {
    testo = decodeURIComponent(ancora);
  } catch { /* Un "%" fuori posto: si prova con il testo com'è. */ }
  const [, gioco = "", codice] = /^#(?:partita=([A-Z]{3})-|sfida=)([\w.-]+?)[^A-Za-z0-9]*$/.exec(testo) ?? [];
  const opzioni = codice === undefined ? null : opzioniDa(codice);
  return opzioni && { gioco, codice: codice!, opzioni };
}
