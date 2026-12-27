// Quello che cambia da una generazione all'altra: numeri delle specie, MT, starter, calcolo delle nature.
import { MT, MT_QUARTA } from "../dati/mosse.ts";
import { MN } from "../dati/specie.ts";
import { ULTIMA_QUARTA } from "../dati/quarta.ts";
import { STARTER_ORIGINALI, type Terna } from "../dati/starter.ts";
import { STARTER_JOHTO, STARTER_QUARTA } from "../dati/starter-quarta.ts";
import type { Profilo } from "./profili.ts";
import { natura, naturaJohto, naturaQuarta, type CalcoloNatura } from "../random/natura.ts";

export interface Generazione {
  numero: 4 | 5;
  ultimaSpecie: number;
  /** Gli strumenti dopo questo non esistono: Evolcondensa, per esempio, è della quinta. */
  ultimoStrumento: number;
  /** I tre starter del gioco; ogni linea occupa tre numeri di fila. */
  starter: Terna;
  /** Tappe dopo cui arriva un regalo: seconda, quarta, sesta e ottava medaglia. */
  tappeConRegalo: readonly number[];
  /** Mosse delle MT, nell'ordine della tabella di compatibilità. */
  mt: readonly number[];
  /** Posto della MT Cuordileone in quella tabella; null se non c'è. */
  cuordileone: number | null;
  /** Bit delle MN nella stessa tabella. */
  mn: { taglio: number; surf: number; forza: number };
  /** La scheda dell'allenatore contiene il premio in denaro (nella quarta dipende solo dalla classe). */
  premioInScheda: boolean;
  natura: CalcoloNatura;
  /** Mancano i posti in cui si evolvono Magneton, Nosepass e due forme di Eevee. */
  senzaLuoghi: boolean;
}

export const QUINTA: Generazione = {
  numero: 5, ultimaSpecie: 649, ultimoStrumento: 638, starter: STARTER_ORIGINALI, tappeConRegalo: [1, 3, 5, 7], mt: MT, cuordileone: 82, mn: MN,
  premioInScheda: true, natura, senzaLuoghi: false,
};
export const QUARTA: Generazione = {
  numero: 4, ultimaSpecie: ULTIMA_QUARTA, ultimoStrumento: 467, starter: STARTER_QUARTA, mt: MT_QUARTA,
  // Tra la settima e l'ottava palestra c'è la tappa di Cyrus.
  tappeConRegalo: [1, 3, 5, 8], cuordileone: null,
  // Dopo le 92 MT: Taglio, Volo, Surf, Forza.
  mn: { taglio: 92, surf: 94, forza: 95 },
  premioInScheda: false, natura: naturaQuarta, senzaLuoghi: false,
};
export const JOHTO: Generazione = {
  ...QUARTA, starter: STARTER_JOHTO, tappeConRegalo: [1, 3, 5, 7], natura: naturaJohto, senzaLuoghi: true,
};
export const generazioneDi = (profilo: Profilo): Generazione => (
  profilo.generazione === 5 ? QUINTA : profilo.regione === "johto" ? JOHTO : QUARTA);
